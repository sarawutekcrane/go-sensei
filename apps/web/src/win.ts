import { useSettings } from './settings.tsx';
import { playSound, vibrate } from './effects.ts';

const COLORS = ['#f6c343', '#ef5b5b', '#3fa7d6', '#59b36b', '#b07ad9', '#ff9f4a'];
/** How long the paper falls, in milliseconds. */
const FALL = 2800;
let stop = () => {};

/** Paper from both lower corners and the winner's name, above everything. It takes no touches, so the game goes on below it. */
function confetti(text: string) {
  stop();
  const canvas = document.createElement('canvas');
  canvas.className = 'win';
  canvas.setAttribute('aria-hidden', 'true'); // The result itself is announced by the game.
  canvas.dataset.testid = 'win';
  canvas.dataset.text = text;
  document.body.append(canvas);
  const pen = canvas.getContext('2d')!;
  const papers = Array.from({ length: 110 }, (_, i) => ({
    left: i % 2 === 0, vx: 0.12 + Math.random() * 0.75, vy: 0.85 + Math.random() * 0.75, wait: Math.random() * 260,
    size: 5 + Math.random() * 6, spin: 2 + Math.random() * 7, turn: Math.random() * 6, color: COLORS[i % COLORS.length]!, round: i % 5 === 0,
  }));
  const from = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    const at = Math.max(0, now - from);
    if (at > FALL) return stop();
    const ratio = Math.min(devicePixelRatio, 2);
    const [w, h] = [innerWidth, innerHeight];
    // The phone may be turned while the paper falls.
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) [canvas.width, canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.globalAlpha = Math.min(1, (FALL - at) / 500);
    for (const p of papers) {
      const s = (at - p.wait) / 1000;
      if (s < 0) continue;
      const across = p.vx * w * (1 - Math.exp(-1.6 * s)) * 0.85;
      const x = p.left ? across : w - across;
      const y = h * (0.92 - p.vy * (1 - Math.exp(-2.4 * s)) + 0.16 * s * s);
      pen.save();
      pen.translate(x + Math.sin(s * 3 + p.turn) * 8, y);
      pen.rotate(p.turn + s * p.spin);
      pen.scale(1, Math.cos(s * p.spin * 1.4));
      pen.fillStyle = p.color;
      pen.beginPath();
      if (p.round) pen.arc(0, 0, p.size / 2, 0, 7);
      else pen.rect(-p.size / 2, -p.size * 0.8, p.size, p.size * 1.6);
      pen.fill();
      pen.restore();
    }
    // The words come up with a small jump and leave before the last paper.
    const grown = Math.min(1, at / 320);
    const scale = 1 + 1.7 * (grown - 1) ** 3 + 0.7 * (grown - 1) ** 2;
    pen.globalAlpha = Math.min(grown, Math.max(0, (FALL - 500 - at) / 350), 1);
    pen.translate(w / 2, h * 0.34);
    pen.scale(scale, scale);
    const font = (size: number) => { pen.font = `700 ${size}px ${getComputedStyle(document.body).fontFamily}`; };
    font(44);
    font(Math.min(44, 44 * (w - 48) / pen.measureText(text).width));
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineJoin = 'round';
    pen.lineWidth = 9;
    pen.strokeStyle = '#17352f';
    pen.strokeText(text, 0, 0);
    pen.fillStyle = '#ffd95a';
    pen.fillText(text, 0, 0);
    frame = requestAnimationFrame(draw);
  };
  stop = () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    stop = () => {};
  };
  frame = requestAnimationFrame(draw);
}

let timer = 0;
addEventListener('hashchange', () => {
  clearTimeout(timer);
  stop();
});

/**
 * Returns what to call once when a game or a hand has just been won: by the player at this device, or by one of two
 * people who share it (`name`). Sound and animation follow the settings of the app.
 */
export function useWin() {
  const { t, settings, still } = useSettings();
  return (name?: string, wait = 0) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (settings.sound) playSound('win');
      if (settings.vibrate) vibrate();
      if (!still) confetti(name ? t('winsSide', { c: name }) : t('youWin'));
    }, wait);
  };
}
