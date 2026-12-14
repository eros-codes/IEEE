'use client';

import { useCallback, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { clockToMs, msToClock, type AdminEvent, type Attendance, type BoardRow, type ScoreRow } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, timeAgo } from '@/lib/fa';
import { Button, ButtonLink } from '../../ui/Button';
import { FormError, Input } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { EventFrame } from './EventFrame';
import styles from './Results.module.css';
import { eventHref } from '@/lib/events';
import { useAdopt, useAll, useApi } from '@/lib/query';

interface Team {
  id: string;
  name: string;
  inviteCode: string;
  createdAt: string;
  leaderUser: { id: string; firstNameFa: string; lastNameFa: string; phone: string };
  eventRegistrations: { id: string; status: string; user: { firstNameFa: string; lastNameFa: string } }[];
}
interface Entrant {
  key: string;
  teamId?: string;
  registrationId?: string;
  name: string;
  sub: string;
  /** a team under the event's minimum size: it gets no score (shown, and checked again by the server) */
  short?: string;
}
interface Row {
  score: string;
  time: string;
  dq: boolean;
  note: string;
}

export function Results({ id }: { id: string }) {
  return (
    <EventFrame
      id={id}
      tab="results"
      title="تیم‌ها و نتایج"
      actions={(e) =>
        e.status === 'published' ? (
          <ButtonLink href={eventHref(e.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="trophy" size={15} />
            جدول نتایج زنده
          </ButtonLink>
        ) : null
      }
    >
      {(e) => <Board event={e} />}
    </EventFrame>
  );
}

/**
 * Scores round by round: one row per team (or per participant in individual competitions) with the score, the
 * best time and a disqualification switch. The public leaderboard ranks by total score, then best time; it reads
 * the saved scores directly, so saving is publishing.
 */
function Board({ event }: { event: AdminEvent }) {
  const toast = useToast();
  const [round, setRound] = useState(1);
  const [label, setLabel] = useState('');
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reset, setReset] = useState(0);

  // the score form is filled from these, so they're form copies (manual): nothing refetches under an edit
  const scoresQ = useApi<{ scores: ScoreRow[]; rows: BoardRow[] }>(`/admin/events/${event.id}/scores`, { manual: true });
  const teamsQ = useApi<Team[]>(event.isTeamBased ? `/admin/events/${event.id}/teams` : null, { manual: true });
  const peopleQ = useApi<Attendance>(event.isTeamBased ? null : `/admin/events/${event.id}/attendance`, { manual: true });
  const { failed, reload: load } = useAll(scoresQ, teamsQ, peopleQ);
  const scores = scoresQ.data;
  const teams = teamsQ.data;
  const people = peopleQ.data?.people;

  const entrants: Entrant[] = useMemo(
    () =>
      event.isTeamBased
        ? (teams ?? []).map((t) => {
            const n = t.eventRegistrations.filter((r) => r.status === 'confirmed').length;
            return {
              key: `t${t.id}`,
              teamId: t.id,
              name: t.name,
              sub: `${event.minTeamSize && n < event.minTeamSize ? `${faDigits(n)} از حداقل ${faDigits(event.minTeamSize)}` : faDigits(n)} عضو قطعی، سرپرست ${t.leaderUser.firstNameFa} ${t.leaderUser.lastNameFa}`,
              short: event.minTeamSize && n < event.minTeamSize ? `${faDigits(n)} از حداقل ${faDigits(event.minTeamSize)} عضو قطعی` : undefined,
            };
          })
        : (people ?? []).map((p) => ({ key: `r${p.registrationId}`, registrationId: p.registrationId, name: `${p.user.firstNameFa} ${p.user.lastNameFa}`, sub: p.user.phone })),
    [event.isTeamBased, event.minTeamSize, teams, people],
  );
  const rounds = useMemo(() => {
    const m = new Map<number, string | null>();
    for (const s of scores?.scores ?? []) if (!m.has(s.roundNo) || s.roundLabelFa) m.set(s.roundNo, s.roundLabelFa ?? m.get(s.roundNo) ?? null);
    return [...m.entries()].sort((x, y) => x[0] - y[0]);
  }, [scores]);
  const nextRound = (rounds[rounds.length - 1]?.[0] ?? 0) + 1;
  const scoreOf = useCallback(
    (e: Entrant, r: number) => scores?.scores.find((s) => s.roundNo === r && (e.teamId ? s.teamId === e.teamId : s.registrationId === e.registrationId)),
    [scores],
  );

  // fill the form from what's saved for the chosen round: again when the round, the data or the entrants change,
  // and after "discard" (reset)
  const formSource = useMemo(
    () => (scores && (event.isTeamBased ? teams : people) ? { scores, entrants, round, reset } : undefined),
    [scores, teams, people, event.isTeamBased, entrants, round, reset],
  );
  useAdopt(formSource, () => {
    const next: Record<string, Row> = {};
    for (const e of entrants) {
      const s = scoreOf(e, round);
      next[e.key] = { score: s ? String(s.score) : '', time: s ? msToClock(s.bestTimeMs) : '', dq: s?.isDisqualified ?? false, note: s?.note ?? '' };
    }
    setRows(next);
    setLabel(rounds.find((x) => x[0] === round)?.[1] ?? '');
    setDirty(false);
    setErr(null);
  });

  const set = (k: string, p: Partial<Row>) => {
    setRows((r) => ({ ...r, [k]: { ...r[k], ...p } }));
    setDirty(true);
    setErr(null);
  };
  const pick = (r: number) => setRound(r);

  const save = async () => {
    const entries = [];
    for (const e of entrants) {
      const r = rows[e.key];
      if (!r) continue;
      const had = !!scoreOf(e, round);
      if (!r.score.trim() && !r.dq) {
        // emptied: a score that was saved by mistake comes off the round (and the board)
        if (had) entries.push({ ...(e.teamId ? { teamId: e.teamId } : { registrationId: e.registrationId }), roundNo: round, score: null });
        continue;
      }
      const score = Number(r.score.trim().replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)) || '0');
      if (!Number.isInteger(score) || Math.abs(score) > 1_000_000) return setErr(`امتیاز «${e.name}» عدد صحیح نیست.`);
      if (e.short && !r.dq) {
        // an incomplete team: a score it already had is left as it is; a new one isn't given
        const s = scoreOf(e, round);
        if (s && s.score === score && !s.isDisqualified) continue;
        return setErr(`تیم «${e.name}» ناقصه (${e.short}) و امتیاز نمی‌گیره. می‌تونی ردصلاحیتش کنی یا خانه‌اش رو خالی بذاری.`);
      }
      const ms = clockToMs(r.time);
      if (ms === 'bad') return setErr(`زمان «${e.name}» رو مثل ۰۲:۱۴ بنویس.`);
      entries.push({
        ...(e.teamId ? { teamId: e.teamId } : { registrationId: e.registrationId }),
        roundNo: round,
        roundLabelFa: label.trim() || null,
        score,
        bestTimeMs: ms,
        isDisqualified: r.dq,
        note: r.note.trim() || null,
      });
    }
    if (!entries.length) return setErr('امتیازی برای ذخیره وارد نشده.');
    setBusy(true);
    try {
      await api(`/admin/events/${event.id}/scores`, { method: 'PUT', json: { entries } });
      toast.ok(`نتایج راند ${faDigits(round)} ذخیره شد و روی جدول عمومی اومد`);
      await load();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!scores || (event.isTeamBased ? !teams : !people)) return <Loading />;
  const lastAt = scores.scores.reduce<string | null>((m, s) => (!m || s.recordedAt > m ? s.recordedAt : m), null);

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <div className={a.toolbar}>
          <div className={a.tabs} role="group" aria-label="راندها">
            {rounds.map(([n, l]) => (
              <button key={n} type="button" aria-pressed={round === n} disabled={dirty && round !== n} onClick={() => pick(n)}>
                {l || `راند ${faDigits(n)}`}
              </button>
            ))}
            {!rounds.some(([n]) => n === round) && (
              <button type="button" aria-pressed>
                راند {faDigits(round)} (تازه)
              </button>
            )}
            {round !== nextRound && nextRound <= 100 && (
              <button type="button" aria-pressed={false} disabled={dirty} onClick={() => pick(nextRound)}>
                <Icon name="plus" size={14} />
                راند جدید
              </button>
            )}
          </div>
          <span className={a.grow} />
          {dirty ? (
            <span className={a.small}>برای رفتن به راند دیگه، اول ذخیره کن یا بی‌خیال تغییرات شو.</span>
          ) : (
            lastAt && <span className={a.small}>آخرین ثبت: {timeAgo(lastAt)}</span>
          )}
        </div>
        {entrants.length === 0 ? (
          <div className={a.empty}>
            <Icon name="trophy" size={28} />
            <p>{event.isTeamBased ? 'هنوز تیمی ساخته نشده.' : 'هنوز ثبت‌نام قطعی‌ای نیست.'}</p>
          </div>
        ) : (
          <div className={a.tableWrap}>
            <table className={a.table}>
              <caption className="sr-only">امتیازهای راند {faDigits(round)}</caption>
              <thead>
                <tr>
                  <th scope="col">{event.isTeamBased ? 'تیم' : 'شرکت‌کننده'}</th>
                  <th scope="col">امتیاز</th>
                  <th scope="col">بهترین زمان</th>
                  <th scope="col">ردصلاحیت</th>
                  <th scope="col">یادداشت</th>
                  <th scope="col">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {entrants.map((e) => {
                  const r = rows[e.key] ?? { score: '', time: '', dq: false, note: '' };
                  const saved = scoreOf(e, round);
                  return (
                    <tr key={e.key}>
                      <th scope="row">
                        <span className={styles.who}>
                          <strong>{e.name}</strong>
                          <small>{e.sub}</small>
                        </span>
                      </th>
                      <td>
                        <Input
                          aria-label={`امتیاز ${e.name}`}
                          ltr
                          inputMode="numeric"
                          className={styles.num}
                          value={r.score}
                          maxLength={8}
                          onChange={(x) => set(e.key, { score: x.target.value })}
                        />
                      </td>
                      <td>
                        <Input
                          aria-label={`بهترین زمان ${e.name}`}
                          ltr
                          placeholder="mm:ss"
                          className={styles.num}
                          value={r.time}
                          maxLength={10}
                          onChange={(x) => set(e.key, { time: x.target.value })}
                        />
                      </td>
                      <td>
                        <label className={styles.dq}>
                          <input type="checkbox" role="switch" checked={r.dq} onChange={(x) => set(e.key, { dq: x.target.checked })} aria-label={`ردصلاحیت ${e.name}`} />
                          <span aria-hidden="true" />
                        </label>
                      </td>
                      <td>
                        <Input aria-label={`یادداشت ${e.name}`} className={styles.note} value={r.note} maxLength={300} onChange={(x) => set(e.key, { note: x.target.value })} />
                      </td>
                      <td>
                        {saved ? <Pill tone={saved.isDisqualified ? 'danger' : 'ok'}>{saved.isDisqualified ? 'ردصلاحیت' : 'ثبت شد'}</Pill> : <Pill tone="copper">منتظر داور</Pill>}
                        {e.short && <Pill tone="danger">تیم ناقص</Pill>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {event.isTeamBased && teams && teams.length > 0 && <Teams teams={teams} min={event.minTeamSize} />}
      </div>

      <aside className={styles.side}>
        <section className={a.box} aria-labelledby="round-t">
          <h2 id="round-t" className={styles.h2}>
            راند {faDigits(round)}
          </h2>
          <label className={styles.labelField}>
            <span>اسم راند (اختیاری)</span>
            <Input value={label} maxLength={100} placeholder={`مثلاً «فینال»`} onChange={(e) => (setLabel(e.target.value), setDirty(true))} />
          </label>
          <p className={a.small}>
            رتبه خودکار حساب می‌شه: امتیاز کل بیشتر، و با امتیاز برابر زمان کمتر. تیم ردصلاحیت‌شده ته جدول می‌آد. برای حذف امتیاز اشتباه، خانه‌اش رو خالی کن و ذخیره بزن.
          </p>
          <FormError>{err}</FormError>
          <Button full onClick={() => void save()} loading={busy} disabled={!dirty || busy}>
            <Icon name="check" size={16} />
            ذخیره و انتشار نتایج
          </Button>
          {dirty && (
            <Button variant="ghost" full onClick={() => setReset((n) => n + 1)} disabled={busy}>
              بی‌خیال تغییرات
            </Button>
          )}
          <p className={a.small}>
            <Icon name="clock" size={13} /> هر ذخیره با اسم تو ثبت می‌شه.
          </p>
        </section>
        {scores.rows.length > 0 && (
          <section className={a.box} aria-labelledby="board-t">
            <h2 id="board-t" className={styles.h2}>
              جدول کل
            </h2>
            <ol className={styles.board}>
              {scores.rows.map((r) => (
                <li key={r.key} className={r.disqualified ? styles.out : undefined}>
                  <b>{r.rank ? faDigits(r.rank) : '—'}</b>
                  <span>{r.name}</span>
                  <span className="mono">{faDigits(r.total)}</span>
                </li>
              ))}
            </ol>
            {lastAt && <p className={a.small}>به‌روز تا {formatDateTime(lastAt)}</p>}
          </section>
        )}
      </aside>
    </div>
  );
}

function Teams({ teams, min }: { teams: Team[]; min: number | null }) {
  return (
    <section className={a.box} aria-labelledby="teams-t">
      <div className={a.boxHead}>
        <h2 id="teams-t">تیم‌ها ({faDigits(teams.length)})</h2>
      </div>
      <ul className={styles.teams}>
        {teams.map((t) => (
          <li key={t.id}>
            <div>
              <strong>{t.name}</strong>
              {min && t.eventRegistrations.filter((r) => r.status === 'confirmed').length < min ? (
                <small className={styles.short}>ناقص (حداقل {faDigits(min)} عضو قطعی)</small>
              ) : null}
              <small>
                کد دعوت <span className="mono">{t.inviteCode}</span>
              </small>
            </div>
            <ul>
              {t.eventRegistrations.map((r) => (
                <li key={r.id}>
                  {r.user.firstNameFa} {r.user.lastNameFa}
                  {r.status !== 'confirmed' && <small> ({r.status === 'pending_payment' ? 'منتظر پرداخت' : r.status === 'waitlisted' ? 'لیست انتظار' : r.status})</small>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
