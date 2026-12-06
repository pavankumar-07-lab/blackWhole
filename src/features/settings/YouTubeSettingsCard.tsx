// [yt-patch] YouTube Data API v3 setup, quota meter, and health status card
import { useEffect, useState } from 'react';
import { Youtube } from 'lucide-react';
import {
  getDailyQuotaUsage,
  subscribeYouTubeHealth,
  YOUTUBE_DAILY_QUOTA_LIMIT,
  type YouTubeHealthSnapshot,
} from '../../sources/youtube/youtubeQuota';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';

export function YouTubeSettingsCard() {
  const youtube = useSettingsStore((s) => s.settings.youtube);
  const featureYouTube = useSettingsStore((s) => s.settings.featureFlags.featureYouTube);
  const updateYouTube = useSettingsStore((s) => s.updateYouTube);
  const showToast = usePlayerStore((s) => s.showToast);

  const [apiKeyInput, setApiKeyInput] = useState(youtube.apiKey);
  const [regionInput, setRegionInput] = useState(youtube.regionCode || 'IN');
  const [quota, setQuota] = useState({ unitsUsed: 0, limit: YOUTUBE_DAILY_QUOTA_LIMIT, searchCalls: 0 });
  const [health, setHealth] = useState<YouTubeHealthSnapshot>({
    status: 'idle',
    lastError: null,
    lastCheckedAt: null,
  });

  useEffect(() => {
    void getDailyQuotaUsage().then((q) =>
      setQuota({ unitsUsed: q.unitsUsed, limit: q.limit, searchCalls: q.searchCalls }),
    );
    return subscribeYouTubeHealth(setHealth);
  }, []);

  if (!featureYouTube) return null;

  const envKey = (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim() ?? '';
  const hasKey = Boolean(youtube.apiKey.trim() || envKey);
  const pct = Math.min(100, Math.round((quota.unitsUsed / quota.limit) * 100));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKeyInput.trim();
    updateYouTube({
      apiKey: cleaned,
      regionCode: regionInput,
      enabled: Boolean(cleaned || envKey),
    });
    showToast(cleaned ? 'YouTube API key saved locally in IndexedDB' : 'YouTube API key cleared');
  };

  return (
    <form
      onSubmit={handleSave}
      className="space-y-3 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Youtube className="h-4 w-4" /> YouTube (Official Embed)
        </div>
        <span className="rounded-full border border-[var(--bw-border-strong)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
          {hasKey ? 'Configured' : 'Needs setup'}
        </span>
      </div>

      {!hasKey && (
        <ol className="list-decimal space-y-1 pl-4 text-xs text-[var(--bw-text-secondary)]">
          <li>Open Google Cloud Console and create or select a project.</li>
          <li>Enable YouTube Data API v3.</li>
          <li>Create an API key (restrict by HTTP referrer to your app origin) and paste it below.</li>
        </ol>
      )}

      <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
        <input
          type="password"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          placeholder="YouTube Data API v3 Key (AIza…)"
          aria-label="YouTube Data API v3 Key"
          className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
        />
        <select
          value={regionInput}
          onChange={(e) => setRegionInput(e.target.value)}
          aria-label="YouTube region code"
          className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
        >
          <option value="IN">Region: India (IN)</option>
          <option value="US">Region: United States (US)</option>
          <option value="GB">Region: United Kingdom (GB)</option>
          <option value="CA">Region: Canada (CA)</option>
          <option value="AU">Region: Australia (AU)</option>
          <option value="DE">Region: Germany (DE)</option>
          <option value="JP">Region: Japan (JP)</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="submit"
          className="rounded-full bg-[var(--bw-accent)] px-4 py-2 font-semibold text-[var(--bw-accent-fg)]"
        >
          Save YouTube Key
        </button>
        <span className="tabular-nums text-[var(--bw-text-secondary)]">
          Daily quota: {quota.unitsUsed} / {quota.limit} units ({quota.searchCalls} searches)
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bw-bg-card)]">
        <div
          className="h-full rounded-full bg-[var(--bw-accent)] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--bw-text-muted)]">
        <span>Provider health: {health.status}</span>
        {health.lastError && <span className="truncate">{health.lastError}</span>}
      </div>
    </form>
  );
}
