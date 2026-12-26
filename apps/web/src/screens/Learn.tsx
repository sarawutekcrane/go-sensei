import { useState, type ReactNode } from 'react';
import { LESSONS, PUZZLES, type Step, type Text } from '@go-sensei/lessons';
import { fromDiagram, parsePoint, play, pointLabel, whyIllegal, type GameState, type Point } from '@go-sensei/rules';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import type { MessageKey } from '../messages.ts';
import { loadProgress, markDone } from '../progress.ts';
import { useSettings } from '../settings.tsx';
import { Page } from '../ui.tsx';

const SIZE = 9;

function useText() {
  const { settings } = useSettings();
  return (text: Text) => text[settings.lang === 'th' ? 0 : 1];
}

function TopicList({ title, intro, prefix, items }: { title: MessageKey; intro: MessageKey; prefix: string; items: readonly { id: string; title: Text }[] }) {
  const { t } = useSettings();
  const text = useText();
  const done = loadProgress();
  const count = items.filter((i) => done.has(`${prefix}/${i.id}`)).length;
  return (
    <Page back="go" title={t(title)}>
      <p className="help">{t(intro)} · {t('progressDone', { n: count, m: items.length })}</p>
      <nav className="menu">
        {items.map((item, n) => (
          <button key={item.id} onClick={() => go(`${prefix}/${item.id}`)}>
            <span>{n + 1}. {text(item.title)}</span>
            {done.has(`${prefix}/${item.id}`) ? <span className="state">✓ {t('completed')}</span> : <span aria-hidden="true">›</span>}
          </button>
        ))}
      </nav>
    </Page>
  );
}

export const LearnList = () => <TopicList title="learn" intro="learnIntro" prefix="learn" items={LESSONS} />;
export const PuzzleList = () => <TopicList title="puzzles" intro="puzzlesIntro" prefix="puzzles" items={PUZZLES} />;

function LessonLayout({ title, back, count, board, children }: { title: string; back: string; count: string; board: ReactNode; children: ReactNode }) {
  const { t } = useSettings();
  return (
    <main className="match flow lesson">
      <header className="match-bar">
        <button className="btn quiet icon" aria-label={t('back')} onClick={() => go(back)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h1>{title}</h1><span className="step-count">{count}</span>
      </header>
      <div className="board-area"><div className="board-scroll">{board}</div></div>
      <section className="controls">{children}</section>
    </main>
  );
}

const move = (state: GameState, label: string) => {
  const p = parsePoint(label, SIZE)!;
  return play(state, p.x, p.y);
};

/** One diagram with its text and, if it has a task, the learner's answer. */
function StepView({ step, title, back, count, onSolved, actions, oneRow = false }: {
  step: Step; title: string; back: string; count: string; onSolved: () => void; actions: (solved: boolean) => ReactNode;
  /** Puts the actions beside the task's own buttons, to save height on small phones. */
  oneRow?: boolean;
}) {
  const { t, settings } = useSettings();
  const text = useText();
  const [initial] = useState(() => fromDiagram(step.rows, { size: SIZE, rules: 'chinese', komi: 0, handicap: 0 }));
  const [state, setState] = useState(initial);
  const [reply, setReply] = useState<MessageKey | null>(null);
  const [hint, setHint] = useState(false);
  const [line, setLine] = useState<readonly string[]>([]);
  const { task } = step;
  const solved = state !== initial;

  const onPoint = (p: Point) => {
    if (!task || solved) return;
    const label = pointLabel(p, SIZE);
    const reason = whyIllegal(state, p.x, p.y);
    if (reason) setReply(`illegal-${reason}`);
    else if (!task.answers.includes(label)) setReply('tryAgain');
    else {
      setState(move(state, label));
      setReply(null);
      setLine(label === task.answers[0] ? task.line ?? [] : []);
      onSolved();
    }
  };

  return (
    <LessonLayout title={title} back={back} count={count} board={
      <Board size={SIZE} board={state.board} coordinates={settings.coordinates} label={text(step.text)} lastMove={state.lastMove}
        marks={solved ? [] : step.marks?.map((m) => parsePoint(m, SIZE)!)} onPoint={task && !solved ? onPoint : undefined} />
    }>
      <p className="lesson-text">{text(step.text)}</p>
      {task && (
        <div className="lesson-reply" role="status">
          {solved ? <p><span className="good">✓ {t('correct')}</span> {text(task.done)}</p>
            : reply ? <p className="alert">{t(reply)}</p> : <p className="help">{t('tapAnswer')}</p>}
          {!solved && hint && <p className="help">{t('hint')}: {text(task.hint)}</p>}
        </div>
      )}
      {task && (
        <div className="row">
          {!solved && !hint && <button className="btn" onClick={() => setHint(true)}>{t('hint')}</button>}
          {solved && line.length > 0 && <button className="btn" onClick={() => { setState(move(state, line[0]!)); setLine(line.slice(1)); }}>{t('nextMove')}</button>}
          {solved && <button className="btn" onClick={() => { setState(initial); setHint(false); setLine([]); }}>{t('replayTask')}</button>}
          {oneRow && actions(solved)}
        </div>
      )}
      {!oneRow && <div className="row">{actions(solved)}</div>}
    </LessonLayout>
  );
}

export function LessonScreen({ id }: { id: string }) {
  const { t } = useSettings();
  const text = useText();
  const [at, setAt] = useState(0);
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson) return <LearnList />;
  const last = at === lesson.steps.length - 1;
  const finish = () => {
    markDone(`learn/${id}`);
    go('learn');
  };
  return (
    <StepView key={at} step={lesson.steps[at]!} title={text(lesson.title)} back="learn" count={t('stepOf', { n: at + 1, m: lesson.steps.length })} onSolved={() => undefined}
      actions={(solved) => (
        <>
          <button className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}>{t('prev')}</button>
          <button className="btn primary" disabled={!!lesson.steps[at]!.task && !solved} onClick={() => (last ? finish() : setAt(at + 1))}>{t(last ? 'finishLesson' : 'next')}</button>
        </>
      )} />
  );
}

export function PuzzleScreen({ id }: { id: string }) {
  const { t } = useSettings();
  const text = useText();
  const n = PUZZLES.findIndex((p) => p.id === id);
  const puzzle = PUZZLES[n];
  if (!puzzle) return <PuzzleList />;
  const next = PUZZLES[n + 1];
  return (
    <StepView oneRow step={puzzle} title={text(puzzle.title)} back="puzzles" count={t('stepOf', { n: n + 1, m: PUZZLES.length })} onSolved={() => markDone(`puzzles/${id}`)}
      actions={(solved) => <button className={`btn ${solved ? 'primary' : ''}`} onClick={() => go(next ? `puzzles/${next.id}` : 'puzzles')}>{t(next ? 'nextPuzzle' : 'allPuzzles')}</button>} />
  );
}
