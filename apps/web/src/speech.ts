import type { Settings } from './settings.tsx';
import en from './voice/bingo-en.bin?url';
import th from './voice/bingo-th.bin?url';

type Lang = Settings['lang'];
const BALLS = 75;
/** Recordings that are part of the site, so nothing depends on the voices of a device: 75 lengths, then 75 MP3 files. */
const FILES: Record<Lang, string> = { th, en };
/** A number that could not be said within this time is left out. The next one is more useful. */
const LATE = 2000;

const session = (navigator as { audioSession?: { type: string } }).audioSession;
const clips = new Map<Lang, Promise<ArrayBuffer>>();
let audio: AudioContext | null = null;
let current: AudioBufferSourceNode | null = null;
let wanted = true;
/** Goes up with every number and every stop, so that whatever was being prepared before is dropped. */
let turn = 0;

/** Fetches a language's recordings ahead of the first number. After a failure the next call tries again. */
export function loadVoice(lang: Lang): Promise<ArrayBuffer> {
  let file = clips.get(lang);
  if (!file) {
    file = fetch(FILES[lang]).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`Voice: ${r.status}`))));
    clips.set(lang, file);
    file.catch(() => clips.delete(lang));
  }
  return file;
}

/** While announcements are off, taps leave other apps' music alone. */
export function wantVoice(on: boolean) {
  wanted = on;
  if (!on) quiet();
}

/** The numbers must be heard: without this an iPhone mutes them together with its ringer. Effects alone stay quiet then. */
const loud = () => { if (session) session.type = 'playback'; };
/** Other apps' music may go on. */
const quiet = () => { if (session?.type === 'playback') session.type = 'ambient'; };

/** Phones let a page play sounds only from within a finished tap, and may stop its audio after a call or a locked screen. */
function wake() {
  if (!wanted) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'running') return;
    loud();
    void audio.resume().catch(() => undefined);
    // Older iPhones also want something played in the tap itself.
    const silence = audio.createBufferSource();
    silence.buffer = audio.createBuffer(1, 1, 22050);
    silence.connect(audio.destination);
    silence.start();
  } catch { /* The numbers are on the screen as well. */ }
}

// The beginning of a touch does not count as a tap for the browser; its end does.
const TAPS = ['touchend', 'click', 'keydown'] as const;
/** Keeps the voice ready from the first tap on. Returns how to end that. */
export function readyVoice(): () => void {
  for (const tap of TAPS) addEventListener(tap, wake, { capture: true, passive: true });
  return () => {
    for (const tap of TAPS) removeEventListener(tap, wake, { capture: true });
    hush();
    void audio?.suspend().catch(() => undefined);
    quiet();
  };
}

const after = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Says a ball, instead of one that is still being said. Resolves with whether it could be heard. */
export async function sayBall(lang: Lang, ball: number): Promise<boolean> {
  hush();
  const mine = turn;
  const asked = performance.now();
  const stale = () => mine !== turn || performance.now() - asked > LATE;
  try {
    audio ??= new AudioContext();
    loud();
    // Before anything is waited for, while this may still be part of a tap.
    const running = audio.resume().catch(() => undefined);
    const file = await loadVoice(lang);
    const lengths = new DataView(file);
    let from = BALLS * 4;
    for (let i = 0; i < ball - 1; i++) from += lengths.getUint32(i * 4, true);
    const clip = await audio.decodeAudioData(file.slice(from, from + lengths.getUint32((ball - 1) * 4, true)));
    // Without a tap `resume` may wait for ever.
    if (audio.state !== 'running') await Promise.race([running, after(LATE)]);
    if (stale() || (audio.state as AudioContextState) !== 'running') return false;
    current = audio.createBufferSource();
    current.buffer = clip;
    current.connect(audio.destination);
    current.start();
    return true;
  } catch {
    return false;
  }
}

/** Ends the number that is being said. */
export function hush() {
  turn++;
  current?.stop();
  current = null;
}
