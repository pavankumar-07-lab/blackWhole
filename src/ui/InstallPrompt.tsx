import { Download, RefreshCw, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePwaInstall, usePwaUpdate } from '../pwa/PwaHooks';
import { useSettingsStore } from '../stores/settingsStore';

export function PwaBanners() {
  const { canInstall, isIos, promptInstall } = usePwaInstall();
  const { needRefresh, applyUpdate, dismiss } = usePwaUpdate();
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);
  const [iosDismissed, setIosDismissed] = useState(false);

  if (!needRefresh && !canInstall && !(isIos && !iosDismissed)) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-4">
      {needRefresh && (
        <div
          className="bw-glass pointer-events-auto flex items-center gap-3 rounded-full px-4 py-2 text-xs shadow-lg"
          data-glass={glass}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>A new version of Blackwhole is ready.</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="rounded-full bg-[var(--bw-accent)] px-3 py-1 font-semibold text-[var(--bw-accent-fg)]"
          >
            Update
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss update notification"
            className="p-1 text-[var(--bw-text-secondary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {canInstall && (
        <div
          className="bw-glass pointer-events-auto flex items-center gap-3 rounded-full px-4 py-2 text-xs"
          data-glass={glass}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install Blackwhole for offline playback</span>
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="rounded-full bg-[var(--bw-accent)] px-3 py-1 font-semibold text-[var(--bw-accent-fg)]"
          >
            Install
          </button>
        </div>
      )}

      {isIos && !iosDismissed && (
        <div
          className="bw-glass pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs"
          data-glass={glass}
        >
          <Share className="h-4 w-4 shrink-0" />
          <span>
            Install on iOS: tap <strong>Share</strong> then{' '}
            <strong>Add to Home Screen</strong>.
          </span>
          <button
            type="button"
            onClick={() => setIosDismissed(true)}
            aria-label="Dismiss iOS install instructions"
            className="p-1 text-[var(--bw-text-secondary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
