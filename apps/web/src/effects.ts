/** Short sounds made on the device, so there are no sound files to load or license. */
let audio: AudioContext | null = null;
let idle = 0;

/** Notes as [frequency in Hz, start and length in seconds]. */
const SOUNDS = {
  move: [[330, 0, 0.07]],
  notice: [[520, 0, 0.09], [420, 0.1, 0.12]],
  end: [[392, 0, 0.14], [494, 0.13, 0.14], [587, 0.26, 0.26]],
  // A run upwards, a chord, and three high bells.
  win: [[392, 0, 0.16], [523, 0.12, 0.16], [659, 0.24, 0.16], [784, 0.36, 0.3], [523, 0.56, 1], [659, 0.56, 1], [784, 0.56, 1], [1047, 0.56, 1.2], [1568, 0.8, 0.4], [2093, 0.92, 0.4], [2637, 1.04, 0.6]],
} as const satisfies Record<string, readonly (readonly [number, number, number])[]>;
export type Sound = keyof typeof SOUNDS;

function open() {
  if (audio) return audio;
  // Mixes with music and calls instead of interrupting them, where the browser lets the page say so.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session && session.type !== 'playback') session.type = 'ambient'; // `playback` is a voice that must be heard.
  audio = new AudioContext();
  audio.onstatechange = () => { allowed ||= audio!.state === 'running'; };
  return audio;
}

let allowed = false;
/** Phones let a page start its sound only within a finished tap, but most sounds here answer a move of someone else. */
function allow() {
  if (allowed && (audio!.state as string) !== 'interrupted') return; // Interrupted: after a call, for example.
  try {
    const ctx = open();
    void ctx.resume().catch(() => undefined);
    rest(1500);
  } catch { /* The game works without sound. */ }
}
/** Call it while sounds are on. Returns how to end it. */
export function readySound() {
  const taps = ['touchend', 'click', 'keydown'] as const;
  for (const tap of taps) addEventListener(tap, allow, { capture: true, passive: true });
  return () => {
    for (const tap of taps) removeEventListener(tap, allow, { capture: true });
  };
}

/** An idle audio device costs battery. */
function rest(after: number) {
  clearTimeout(idle);
  idle = window.setTimeout(() => void audio?.suspend(), after);
}

export function playSound(name: Sound) {
  try {
    const ctx = open();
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
    rest(name === 'win' ? 3000 : 1500);
  } catch { /* The game works without sound. */ }
}

export const canVibrate = 'vibrate' in navigator;
export const vibrate = () => { if (canVibrate) navigator.vibrate(12); };
