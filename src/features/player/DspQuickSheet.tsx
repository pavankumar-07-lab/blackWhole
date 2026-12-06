import { useState } from 'react';
import { Cast, Moon, Sliders, X } from 'lucide-react';
import { EQ_PRESETS } from '../../audio/eqPresets';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { LoudnessTarget, RemixPreset } from '../../types/settings';

export function DspQuickSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dsp = useSettingsStore((s) => s.settings.dsp);
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);
  const updateDsp = useSettingsStore((s) => s.updateDsp);
  const setEqBandGain = useSettingsStore((s) => s.setEqBandGain);
  const applyEqPreset = useSettingsStore((s) => s.applyEqPreset);
  const importAutoEq = useSettingsStore((s) => s.importAutoEq);

  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const showToast = usePlayerStore((s) => s.showToast);
  const getAudioEngine = usePlayerStore((s) => s.getAudioEngine);
  // [yt-patch] Gate DSP controls when playing embedded YouTube track
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const isYouTube = currentTrack?.source === 'youtube';

  const [autoEqText, setAutoEqText] = useState('');
  const [showAutoEq, setShowAutoEq] = useState(false);

  if (!open) return null;

  const handleCast = async () => {
    const audio = getAudioEngine().getAudioElementForCast() as HTMLAudioElement & {
      remote?: { prompt?: () => Promise<void> };
    };
    if (audio.remote?.prompt) {
      try {
        await audio.remote.prompt();
        return;
      } catch {
        // fallback below
      }
    }
    const PresentationReq = (
      window as unknown as { PresentationRequest?: new (urls: string[]) => { start: () => Promise<unknown> } }
    ).PresentationRequest;
    if (PresentationReq) {
      try {
        const req = new PresentationReq([location.href]);
        await req.start();
        return;
      } catch {
        // user cancelled or no receiver
      }
    }
    showToast(
      'Remote Playback / Cast unavailable in this browser. Note: raw DLNA/UPnP discovery is not possible from sandboxed web browsers.',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Audio DSP, EQ, and Sleep Timer"
      onClick={onClose}
    >
      <div
        className="bw-glass max-h-[85vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-3xl p-5 text-[var(--bw-text)]"
        data-glass={glass}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5" />
            <h2 className="text-lg font-semibold">Audio DSP &amp; Effects</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCast()}
              aria-label="Cast to speaker or TV"
              className="rounded-full border border-[var(--bw-border)] p-2 hover:bg-[var(--bw-bg-hover)]"
              title="Cast (Remote Playback / Presentation API; DLNA unsupported in browsers)"
            >
              <Cast className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close DSP controls"
              className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* [yt-patch] Notice & DSP gating for official YouTube embed */}
        {isYouTube && (
          <div
            role="note"
            className="rounded-2xl border border-[var(--bw-border-strong)] bg-[var(--bw-bg-elevated)] p-3 text-xs text-[var(--bw-text-secondary)]"
          >
            The audio is controlled by YouTube. EQ, Remix, 8D/3D, Loudness normalization, and Crossfade are disabled for embedded YouTube playback.
          </div>
        )}

        <div className={isYouTube ? 'pointer-events-none space-y-5 opacity-40' : 'space-y-5'}>
        {/* 15-band EQ */}
        <section className="space-y-3 rounded-2xl border border-[var(--bw-border)] p-3.5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={dsp.eqEnabled}
                onChange={(e) => updateDsp({ eqEnabled: e.target.checked })}
              />
              15-Band Graphic EQ
            </label>
            <select
              value={dsp.eqPreset}
              onChange={(e) => applyEqPreset(e.target.value)}
              aria-label="EQ Preset"
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3 py-1 text-xs"
            >
              {Object.keys(EQ_PRESETS).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              {!EQ_PRESETS[dsp.eqPreset] && <option value={dsp.eqPreset}>{dsp.eqPreset}</option>}
            </select>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            {dsp.eqBands.map((band, idx) => (
              <div key={band.frequency} className="flex flex-col items-center gap-1">
                <span className="text-[10px] tabular-nums text-[var(--bw-text-muted)]">
                  {band.gain > 0 ? `+${band.gain.toFixed(1)}` : band.gain.toFixed(1)}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={band.gain}
                  onChange={(e) => setEqBandGain(idx, Number(e.target.value))}
                  aria-label={`${band.frequency} Hz gain`}
                  className="bw-range w-full"
                />
                <span className="text-[9px] tabular-nums text-[var(--bw-text-secondary)]">
                  {band.frequency >= 1000
                    ? `${band.frequency / 1000}k`
                    : `${band.frequency}`}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAutoEq(!showAutoEq)}
            className="text-xs underline"
          >
            Import AutoEq ParametricEQ text
          </button>
          {showAutoEq && (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={autoEqText}
                onChange={(e) => setAutoEqText(e.target.value)}
                placeholder="Paste AutoEq ParametricEQ.txt contents…"
                className="w-full rounded-xl border border-[var(--bw-border)] bg-[var(--bw-bg)] p-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const count = importAutoEq(autoEqText);
                  showToast(
                    count > 0
                      ? `Imported ${count} AutoEq filters`
                      : 'No valid AutoEq filters found',
                  );
                  if (count > 0) setShowAutoEq(false);
                }}
                className="rounded-full bg-[var(--bw-accent)] px-3 py-1 text-xs font-semibold text-[var(--bw-accent-fg)]"
              >
                Apply AutoEq
              </button>
            </div>
          )}
        </section>

        {/* Tone / Spatial / Clarity */}
        <section className="space-y-3 rounded-2xl border border-[var(--bw-border)] p-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <SliderRow
              label={`Preamp (${dsp.preampDb.toFixed(1)} dB)`}
              min={-12}
              max={6}
              step={0.5}
              value={dsp.preampDb}
              onChange={(v) => updateDsp({ preampDb: v })}
            />
            <SliderRow
              label={`Stereo Width (${Math.round(dsp.stereoWidth * 100)}%)`}
              min={0}
              max={2}
              step={0.05}
              value={dsp.stereoWidth}
              onChange={(v) => updateDsp({ stereoWidth: v })}
            />
            <SliderRow
              label={`Bass Boost (${dsp.bassBoostDb.toFixed(1)} dB)`}
              min={0}
              max={12}
              step={0.5}
              value={dsp.bassBoostDb}
              onChange={(v) => updateDsp({ toneEnabled: true, bassBoostDb: v })}
            />
            <SliderRow
              label={`Crossfade (${dsp.crossfadeSeconds === 0 ? 'Off' : `${dsp.crossfadeSeconds}s`})`}
              min={0}
              max={12}
              step={1}
              value={dsp.crossfadeSeconds}
              onChange={(v) => updateDsp({ crossfadeSeconds: v })}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <TogglePill
              label="Clarity"
              active={dsp.clarityEnabled}
              onClick={() => updateDsp({ clarityEnabled: !dsp.clarityEnabled })}
            />
            <TogglePill
              label="8D Audio"
              active={dsp.spatial8dEnabled}
              onClick={() => updateDsp({ spatial8dEnabled: !dsp.spatial8dEnabled })}
            />
            <TogglePill
              label="3D HRTF"
              active={dsp.spatial3dEnabled}
              onClick={() => updateDsp({ spatial3dEnabled: !dsp.spatial3dEnabled })}
            />
            <TogglePill
              label="Soft Limiter"
              active={dsp.limiterEnabled}
              onClick={() => updateDsp({ limiterEnabled: !dsp.limiterEnabled })}
            />
            <TogglePill
              label="Skip Silence"
              active={dsp.skipSilence}
              onClick={() => updateDsp({ skipSilence: !dsp.skipSilence })}
            />
          </div>
        </section>

        {/* Remix / Speed / Pitch / Loudness */}
        <section className="space-y-3 rounded-2xl border border-[var(--bw-border)] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Remix &amp; Speed</span>
            <div className="flex gap-1.5">
              {(['none', 'nightcore', 'slowedReverb'] as RemixPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    updateDsp({
                      remixEnabled: preset !== 'none',
                      remixPreset: preset,
                      speed: preset === 'nightcore' ? 1.25 : preset === 'slowedReverb' ? 0.85 : 1,
                      preservesPitch: preset === 'none',
                      reverbMix: preset === 'slowedReverb' ? 0.35 : 0,
                    })
                  }
                  className={`rounded-full border px-2.5 py-1 ${
                    dsp.remixPreset === preset
                      ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                      : 'border-[var(--bw-border)]'
                  }`}
                >
                  {preset === 'none' ? 'Normal' : preset === 'nightcore' ? 'Nightcore' : 'Slowed+Reverb'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SliderRow
              label={`Speed (${dsp.speed.toFixed(2)}×)`}
              min={0.5}
              max={2}
              step={0.05}
              value={dsp.speed}
              onChange={(v) => updateDsp({ speed: v, remixPreset: 'custom' })}
            />
            <SliderRow
              label={`Reverb (${Math.round(dsp.reverbMix * 100)}%)`}
              min={0}
              max={0.8}
              step={0.05}
              value={dsp.reverbMix}
              onChange={(v) => updateDsp({ remixEnabled: v > 0, reverbMix: v })}
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={dsp.preservesPitch}
                onChange={(e) => updateDsp({ preservesPitch: e.target.checked })}
              />
              Preserve pitch on speed change
            </label>
            <select
              value={dsp.loudnessTarget}
              onChange={(e) => updateDsp({ loudnessTarget: e.target.value as LoudnessTarget })}
              aria-label="Loudness normalization target"
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-2.5 py-1"
            >
              <option value="off">Loudness: Off</option>
              <option value="quiet">Quiet (-18 LUFS)</option>
              <option value="normal">Normal (-14 LUFS)</option>
              <option value="loud">Loud (-11 LUFS)</option>
            </select>
          </div>
        </section>
        </div>

        {/* Sleep timer */}
        <section className="space-y-2 rounded-2xl border border-[var(--bw-border)] p-3.5 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Moon className="h-3.5 w-3.5" /> Sleep Timer
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([15, 30, 45, 60, 90] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setSleepTimer(mins)}
                className="rounded-full border border-[var(--bw-border)] px-3 py-1 hover:bg-[var(--bw-bg-hover)]"
              >
                {mins}m
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSleepTimer('endOfSong')}
              className="rounded-full border border-[var(--bw-border)] px-3 py-1 hover:bg-[var(--bw-bg-hover)]"
            >
              End of song
            </button>
            <button
              type="button"
              onClick={() => setSleepTimer(null)}
              className="rounded-full border border-[var(--bw-border)] px-3 py-1 text-[var(--bw-text-muted)]"
            >
              Off
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function SliderRow({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="space-y-1">
      <div className="text-[11px] text-[var(--bw-text-secondary)]">{label}</div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="bw-range w-full"
      />
    </label>
  );
}

function TogglePill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 font-medium transition ${
        active
          ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
          : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
      }`}
    >
      {label}
    </button>
  );
}
