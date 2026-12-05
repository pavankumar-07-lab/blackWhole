import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Play, Plus, Podcast as PodcastIcon, Trash2 } from 'lucide-react';
import { db } from '../../data/db';
import { fetchWithRetry } from '../../sources/http';
import { usePlayerStore } from '../../stores/playerStore';
import type { PodcastEpisode, PodcastFeed, Track } from '../../types/music';
import { formatDuration } from '../../utils/format';

const CURATED_OPEN_FEEDS = [
  {
    title: 'Internet Archive: Old Time Radio',
    author: 'Archive.org',
    feedUrl: 'https://archive.org/services/collection-rss.php?collection=oldtimeradio',
  },
  {
    title: 'NASA Audio Collection',
    author: 'NASA',
    feedUrl: 'https://www.nasa.gov/feeds/podcasts/on_a_mission',
  },
  {
    title: '99% Invisible (Public RSS)',
    author: '99% Invisible',
    feedUrl: 'https://feeds.simplecast.com/BqbsxVfO',
  },
];

function parseDurationTag(val?: string | null): number {
  if (!val) return 0;
  if (val.includes(':')) {
    const p = val.split(':').map(Number);
    if (p.length === 3) return (p[0] ?? 0) * 3600 + (p[1] ?? 0) * 60 + (p[2] ?? 0);
    if (p.length === 2) return (p[0] ?? 0) * 60 + (p[1] ?? 0);
  }
  return Number(val) || 0;
}

async function fetchAndParseRss(feedUrl: string): Promise<{
  feed: PodcastFeed;
  episodes: PodcastEpisode[];
}> {
  const res = await fetchWithRetry(feedUrl, { timeoutMs: 9000, retries: 1 });
  const xml = await res.text();
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const channel = doc.querySelector('channel');
  if (!channel) throw new Error('Invalid RSS feed');

  const feedId = `pod:${btoa(feedUrl).slice(0, 20)}`;
  const title = channel.querySelector('title')?.textContent?.trim() || 'Podcast';
  const author =
    channel.getElementsByTagName('itunes:author')[0]?.textContent?.trim() ||
    channel.querySelector('managingEditor')?.textContent?.trim() ||
    'Podcast Creator';
  const description = channel.querySelector('description')?.textContent?.trim() || '';
  const artwork =
    channel.getElementsByTagName('itunes:image')[0]?.getAttribute('href') ||
    channel.querySelector('image > url')?.textContent?.trim();

  const items = Array.from(channel.querySelectorAll('item')).slice(0, 30);
  const episodes: PodcastEpisode[] = [];
  items.forEach((item, idx) => {
    const enc = item.querySelector('enclosure');
    const audioUrl = enc?.getAttribute('url');
    if (!audioUrl) return;
    const epTitle = item.querySelector('title')?.textContent?.trim() || `Episode ${idx + 1}`;
    const pubDate = item.querySelector('pubDate')?.textContent;
    const durStr = item.getElementsByTagName('itunes:duration')[0]?.textContent;
    episodes.push({
      id: `${feedId}:${idx}:${btoa(audioUrl).slice(0, 12)}`,
      feedId,
      title: epTitle,
      description: item.querySelector('description')?.textContent?.replace(/<[^>]+>/g, '').slice(0, 220),
      audioUrl,
      duration: parseDurationTag(durStr),
      publishedAt: pubDate ? Date.parse(pubDate) || Date.now() : Date.now(),
      artwork,
    });
  });

  return {
    feed: { id: feedId, title, author, description, artwork, feedUrl, subscribedAt: Date.now() },
    episodes,
  };
}

