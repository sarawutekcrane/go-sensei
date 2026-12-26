import type { Lesson } from './types.ts';

export const LESSONS: readonly Lesson[] = [
  {
    id: 'placement', title: ['วางหมาก', 'Placing stones'], steps: [
      { rows: ['', '', '...O', '', '....X'], text: ['ดำเริ่มก่อน แล้วสลับกันวางทีละหนึ่งเม็ดบนจุดตัดของเส้น ไม่ใช่ในช่อง หมากที่วางแล้วจะไม่ย้ายที่', 'Black starts, then players take turns placing one stone on a crossing of the lines, not in a square. Stones never move.'] },
      { rows: [''], marks: ['E5'], text: ['ลองวางหมากดำที่จุดกลางกระดาน', 'Place a black stone on the centre point.'],
        task: { goal: { kind: 'point' }, answers: ['E5'], hint: ['จุดกลางคือ E5 ตรงที่ทำเครื่องหมายไว้', 'The centre is E5, the marked point.'], done: ['ถูกต้อง ผู้ที่ล้อมพื้นที่ได้มากกว่าเมื่อจบเกมเป็นผู้ชนะ', 'Right. Whoever surrounds more of the board by the end wins.'] } },
    ],
  },
  {
    id: 'liberties', title: ['ลมหายใจและการจับกิน', 'Liberties and capture'], steps: [
      { rows: ['', '', '', '', '....O'], marks: ['E6', 'E4', 'D5', 'F5'], text: ['จุดว่างที่ติดกับหมากตามเส้นเรียกว่าลมหายใจ หมากขาวเม็ดนี้มีสี่ลมหายใจ แนวทแยงไม่นับ', 'Empty points next to a stone along the lines are its liberties. This white stone has four. Diagonals do not count.'] },
      { rows: ['', '', '', '....X', '...XO'], marks: ['F5', 'E4'], text: ['หมากดำสองเม็ดปิดไปแล้วสองลมหายใจ เหลืออีกสอง เมื่อลมหายใจหมด หมากจะถูกจับออกจากกระดาน', 'Two black stones have taken two liberties, leaving two. A stone with none left is captured and removed.'] },
      { rows: ['', '', '', '....X', '...XOX'], text: ['ขาวเหลือลมหายใจเดียว สถานะนี้เรียกว่าอาตาริ วางหมากดำเพื่อจับกิน', 'White has one liberty left. This is called atari. Place a stone to capture it.'],
        task: { goal: { kind: 'capture', stones: 1 }, answers: ['E4'], hint: ['มองหาจุดว่างจุดสุดท้ายที่ติดกับหมากขาว', 'Find the last empty point next to the white stone.'], done: ['จับกินได้แล้ว หมากขาวถูกนำออกจากกระดาน', 'Captured. The white stone leaves the board.'] } },
    ],
  },
  {
    id: 'groups', title: ['หมากเป็นกลุ่ม', 'Groups'], steps: [
      { rows: ['', '', '', '...OO', '....O'], marks: ['D7', 'E7', 'C6', 'F6', 'D5', 'F5', 'E4'], text: ['หมากสีเดียวกันที่ติดกันตามเส้นเป็นกลุ่มเดียวกันและใช้ลมหายใจร่วมกัน กลุ่มนี้มีเจ็ดลมหายใจ', 'Stones of one colour joined along the lines form one group and share liberties. This group has seven.'] },
      { rows: ['', '', '...XX', '..XOOX', '...XOX'], text: ['กลุ่มขาวสามเม็ดนี้ถูกจับพร้อมกันทั้งกลุ่ม วางหมากดำเพื่อจับกิน', 'All three white stones are captured together. Place a stone to capture them.'],
        task: { goal: { kind: 'capture', stones: 3 }, answers: ['E4'], hint: ['นับลมหายใจของทั้งกลุ่ม แล้วหาจุดที่เหลือ', 'Count the liberties of the whole group and find the one left.'], done: ['จับกินสามเม็ดในตาเดียว', 'Three stones captured in one move.'] } },
    ],
  },
  {
    id: 'escape', title: ['หนีจากอาตาริ', 'Escaping atari'], steps: [
      { rows: ['', '', '', '....O', '...OXO'], text: ['หมากดำอยู่ในอาตาริ ถ้าขาวเดินก่อนจะถูกจับกิน ต่อหมากออกไปเพื่อเพิ่มลมหายใจ', 'The black stone is in atari and would be captured next. Extend it to gain liberties.'],
        task: { goal: { kind: 'liberties', target: 'E5', atLeast: 3 }, answers: ['E4'], hint: ['วางหมากดำที่ลมหายใจสุดท้ายของตัวเอง', 'Play on your own last liberty.'], done: ['กลุ่มดำมีสามลมหายใจแล้ว จึงไม่ถูกจับในตาถัดไป', 'The black group now has three liberties and cannot be captured next move.'] } },
      { rows: ['', '', '....X', '..XXO', '..OOXO', '..X'], text: ['บางครั้งวิธีหนีที่ดีคือจับหมากที่ล้อมเราอยู่ หมากดำที่ E5 อยู่ในอาตาริ หาตาที่จับกินได้เพื่อช่วยมัน', 'Sometimes the best escape is to capture a surrounding stone. The black stone on E5 is in atari. Find the capture that saves it.'],
        task: { goal: { kind: 'capture', stones: 1 }, answers: ['F6'], hint: ['หมากขาวที่ E6 เหลือลมหายใจเดียว', 'The white stone on E6 has one liberty left.'], done: ['จับกิน E6 แล้ว หมากดำได้ลมหายใจใหม่ทันที', 'Capturing E6 gives the black stone a new liberty at once.'] } },
    ],
  },
  {
    id: 'connect', title: ['ต่อและตัด', 'Connecting and cutting'], steps: [
      { rows: ['', '', '...O', '..XX.XX', '...O.O'], text: ['ถ้าขาวเดินที่ E6 หมากดำสองกลุ่มจะถูกตัดออกจากกัน ต่อให้เป็นกลุ่มเดียว', 'If White plays E6, Black is cut into two groups. Join them.'],
        task: { goal: { kind: 'connect', a: 'D6', b: 'F6' }, answers: ['E6'], hint: ['หาจุดว่างระหว่างหมากดำสองกลุ่ม', 'Find the empty point between the two black groups.'], done: ['เป็นกลุ่มเดียวกันแล้ว กลุ่มใหญ่มีลมหายใจมากกว่าและจับยากกว่า', 'One group now. A larger group has more liberties and is harder to capture.'] } },
      { rows: ['', '', '...X', '..OO.OO', '...X.X'], text: ['คราวนี้กลับกัน จุดที่อีกฝ่ายอยากต่อคือจุดที่เราควรตัด วางหมากดำเพื่อตัดขาว', 'Now the reverse: the point where they want to connect is where you cut. Cut White.'],
        task: { goal: { kind: 'point' }, answers: ['E6'], hint: ['ตัดที่จุดซึ่งขาวจะใช้ต่อ', 'Cut on the point White needs.'], done: ['ขาวถูกแยกเป็นสองกลุ่มและต้องดูแลทั้งสองฝั่ง', 'White is split in two and must look after both sides.'] } },
    ],
  },
  {
    id: 'forbidden', title: ['จุดที่วางไม่ได้', 'Forbidden points'], steps: [
      { rows: ['', '', '', '....O', '...O.O', '....O'], marks: ['E5'], text: ['ดำวางที่ E5 ไม่ได้ เพราะหมากจะไม่มีลมหายใจตั้งแต่วาง และไม่ได้จับกินหมากใด', 'Black cannot play E5: the stone would have no liberties and captures nothing.'] },
      { rows: ['', '', '....X', '...XOX', '...O.OX', '...XOX'], text: ['แต่ถ้าการวางนั้นจับกินได้ ก็วางได้ เพราะหมากที่ถูกจับจะเปิดลมหายใจให้ ลองหาจุดนั้น', 'If the move captures something it is allowed, because the captured stones open a liberty. Find that point.'],
        task: { goal: { kind: 'capture', stones: 2 }, answers: ['E5'], hint: ['จุดกลางดูเหมือนวางไม่ได้ แต่ลองนับลมหายใจของขาวรอบ ๆ', 'The middle looks forbidden, but count the liberties of the white stones around it.'], done: ['วางได้เพราะจับกินหมากขาวพร้อมกัน', 'Allowed, because it captures white stones.'] } },
    ],
  },
  {
    id: 'ko', title: ['โค', 'Ko'], steps: [
      { rows: ['', '', '', '...XO', '..XO.O', '...XO'], text: ['จับกินหมากขาวที่ D5', 'Capture the white stone on D5.'],
        task: { goal: { kind: 'capture', stones: 1 }, answers: ['E5'], hint: ['D5 เหลือลมหายใจเดียวที่ E5', 'D5 has one liberty left, at E5.'], done: ['ตอนนี้ขาวดูเหมือนจับคืนที่ D5 ได้ทันที แต่กติกาห้ามไว้ เพราะกระดานจะกลับไปซ้ำเดิมไม่รู้จบ เรียกว่าโค', 'White seems able to recapture at D5 at once, but that is forbidden: the board would repeat forever. This is ko.'] } },
      { rows: ['', '', '', '...XO', '..X.XO', '...XO'], marks: ['D5'], text: ['ขาวต้องเดินที่อื่นก่อนหนึ่งตา ถ้าดำไม่ปิดที่ D5 ขาวจึงจะจับคืนได้ ตาที่บังคับให้อีกฝ่ายตอบระหว่างนี้เรียกว่าขู่โค', 'White must play elsewhere first. If Black does not fill D5, White may then retake. A move that forces an answer meanwhile is a ko threat.'] },
    ],
  },
  {
    id: 'eyes', title: ['สองตาและการรอด', 'Two eyes and life'], steps: [
      { rows: ['.X.XO', 'XXXXO', 'OOOOO'], marks: ['A9', 'C9'], text: ['กลุ่มดำมีที่ว่างแยกกันสองจุด เรียกว่าสองตา ขาววางทั้งสองจุดพร้อมกันไม่ได้ กลุ่มนี้จึงไม่มีวันถูกจับ', 'The black group has two separate inner points, called two eyes. White can never fill both at once, so the group can never be captured.'] },
      { rows: ['...XO', 'XXXXO', 'OOOOO'], text: ['กลุ่มดำมีที่ว่างสามจุดเรียงกัน เดินหนึ่งตาเพื่อสร้างสองตา', 'Black has three inner points in a row. Make two eyes with one move.'],
        task: { goal: { kind: 'live', target: 'D9' }, answers: ['B9'], hint: ['แบ่งที่ว่างออกเป็นสองส่วน', 'Split the space into two parts.'], done: ['ได้สองตาที่ A9 และ C9 กลุ่มดำรอดแล้ว', 'Eyes at A9 and C9. The group is alive.'] } },
      { rows: ['...OX', 'OOOOX', 'XXXXX'], text: ['จุดสำคัญของเราและของคู่ต่อสู้คือจุดเดียวกัน วางหมากดำเพื่อไม่ให้ขาวสร้างสองตา', 'The key point is the same for both sides. Stop White from making two eyes.'],
        task: { goal: { kind: 'kill', target: 'D9' }, answers: ['B9'], hint: ['วางที่จุดซึ่งขาวอยากเดิน', 'Play where White wants to play.'], done: ['ขาวสร้างสองตาไม่ได้แล้ว กลุ่มนี้ตายแม้ยังอยู่บนกระดาน', 'White can no longer make two eyes. The group is dead even while it is still on the board.'] } },
    ],
  },
  {
    id: 'opening', title: ['เริ่มเกม', 'The opening'], steps: [
      { rows: ['', '', '..X...X', '', '', '', '..X...X'], text: ['มุมล้อมพื้นที่ได้ง่ายที่สุด เพราะใช้ขอบกระดานช่วยสองด้าน รองลงมาคือด้านข้าง และกลางกระดานยากที่สุด ช่วงต้นเกมจึงมักเริ่มที่มุม', 'Corners are the easiest place to surround space, because two edges help you. Sides come next and the centre is hardest, so games usually begin in the corners.'] },
      { rows: ['', '', '..X...O', '', '', '', '......X'], text: ['สามมุมมีหมากแล้ว วางหมากดำที่จุดดาวของมุมที่ว่าง', 'Three corners are taken. Place a stone on the star point of the empty corner.'],
        task: { goal: { kind: 'point' }, answers: ['C3'], hint: ['มุมที่ว่างคือมุมล่างซ้าย จุดดาวคือจุดดำเล็กบนกระดาน', 'The empty corner is bottom left. Star points are the small dots.'], done: ['ดี ได้มุมใหญ่ที่ยังว่างอยู่ นี่เป็นแนวทางทั่วไป ไม่ใช่ตาเดียวที่ถูกต้องเสมอไป', 'Good, you took the large open corner. This is a general guide, not the only right move in every game.'] } },
    ],
  },
  {
    id: 'endgame', title: ['ปิดเขตแดน', 'Closing borders'], steps: [
      { rows: ['...XO', '...XO', '...XO', '...XO', '.....', '...XO', '...XO', '...XO', '...XO'], text: ['เขตแดนยังมีช่องที่ D5 ถ้าขาวเข้ามาได้ พื้นที่ดำจะลดลง ปิดช่องนี้', 'The border still has a gap at D5. If White gets in, Black loses space. Close it.'],
        task: { goal: { kind: 'connect', a: 'D6', b: 'D4' }, answers: ['D5'], hint: ['หาช่องว่างในกำแพงดำ', 'Look for the gap in the black wall.'], done: ['กำแพงต่อกันแล้ว ขาวเข้ามาในพื้นที่ดำไม่ได้', 'The wall is joined and White can no longer walk in.'] } },
    ],
  },
  {
    id: 'scoring', title: ['ผ่านตาและนับคะแนน', 'Passing and scoring'], steps: [
      { rows: Array.from({ length: 9 }, () => '...XO'), text: ['เมื่อไม่มีจุดที่เดินแล้วได้ประโยชน์ ให้กดผ่านตา ถ้าทั้งสองฝ่ายผ่านติดกัน เกมจะเข้าสู่การนับคะแนน', 'When no move helps you, pass. When both players pass in a row, scoring begins.'] },
      { rows: Array.from({ length: 9 }, () => '...XO'), text: ['กติกาจีนนับหมากบนกระดานรวมกับพื้นที่ ตำแหน่งนี้ดำได้ 9 + 27 = 36 แต้ม ขาวได้ 9 + 36 = 45 แต้ม แล้วบวกโคมิให้ขาว', 'Chinese rules count stones plus territory. Here Black has 9 + 27 = 36 and White has 9 + 36 = 45, plus komi for White.'] },
      { rows: Array.from({ length: 9 }, () => '...XO'), text: ['กติกาญี่ปุ่นนับพื้นที่รวมกับหมากที่จับกินได้ ตำแหน่งนี้ดำได้ 27 แต้ม ขาวได้ 36 แต้ม แล้วบวกเชลยของแต่ละฝ่ายและโคมิให้ขาว', 'Japanese rules count territory plus captured stones. Here Black has 27 and White has 36, plus each side’s prisoners and komi for White.'] },
    ],
  },
];
