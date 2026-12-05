/**
 * Extracts a soft RGB dominant tint from album artwork ONLY for ambient glow,
 * player background blur, and Wrapped cards. UI chrome remains strictly monochrome.
 */
export async function extractAlbumColor(imageUrl?: string): Promise<string> {
  if (!imageUrl) return '255, 255, 255';
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('255, 255, 255');
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i] ?? 0;
          const pg = data[i + 1] ?? 0;
          const pb = data[i + 2] ?? 0;
          const lum = pr * 0.299 + pg * 0.587 + pb * 0.114;
          if (lum > 24 && lum < 235) {
            r += pr;
            g += pg;
            b += pb;
            count++;
          }
        }
        if (count === 0) return resolve('255, 255, 255');
        resolve(`${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`);
      } catch {
        resolve('255, 255, 255');
      }
    };
    img.onerror = () => resolve('255, 255, 255');
    img.src = imageUrl;
  });
}