export default function PodcastsPage() {
  const [feeds, setFeeds] = useState<PodcastFeed[]>([]);
  const [selectedFeed, setSelectedFeed] = useState<PodcastFeed | null>(null);
  const [episodes, setEpisodes] = useState<PodcastEpisode[]>([]);
  const [rssUrl, setRssUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);

  const refreshFeeds = useCallback(async () => {
    const all = await db.podcastFeeds.orderBy('subscribedAt').reverse().toArray();
    setFeeds(all);
    if (!selectedFeed && all[0]) setSelectedFeed(all[0]);
  }, [selectedFeed]);

  useEffect(() => {
    void refreshFeeds();
  }, [refreshFeeds]);

  useEffect(() => {
    if (!selectedFeed) {
      setEpisodes([]);
      return;
    }
    void db.podcastEpisodes
      .where('feedId')
      .equals(selectedFeed.id)
      .reverse()
      .sortBy('publishedAt')
      .then(setEpisodes);
  }, [selectedFeed]);

  const subscribeFeed = async (url: string) => {
    if (!url.trim()) return;
    setLoading(true);
    try {
      const { feed, episodes: eps } = await fetchAndParseRss(url.trim());
      await db.podcastFeeds.put(feed);
      await db.podcastEpisodes.bulkPut(eps);
      setRssUrl('');
      await refreshFeeds();
      setSelectedFeed(feed);
      showToast(`Subscribed to ${feed.title}`);
    } catch (err) {
      showToast(
        err instanceof Error
          ? `${err.message} (some RSS hosts block browser CORS)`
          : 'Could not load RSS feed',
      );
    } finally {
      setLoading(false);
    }
  };

  const playEpisode = (ep: PodcastEpisode) => {
    const track: Track = {
      id: ep.id,
      source: 'radioBrowser',
      sourceTrackId: ep.id,
      title: ep.title,
      artist: selectedFeed?.title ?? 'Podcast',
      album: selectedFeed?.author,
      duration: ep.duration,
      artwork: ep.artwork || selectedFeed?.artwork,
      isLive: true,
      streamUrl: ep.audioUrl,
      codec: 'MP3',
      lossless: false,
      license: {
        name: 'Open Podcast RSS Feed',
        attribution: selectedFeed?.author ?? 'Podcast Creator',
        sourceUrl: selectedFeed?.feedUrl,
      },
    };
    void playTrack(track, [track], 0, true, ep.position ?? 0);
  };

  const togglePlayed = async (ep: PodcastEpisode) => {
    await db.podcastEpisodes.update(ep.id, { played: !ep.played });
    setEpisodes((prev) =>
      prev.map((item) => (item.id === ep.id ? { ...item, played: !item.played } : item)),
    );
  };

  const unsubscribe = async (feedId: string) => {
    await db.podcastFeeds.delete(feedId);
    await db.podcastEpisodes.where('feedId').equals(feedId).delete();
    if (selectedFeed?.id === feedId) setSelectedFeed(null);
    await refreshFeeds();
  };

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header className="flex items-center gap-3">
        <PodcastIcon className="h-6 w-6" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Podcasts</h1>
          <p className="text-xs text-[var(--bw-text-secondary)]">
            Open RSS feeds with episode progress and played marks
          </p>
        </div>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void subscribeFeed(rssUrl);
        }}
        className="flex gap-2"
      >
        <input
          type="url"
          value={rssUrl}
          onChange={(e) => setRssUrl(e.target.value)}
          placeholder="Paste any open RSS podcast feed URL…"
          aria-label="Podcast RSS feed URL"
          className="flex-1 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-4 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
        >
          <Plus className="h-4 w-4" /> {loading ? 'Loading…' : 'Subscribe'}
        </button>
      </form>

      {/* Curated open RSS suggestions */}
      <div className="flex flex-wrap gap-2">
        {CURATED_OPEN_FEEDS.map((c) => (
          <button
            key={c.feedUrl}
            type="button"
            onClick={() => void subscribeFeed(c.feedUrl)}
            className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-3.5 py-1.5 text-xs hover:border-[var(--bw-border-strong)]"
          >
            + {c.title}
          </button>
        ))}
      </div>

      {/* Subscribed feeds */}
      {feeds.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {feeds.map((f) => (
            <div
              key={f.id}
              className={`flex w-44 shrink-0 flex-col rounded-2xl border p-2.5 ${
                selectedFeed?.id === f.id
                  ? 'border-white bg-[var(--bw-bg-card)]'
                  : 'border-[var(--bw-border)] bg-[var(--bw-bg-elevated)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedFeed(f)}
                className="text-left"
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-[var(--bw-bg-card)]">
                  {f.artwork ? (
                    <img src={f.artwork} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <PodcastIcon className="h-8 w-8 text-[var(--bw-text-muted)]" />
                    </div>
                  )}
                </div>
                <div className="mt-2 truncate text-xs font-semibold">{f.title}</div>
              </button>
              <button
                type="button"
                onClick={() => void unsubscribe(f.id)}
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--bw-text-muted)] hover:text-[var(--bw-text)]"
              >
                <Trash2 className="h-3 w-3" /> Unsubscribe
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Episodes */}
      {selectedFeed ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{selectedFeed.title}</h2>
          {episodes.map((ep) => (
            <div
              key={ep.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3"
            >
              <button
                type="button"
                onClick={() => playEpisode(ep)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]">
                  <Play className="h-4 w-4 fill-current" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-sm font-medium ${ep.played ? 'opacity-50' : ''}`}>
                    {ep.title}
                  </div>
                  <div className="text-xs text-[var(--bw-text-secondary)]">
                    {new Date(ep.publishedAt).toLocaleDateString()} ·{' '}
                    {ep.duration ? formatDuration(ep.duration) : 'Audio'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => void togglePlayed(ep)}
                aria-label={ep.played ? 'Mark unplayed' : 'Mark played'}
                className={`rounded-full p-2 ${
                  ep.played ? 'text-[var(--bw-text)]' : 'text-[var(--bw-text-muted)]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </section>
      ) : (
        <div className="rounded-2xl border border-[var(--bw-border)] p-8 text-center text-sm text-[var(--bw-text-secondary)]">
          Subscribe to any open RSS podcast feed above to browse and resume episodes.
        </div>
      )}
    </div>
  );
}
