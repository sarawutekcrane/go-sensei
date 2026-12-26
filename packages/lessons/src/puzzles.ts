import type { Puzzle } from './types.ts';

const KILL: Puzzle['text'] = ['ดำเดินก่อน ทำให้กลุ่มขาวตาย', 'Black to play and kill the white group.'];
const LIVE: Puzzle['text'] = ['ดำเดินก่อน ทำให้กลุ่มดำรอด', 'Black to play and make the black group live.'];

export const PUZZLES: readonly Puzzle[] = [
  {
    id: 'capture-three', title: ['จับสามเม็ด', 'Capture three'], rows: ['', '', '...X', '..XOX', '..XO', '..XOX', '...X'],
    text: ['ดำเดินก่อน จับกินสามเม็ด', 'Black to play and capture three stones.'],
    task: { goal: { kind: 'capture', stones: 3 }, answers: ['E5'], hint: ['นับลมหายใจของทั้งกลุ่ม', 'Count the liberties of the whole group.'], done: ['ถูกต้อง E5 คือลมหายใจสุดท้าย', 'Right. E5 was the last liberty.'] },
  },
  {
    id: 'corner-atari', title: ['ต้อนเข้ามุม', 'Drive to the corner'], rows: ['..O', '.XX'],
    text: ['ดำเดินก่อน จับหมากขาวที่ C9 ให้ได้ภายในสองตา', 'Black to play and capture the white stone on C9 within two moves.'],
    task: { goal: { kind: 'kill', target: 'C9', within: 2 }, answers: ['D9'], line: ['B9', 'A9'], hint: ['อาตาริจากด้านที่ทำให้ขาวต้องหนีเข้าหามุม', 'Give atari from the side that makes White run into the corner.'], done: ['ขาวหนีได้ทางเดียวคือเข้ามุม ซึ่งไม่มีลมหายใจเหลือ ดูตาต่อไปได้', 'White can only run into the corner, where there are no liberties. Step through the next moves.'] },
  },
  {
    id: 'double-atari', title: ['อาตาริสองทาง', 'Double atari'], rows: ['', '...X', '..XO', '', '..XO', '...X'],
    text: ['ดำเดินตาเดียว ให้ขาวสองกลุ่มอยู่ในอาตาริพร้อมกัน', 'With one move, put two white stones in atari at once.'],
    task: { goal: { kind: 'double-atari' }, answers: ['D6'], line: ['E5', 'E7'], hint: ['หาจุดที่ติดกับหมากขาวทั้งสองเม็ด', 'Find a point next to both white stones.'], done: ['ขาวช่วยได้แค่เม็ดเดียว อีกเม็ดจะถูกจับ', 'White can save only one of them.'] },
  },
  {
    id: 'kill-three', title: ['สามจุดเรียงกัน', 'Three in a row'], rows: ['XO...OX', 'XOOOOOX', 'XXXXXXX'], text: KILL,
    task: { goal: { kind: 'kill', target: 'B9' }, answers: ['D9'], hint: ['หาจุดกึ่งกลางของที่ว่าง', 'Look for the middle of the space.'], done: ['ขาวแบ่งที่ว่างเป็นสองตาไม่ได้', 'White cannot divide the space into two eyes.'] },
  },
  {
    id: 'corner-bent', title: ['สามจุดที่มุม', 'Bent three in the corner'], rows: ['..OX', '.OOX', 'OOXX', 'XXX'], text: KILL,
    task: { goal: { kind: 'kill', target: 'C9' }, answers: ['A9'], hint: ['จุดที่ติดกับที่ว่างอีกสองจุดคือจุดสำคัญ', 'The point touching both other spaces is the key.'], done: ['มุม A9 คือจุดสำคัญ ขาวเหลือได้มากที่สุดเพียงตาเดียว', 'The corner A9 is the key point. White can keep at most one eye.'] },
  },
  {
    id: 'live-corner', title: ['สร้างสองตาที่มุม', 'Live in the corner'], rows: ['..XO', '.XXO', 'XXOO', 'OOO'], text: LIVE,
    task: { goal: { kind: 'live', target: 'C9' }, answers: ['A9'], hint: ['แบ่งที่ว่างสามจุดให้เป็นสองตา', 'Split the three points into two eyes.'], done: ['ได้สองตาที่ B9 และ A8', 'Two eyes, at B9 and A8.'] },
  },
  {
    id: 'live-side', title: ['สร้างสองตาที่ขอบ', 'Live on the side'], rows: ['..OX...XO', '..OXXXXXO', '..OOOOOOO'], text: LIVE,
    task: { goal: { kind: 'live', target: 'D9' }, answers: ['F9'], hint: ['เดินที่กึ่งกลางของที่ว่าง', 'Play in the middle of the space.'], done: ['ได้สองตาที่ E9 และ G9', 'Two eyes, at E9 and G9.'] },
  },
  {
    id: 'throw-in', title: ['ยอมเสียหนึ่งเม็ด', 'Sacrifice one stone'], rows: ['..OX', 'OOOX', 'XXXX'],
    text: ['ดำเดินก่อน จับกลุ่มขาวให้ได้ แม้ต้องยอมให้กินหนึ่งเม็ด', 'Black to play and capture the white group, even if it costs one stone.'],
    task: { goal: { kind: 'kill', target: 'C9' }, answers: ['A9', 'B9'], line: ['B9', 'A9'], hint: ['วางเข้าไปในที่ว่างของขาว แล้วดูว่าขาวเหลือลมหายใจกี่จุดหลังจับกิน', 'Play inside White’s space and count White’s liberties after the capture.'], done: ['ถ้าขาวกิน จะเหลือลมหายใจเดียวและถูกจับคืนทั้งกลุ่ม', 'If White takes the stone, one liberty remains and the whole group is captured back.'] },
  },
];
