import { useState } from 'react';
import { api, useApi } from '../account/api.ts';
import { useMember } from '../account/auth.ts';
import { GAMES, type GameId } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { Page } from '../ui.tsx';

interface Part { used: number; limit: number }
interface Overview {
  members: number;
  fresh: number;
  games: { game: GameId; n: number }[];
  reports: { id: string; reason: 'cheating' | 'stalling' | 'name' | 'other'; at: number; name: string; people: number }[];
  pairs: { game: GameId; one: string; two: string; n: number }[];
  paused: GameId[];
  problems: Record<string, Record<string, number>>;
  lounge: { guests: number; open: number };
  budget: { rooms: Part; steps: Part };
}
const NEARLY = 0.8;

/** The owner's page. The server gives its contents to nobody else. */
export function Admin() {
  const { t, settings } = useSettings();
  const member = useMember();
  const { data, failed, again } = useApi<Overview>(member ? 'admin' : null);
  const [problem, setProblem] = useState(false);
  if (!data) return <Page back="account" title={t('admin')}><p className={failed || !member ? 'alert' : 'help'} role="status">{t(failed || !member ? 'adminOnly' : 'connecting')}</p></Page>;
  const change = (path: string, body: object) => api('PUT', `admin/${path}`, body).then(() => { setProblem(false); again(); }, () => setProblem(true));
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const nameOf = (id: GameId) => t(GAMES.find((g) => g.id === id)!.name);
  const save = () => api<object>('GET', 'admin/backup').then((all) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(all)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `einsun-members-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, () => setProblem(true));
  const part = (label: MessageKey, { used, limit }: Part) => (
    <p>{t(label)}: <strong>{used.toLocaleString()} / {limit.toLocaleString()}</strong>{used >= limit * NEARLY && <span className="alert"> {t('adminNearly')}</span>}</p>
  );
  const days = Object.entries(data.problems).reverse();
  return (
    <Page back="account" title={t('admin')}>
      <div className="form">
        {problem && <p className="alert" role="alert">{t('membersDown')}</p>}
        <p>{t('adminMembers', { n: data.members, f: data.fresh })}</p>
        <p>{t('adminNow', { n: data.lounge.guests, r: data.lounge.open })} <button className="btn quiet" onClick={again}>{t('refresh')}</button></p>
        <section>
          <h2 className="list-title">{t('adminBudget')}</h2>
          {part('adminRooms', data.budget.rooms)}
          {part('adminSteps', data.budget.steps)}
          <p className="help">{t('adminBudgetHelp')}</p>
        </section>
        <section>
          <h2 className="list-title">{t('adminReports')}</h2>
          {data.reports.length === 0 && <p className="help">{t('adminNoReports')}</p>}
          <ul className="people">{data.reports.map((r) => (
            <li key={r.id}><span className="person"><span><strong>{r.name}</strong><small className="help">{t(`report-${r.reason}`)} · {t('adminReporters', { n: r.people })} · {date.format(r.at)}</small></span></span>
              <button className="btn" onClick={() => change('report', { id: r.id })}>{t('adminDone')}</button></li>
          ))}</ul>
          {data.pairs.length > 0 && <><h2 className="list-title">{t('adminPairs')}</h2>{data.pairs.map((p) => <p key={`${p.game}/${p.one}/${p.two}`}>{p.one}, {p.two}: {nameOf(p.game)} · {t('gamesPlayed', { n: p.n })}</p>)}</>}
        </section>
        <section>
          <h2 className="list-title">{t('adminGames')}</h2>
          {GAMES.map((g) => (
            <label key={g.id} className="toggle"><span>{t(g.name)} <small className="help">{t('adminPlayed', { n: data.games.find((x) => x.game === g.id)?.n ?? 0 })}</small></span>
              <input type="checkbox" role="switch" checked={!data.paused.includes(g.id)} onChange={(e) => change('game', { game: g.id, on: e.target.checked })} /></label>
          ))}
          <p className="help">{t('adminGamesHelp')}</p>
        </section>
        <section>
          <h2 className="list-title">{t('adminProblems')}</h2>
          {days.length === 0 && <p className="help">{t('adminNoProblems')}</p>}
          {days.map(([day, kinds]) => <p key={day}>{day}: {Object.entries(kinds).map(([k, n]) => `${t(`problem-${k}` as MessageKey)} ${n}`).join(', ')}</p>)}
        </section>
        <section>
          <button className="btn" onClick={save}>{t('adminBackup')}</button>
          <p className="help">{t('adminBackupHelp')}</p>
        </section>
      </div>
    </Page>
  );
}
