import { useEffect, useState } from 'react';
import { Clock, Disc, Flame, Music, TrendingUp, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getReplayStats, type ReplayStats } from '../../data/repositories';
import { TrackRow } from '../../ui/TrackRow';

export default function ReplayPage() {
  const [stats, setStats] = useState<ReplayStats | null>(null);

  useEffect(() => {
    void getReplayStats().then(setStats);
  }, []);

  if (!stats) {
    return <div className="py-16 text-center text-sm text-[var(--bw-text-secondary)]">Loading Replay…</div>;
  }

  return (
    <div className="space-y-8 pb-36 lg:pb-24">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TrendingUp className="h-6 w-6" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Replay</h1>
            <p className="text-xs text-[var(--bw-text-secondary)]">
              On-device listening insights from your IndexedDB history
            </p>
          </div>
        </div>
        <Link
          to="/wrapped"
          className="rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
        >
          Open Wrapped Story
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={<Clock className="h-4 w-4" />} label="Minutes" value={String(stats.totalMinutes)} />
        <StatCard icon={<Music className="h-4 w-4" />} label="Plays" value={String(stats.totalPlays)} />
        <StatCard icon={<Flame className="h-4 w-4" />} label="Streak" value={`${stats.streakDays}d`} />
        <StatCard icon={<User className="h-4 w-4" />} label="Peak Vibe" value={stats.timeOfDayLabel} />
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Top Songs</h2>
        {stats.topTracks.length === 0 ? (
          <p className="text-sm text-[var(--bw-text-secondary)]">
            Play tracks for 20+ seconds to build your Replay charts.
          </p>
        ) : (
          stats.topTracks.map(({ track, plays }, i) => (
            <div key={track.id} className="flex items-center gap-2">
              <span className="w-6 text-right text-xs font-bold tabular-nums text-[var(--bw-text-muted)]">
                {i + 1}
              </span>
              <div className="flex-1">
                <TrackRow
                  track={track}
                  index={i}
                  queue={stats.topTracks.map((x) => x.track)}
                />
              </div>
              <span className="pr-2 text-xs tabular-nums text-[var(--bw-text-muted)]">
                {plays}×
              </span>
            </div>
          ))
        )}
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Top Artists</h2>
          {stats.topArtists.map((a, i) => (
            <div
              key={a.artist}
              className="flex items-center justify-between rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-4 py-2.5 text-sm"
            >
              <span>
                <strong className="mr-2 tabular-nums text-[var(--bw-text-muted)]">{i + 1}</strong>
                {a.artist}
              </span>
              <span className="text-xs tabular-nums text-[var(--bw-text-secondary)]">
                {a.plays} plays · {a.minutes}m
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Top Albums</h2>
          {stats.topAlbums.map((alb, i) => (
            <div
              key={`${alb.album}-${i}`}
              className="flex items-center gap-3 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-2.5 text-sm"
            >
              {alb.artwork ? (
                <img src={alb.artwork} alt="" className="h-10 w-10 rounded-lg object-cover" />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--bw-bg-card)]">
                  <Disc className="h-4 w-4 text-[var(--bw-text-muted)]" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{alb.album}</div>
                <div className="truncate text-xs text-[var(--bw-text-secondary)]">{alb.artist}</div>
              </div>
              <span className="text-xs tabular-nums text-[var(--bw-text-muted)]">
                {alb.plays}×
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4">
      <div className="flex items-center gap-1.5 text-xs text-[var(--bw-text-muted)]">
        {icon}
        {label}
      </div>
      <div className="mt-1.5 text-2xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
