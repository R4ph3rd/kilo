/** Vibration and a short beep, where the device has them. The screen always says it too. */
export function signalScan(ok: boolean): void {
  navigator.vibrate?.(ok ? 80 : [80, 60, 80]);
  const Audio = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!Audio) return;
  try {
    const context = new Audio();
    const tone = context.createOscillator();
    tone.frequency.value = ok ? 880 : 220;
    tone.connect(context.destination);
    tone.onended = () => void context.close();
    tone.start();
    tone.stop(context.currentTime + 0.12);
  } catch {
    // No sound output: the vibration and the text remain.
  }
}
