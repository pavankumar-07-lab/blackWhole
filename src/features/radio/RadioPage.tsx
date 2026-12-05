import { useEffect, useState } from 'react';
import { Globe, MapPin, Plus, Radio as RadioIcon, Search } from 'lucide-react';
import {
  browseRadioByCountry,
  browseRadioByTag,
  browseRadioNearUser,
  createCustomRadioTrack,
  radioBrowserProvider,
  stationToTrack,
} from '../../sources/radioBrowser';
import { usePlayerStore } from '../../stores/playerStore';
import type { Track } from '../../types/music';
import { TrackListSkeleton } from '../../ui/Skeleton';
import { TrackRow } from '../../ui/TrackRow';

const GENRE_CHIPS = ['ambient', 'jazz', 'classical', 'electronic', 'lofi', 'chillout', 'rock', 'flac'];
const COUNTRY_CHIPS = [
  { code: 'US', label: 'USA' },
  { code: 'GB', label: 'UK' },
  { code: 'DE', label: 'Germany' },
  { code: 'JP', label: 'Japan' },
  { code: 'FR', label: 'France' },
  { code: 'IN', label: 'India' },
];

export default function RadioPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [activeFilter, setActiveFilter] = useState('Top Voted');
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [showAddUrl, setShowAddUrl] = useState(false);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    radioBrowserProvider
      .browse('top', ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setTracks(res.tracks);
      })
      .catch(() => {})
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const handleTag = async (tag: string) => {
    setActiveFilter(`#${tag}`);
    setLoading(true);
    try {
      const stations =
        tag === 'flac'
          ? (await radioBrowserProvider.browse('lossless')).tracks
          : (await browseRadioByTag(tag)).map(stationToTrack);
      setTracks(stations);
    } catch {
      showToast('Failed to load stations for genre');
    } finally {
      setLoading(false);
    }
  };

  const handleCountry = async (code: string, label: string) => {
    setActiveFilter(label);
    setLoading(true);
    try {
      const stations = await browseRadioByCountry(code);
      setTracks(stations.map(stationToTrack));
    } catch {
      showToast('Failed to load country stations');
    } finally {
      setLoading(false);
    }
  };

  const handleNearYou = async () => {
    setLoading(true);
    try {
      const { stations, roundedCoords } = await browseRadioNearUser();
      setActiveFilter(`Near (${roundedCoords.lat}, ${roundedCoords.lon})`);
      setTracks(stations.map(stationToTrack));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Location unavailable');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    setActiveFilter(`Search: ${searchText}`);
    setLoading(true);
    try {
      const res = await radioBrowserProvider.search(searchText);
      setTracks(res.tracks);
    } finally {
      setLoading(false);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) return;
    const track = createCustomRadioTrack(customName || 'Custom Radio', customUrl);
    setTracks((prev) => [track, ...prev]);
    setCustomName('');
    setCustomUrl('');
    setShowAddUrl(false);
    void playTrack(track, [track], 0);
  };

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <RadioIcon className="h-6 w-6" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Live Radio</h1>
            <p className="text-xs text-[var(--bw-text-secondary)]">
              50,000+ free stations via radio-browser.info
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void handleNearYou()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--bw-bg-hover)]"
          >
            <MapPin className="h-3.5 w-3.5" /> Near You
          </button>
          <button
            type="button"
            onClick={() => setShowAddUrl(!showAddUrl)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bw-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bw-accent-fg)]"
          >
            <Plus className="h-3.5 w-3.5" /> Add URL
          </button>
        </div>
      </header>

      {showAddUrl && (
        <form
          onSubmit={handleAddCustom}
          className="grid gap-2 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4 sm:grid-cols-[1fr_2fr_auto]"
        >
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Station name"
            className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-4 py-2 text-xs"
          />
          <input
            type="url"
            required
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://stream.example.org/radio.mp3"
            className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-4 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
          >
            Play Stream
          </button>
        </form>
      )}

      <form onSubmit={(e) => void handleSearch(e)} className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--bw-text-muted)]" />
        <input
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search stations by name…"
          aria-label="Search live radio stations"
          className="w-full rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] py-2 pl-10 pr-4 text-sm"
        />
      </form>

      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {GENRE_CHIPS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => void handleTag(tag)}
              className="shrink-0 rounded-full border border-[var(--bw-border)] px-3.5 py-1 text-xs capitalize hover:bg-[var(--bw-bg-hover)]"
            >
              {tag}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--bw-text-muted)]" />
          {COUNTRY_CHIPS.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => void handleCountry(c.code, c.label)}
              className="shrink-0 rounded-full border border-[var(--bw-border)] px-3 py-1 text-xs hover:bg-[var(--bw-bg-hover)]"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--bw-text-muted)]">
          {activeFilter}
        </h2>
        {loading ? (
          <TrackListSkeleton rows={6} />
        ) : tracks.length === 0 ? (
          <p className="text-sm text-[var(--bw-text-secondary)]">No stations found.</p>
        ) : (
          <div className="space-y-1">
            {tracks.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} queue={tracks} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
