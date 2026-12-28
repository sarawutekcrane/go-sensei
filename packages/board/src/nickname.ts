/** The most characters a nickname has, counted as people see them: "น้ำ" is one, because its marks belong to the letter. */
export const NICKNAME_LENGTH = 8;

/**
 * One visible character: a Thai or English letter or a digit, with the Thai marks that sit on it. Sara am joins the
 * letter before it. Four marks are more than any word has, and keep a name from growing over what is above it.
 */
const CHARACTER = '[A-Za-z0-9ก-ฮะาเ-ๆ๐-๙][ัำิ-ฺ็-๎]{0,4}';
const NAME = new RegExp(`^(?:${CHARACTER}){1,${NICKNAME_LENGTH}}$`);
const LONG = new RegExp(`^(?:${CHARACTER}){${NICKNAME_LENGTH + 1},}$`);

export type NicknameProblem = 'empty' | 'long' | 'characters';

/** What is wrong with a nickname, or null. The app and the server both ask this. A name is never changed or cut. */
export function nicknameProblem(name: string): NicknameProblem | null {
  if (name === '') return 'empty';
  if (NAME.test(name)) return null;
  return LONG.test(name) ? 'long' : 'characters';
}

/** A nickname from an untrusted source, or null. It is only shown, and never says who someone is. */
export const readNickname = (v: unknown): string | null => (typeof v === 'string' && nicknameProblem(v) === null ? v : null);
