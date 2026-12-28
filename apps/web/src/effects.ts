/** Short sounds made on the device, so there are no sound files to load or license. */
let audio: AudioContext | null = null;
let idle = 0;

/** Notes as [frequency in Hz, start and length in seconds]. */
const SOUNDS = {
  move: [[330, 0, 0.07]],
  notice: [[520, 0, 0.09], [420, 0.1, 0.12]],
  end: [[392, 0, 0.14], [494, 0.13, 0.14], [587, 0.26, 0.26]],
} as const satisfies Record<string, readonly (readonly [number, number, number])[]>;
export type Sound = keyof typeof SOUNDS;

export function playSound(name: Sound) {
  try {
    if (!audio) {
      // Mixes with music and calls instead of interrupting them, where the browser lets the page say so.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session && session.type !== 'playback') session.type = 'ambient'; // `playback` is a voice that must be heard.
      audio = new AudioContext();
    }
    const ctx = audio;
    void ctx.resume();
    for (const [frequency, at, length] of SOUNDS[name]) {
      const from = ctx.currentTime + at;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.16, from);
      gain.gain.exponentialRampToValueAtTime(0.001, from + length);
      tone.connect(gain).connect(ctx.destination);
      tone.start(from);
      tone.stop(from + length);
    }
    // An idle audio device costs battery.
    clearTimeout(idle);
    idle = window.setTimeout(() => void ctx.suspend(), 1500);
  } catch { /* The game works without sound. */ }
}

export const canVibrate = 'vibrate' in navigator;
export const vibrate = () => { if (canVibrate) navigator.vibrate(12); };
