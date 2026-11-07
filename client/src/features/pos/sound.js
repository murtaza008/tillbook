let context = null;

/**
 * A short low tone when a scan finds nothing or an item can't be added, the way a real
 * till sounds, so the cashier notices without looking at the screen. Silent if audio is
 * unavailable.
 */
export function playErrorTone() {
  try {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    context ??= new Ctx();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch {
    // No audio: the toast is enough.
  }
}
