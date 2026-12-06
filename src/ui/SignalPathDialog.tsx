import { Activity, AlertCircle, Cpu, Speaker, X } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';
import { useSettingsStore } from '../stores/settingsStore';

export function SignalPathDialog() {
  const open = usePlayerStore((s) => s.signalPathOpen);
  const setOpen = usePlayerStore((s) => s.setSignalPathOpen);
  const signalPath = usePlayerStore((s) => s.signalPath);
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);

  if (!open) return null;

  const info = signalPath;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signal-path-title"
      onClick={() => setOpen(false)}
    >
      <div
        className="bw-glass w-full max-w-md rounded-3xl p-5 text-[var(--bw-text)]"
        data-glass={glass}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5" />
            <h2 id="signal-path-title" className="text-lg font-semibold">
              Signal Path
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {info && (
              <span className="rounded-full border border-[var(--bw-border-strong)] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider">
                {info.badge}
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close signal path"
              className="rounded-full p-1.5 hover:bg-[var(--bw-bg-hover)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!info || info.source === 'none' ? (
          <p className="mt-4 text-sm text-[var(--bw-text-secondary)]">
            Start playing a track to inspect the live audio signal path.
          </p>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <StageCard
              label="1. Source & Container"
              value={
                info.embeddedOnly
                  ? 'YouTube · Embedded Player'
                  : `${info.source} · ${info.container} (${info.codec})`
              }
              detail={
                info.embeddedOnly
                  ? 'Lossy · Quality controlled by YouTube'
                  : [
                      info.bitDepth ? `${info.bitDepth}-bit` : null,
                      info.sourceSampleRate ? `${(info.sourceSampleRate / 1000).toFixed(1)} kHz` : null,
                      info.bitrate ? `${info.bitrate} kbps` : null,
                    ]
                      .filter(Boolean)
                      .join(' / ')
              }
            />

            <StageCard
              label="2. Web Audio Engine"
              icon={<Cpu className="h-3.5 w-3.5" />}
              value={
                info.embeddedOnly
                  ? 'Official YouTube IFrame SDK'
                  : `AudioContext @ ${(info.contextSampleRate / 1000).toFixed(1)} kHz`
              }
              detail={
                info.embeddedOnly
                  ? 'The audio is controlled by YouTube (not routed through Web Audio).'
                  : info.resamplingActive
                    ? 'Resampling active (browser AudioContext rate differs from source rate).'
                    : 'Sample rate matched (no software rate conversion).'
              }
            />

            <StageCard
              label="3. DSP Graph"
              value={
                info.activeDspStages.length === 0
                  ? 'Bypassed (Clean Signal Path)'
                  : `${info.activeDspStages.length} active stage(s)`
              }
              detail={
                info.activeDspStages.length > 0
                  ? info.activeDspStages.join(' → ')
                  : 'All EQ, spatial, loudness, and remix stages bypassed.'
              }
            />

            <StageCard
              label="4. Output Device"
              icon={<Speaker className="h-3.5 w-3.5" />}
              value={info.outputDevice}
              detail="Browser audio mixer output"
            />

            <div className="flex items-start gap-2 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3 text-xs text-[var(--bw-text-secondary)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Web browsers mix audio through the OS audio stack and cannot guarantee bit-perfect or
                exclusive WASAPI/CoreAudio/ALSA hardware output. For best results, connect a USB DAC
                and match your OS output sample rate to the file&apos;s rate.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StageCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--bw-text-muted)]">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-medium">{value}</div>
      {detail && <div className="mt-0.5 text-xs text-[var(--bw-text-secondary)]">{detail}</div>}
    </div>
  );
}
