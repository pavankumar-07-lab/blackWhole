export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function getGreeting(name: string): string {
  const hour = new Date().getHours();
  const base =
    hour < 5
      ? 'Still awake'
      : hour < 12
        ? 'Good morning'
        : hour < 17
          ? 'Good afternoon'
          : hour < 21
            ? 'Good evening'
            : 'Good night';
  return name && name !== 'Listener' ? `${base}, ${name}` : base;
}

export function hashGradientFromText(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) | 0;
  }
  const angle = Math.abs(h) % 360;
  const g1 = 12 + (Math.abs(h >> 4) % 20);
  const g2 = 34 + (Math.abs(h >> 8) % 24);
  return `linear-gradient(${angle}deg, rgb(${g1},${g1},${g1}) 0%, rgb(${g2},${g2},${g2}) 100%)`;
}
