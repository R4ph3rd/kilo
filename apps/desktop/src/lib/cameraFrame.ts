/** Longest side of the analysed frame: enough for dense codes, cheap enough for a phone. */
const MAX_SIDE = 1280;

let canvas: HTMLCanvasElement | null = null;

/** Current picture of a playing video, or null while it has none. */
export function grabFrame(video: HTMLVideoElement): ImageData | null {
  const { videoWidth: w, videoHeight: h } = video;
  if (!w || !h) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  canvas ??= document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
