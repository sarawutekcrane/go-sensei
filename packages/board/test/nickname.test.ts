import { expect, test } from 'vitest';
import { nicknameProblem, readNickname } from '../src/index.ts';

test.each(['a', '7', 'ก', 'Somchai1', 'สมชาย', 'น้ำ', 'น้ำผึ้ง', 'กี่กี้กี๊กี๋กื่กื้กั่ก๊', '๑๒๓๔๕๖๗๘', 'เก่งAB12', 'ไข่มุก'])('takes %s', (name) => {
  expect(nicknameProblem(name)).toBeNull();
  expect(readNickname(name)).toBe(name);
});

test.each(['Somchai12', '123456789', 'กขคงจฉชซฌ', 'น้ำน้ำน้ำน้ำน้ำน้ำน้ำน้ำน้ำ'])('says that %s is too long, and never cuts it', (name) => {
  expect(nicknameProblem(name)).toBe('long');
  expect(readNickname(name)).toBeNull();
});

test('refuses an empty name', () => expect(nicknameProblem('')).toBe('empty'));

test.each([' ', 'a b', ' ab', 'ab ', 'a\n', 'a.b', 'a_b', '<b>', 'กฯ', '฿1', '๛', 'é', '日本', '😀', 'a\u200bb', 'a\u202eb', '่ก', 'ำ', 'ก' + '้'.repeat(9), 'e\u0301', 'ａ'])('refuses the characters of %j', (name) => {
  expect(nicknameProblem(name)).toBe('characters');
});

test('counts what a person sees as one character', () => {
  const seen = new Intl.Segmenter('th', { granularity: 'grapheme' });
  for (const name of ['น้ำผึ้ง', 'กี่กี้กี๊กี๋กื่กื้กั่ก๊']) expect([...seen.segment(name)].length).toBeLessThanOrEqual(8);
  expect([...seen.segment('กี่กี้กี๊กี๋กื่กื้กั่ก๊')]).toHaveLength(8);
});

test.each([undefined, null, 5, {}, ['a']])('refuses %j, which is no text', (v) => expect(readNickname(v)).toBeNull());
