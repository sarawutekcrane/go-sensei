import type { Settings } from './settings.tsx';

type Lang = Settings['lang'];
const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const voiceOf = (lang: Lang) => synth?.getVoices().find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang)) ?? null;

/** Whether the device can say numbers in this language. Its voices may be known only a moment after the start. */
export const canSpeak = (lang: Lang) => voiceOf(lang) !== null;

const THAI = { B: 'บี', I: 'ไอ', N: 'เอ็น', G: 'จี', O: 'โอ' } as const;

/** Says a ball with the device's own voice. A number that is still being said gives way, so calls never pile up. */
export function sayBall(lang: Lang, letter: string, ball: number) {
  const voice = voiceOf(lang);
  if (!synth || !voice) return;
  synth.cancel();
  const words = new SpeechSynthesisUtterance(lang === 'th' ? `${THAI[letter as keyof typeof THAI]} ${ball}` : `${letter} ${ball}`);
  words.lang = voice.lang;
  words.voice = voice;
  synth.speak(words);
}
export const hush = () => synth?.cancel();

/** Phones let a page speak only after a tap, so the first tap says something without a sound. */
let ready = false;
export function readySpeech() {
  if (ready || !synth) return;
  ready = true;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  synth.speak(silent);
}
