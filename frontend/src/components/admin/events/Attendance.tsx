'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv, has } from '@/lib/admin';
import type { AdminEvent, Attendance as Data } from '@/lib/admin-events';
import { ApiError, api, errorText } from '@/lib/api';
import { SESSION_LABEL } from '@/lib/events';
import { dateShort, faDigits, time } from '@/lib/fa';
import { Avatar } from '../../layout/Avatar';
import { Button } from '../../ui/Button';
import { Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Attendance.module.css';
import { EventFrame } from './EventFrame';
import { QrScanner } from './QrScanner';
import { useNow } from '@/lib/hooks';
import { useApi } from '@/lib/query';

export interface CheckinResult {
  alreadyCheckedIn: boolean;
  attendee: { firstNameFa: string; lastNameFa: string; team: string | null };
  session: { id: string; titleFa: string | null; startsAt: string };
}
const NOT_COUNTED = ['break', 'ceremony'];

export function Attendance({ id }: { id: string }) {
  return (
    <EventFrame id={id} tab="attendance" title="حضور و غیاب">
      {(e) => <Board event={e} />}
    </EventFrame>
  );
}

/**
 * Who came to which session: a grid of the confirmed registrants (a press on a cell marks or unmarks them by
 * hand), ticket scanning with the camera or by typing the code, the head count of a session, and issuing
 * certificates once the event is over.
 */
function Board({ event }: { event: AdminEvent }) {
  const { user } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [pending, setPending] = useState<Set<string>>(new Set());
  const clock = useNow(60_000);
  // ticks update the cached copy in place (set), so the sheet doesn't reload after each one
  const { data, failed, reload: load, set: setData } = useApi<Data>(`/admin/events/${event.id}/attendance`);

  const sessions = useMemo(() => (data?.sessions ?? []).filter((s) => s.sessionType !== 'break'), [data]);
  const counted = sessions.filter((s) => !NOT_COUNTED.includes(s.sessionType)).length;
  // the session running now (from an hour before it starts), else the next one, else the last
  const now = clock ?? 0;
  const nowSession =
    sessions.find((s) => new Date(s.startsAt).getTime() - 3_600_000 <= now && now <= new Date(s.endsAt).getTime()) ??
    sessions.find((s) => new Date(s.startsAt).getTime() > now) ??
    sessions[sessions.length - 1];
  const [sessionId, setSessionId] = useState<string>('');
  const focus = sessions.find((s) => s.id === sessionId) ?? nowSession;

  const toggle = async (registrationId: string, sid: string, present: boolean) => {
    const k = `${registrationId}:${sid}`;
    setPending((p) => new Set(p).add(k));
    try {
      await api(`/admin/events/${event.id}/attendance`, { method: 'PUT', json: { registrationId, sessionId: sid, present } });
      setData(
        (d) =>
          d && {
            ...d,
            sessions: d.sessions.map((s) => (s.id === sid ? { ...s, present: s.present + (present ? 1 : -1) } : s)),
            people: d.people.map((p) => (p.registrationId === registrationId ? { ...p, sessionIds: present ? [...p.sessionIds, sid] : p.sessionIds.filter((x) => x !== sid) } : p)),
          },
      );
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPending((p) => {
        const n = new Set(p);
        n.delete(k);
        return n;
      });
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!data) return <Loading />;
  const list = q.trim() ? data.people.filter((p) => `${p.user.firstNameFa} ${p.user.lastNameFa} ${p.user.phone} ${p.team ?? ''}`.includes(q.trim())) : data.people;
  const canCert = data.hasCertificate && has(user, 'certificates.issue');
  const rule = data.hasCertificate
    ? data.minAttendance === null
      ? 'شرط گواهی: حضور در دست‌کم یک جلسه'
      : `شرط گواهی: ${faDigits(data.minAttendance)}٪ (${faDigits(Math.ceil((data.minAttendance * counted) / 100))} از ${faDigits(counted)} جلسه)`
    : 'این رویداد گواهی نداره';

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <div className={a.toolbar}>
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجوی شرکت‌کننده" placeholder="نام، موبایل یا تیم" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className={a.grow} />
          <span className={a.small}>برای ثبت یا حذف حضور روی هر خونه بزن، {rule}</span>
        </div>
        {sessions.length === 0 && (
          <div className={a.note} role="status">
            <Icon name="info" size={18} />
            <span>این رویداد جلسه‌ای نداره؛ برای ثبت حضور، از «اطلاعات رویداد» جلسه‌ها رو اضافه کن.</span>
          </div>
        )}
        {data.people.length === 0 ? (
          <div className={a.empty}>
            <Icon name="users" size={28} />
            <p>هنوز ثبت‌نام قطعی‌ای نیست.</p>
          </div>
        ) : (
          <div className={a.tableWrap}>
            <table className={`${a.table} ${styles.grid}`}>
              <caption className="sr-only">حضور شرکت‌کننده‌ها در جلسه‌ها</caption>
              <thead>
                <tr>
                  <th scope="col">شرکت‌کننده ({faDigits(data.confirmed)})</th>
                  {sessions.map((s, i) => (
                    <th key={s.id} scope="col" className={styles.col} title={`${s.titleFa ?? SESSION_LABEL[s.sessionType]} — ${dateShort(s.startsAt)} ${time(s.startsAt)}`}>
                      <span>جلسهٔ {faDigits(i + 1)}</span>
                      <small>{dateShort(s.startsAt)}</small>
                    </th>
                  ))}
                  {data.hasCertificate && <th scope="col">گواهی</th>}
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.registrationId}>
                    <th scope="row" className={styles.who}>
                      <span className={a.person}>
                        <Avatar user={p.user} size={30} />
                        <span>
                          <strong>
                            {p.user.firstNameFa} {p.user.lastNameFa}
                          </strong>
                          <small>{p.team ?? <span className="ltr">{p.user.phone}</span>}</small>
                        </span>
                      </span>
                    </th>
                    {sessions.map((s, i) => {
                      const on = p.sessionIds.includes(s.id);
                      const busy = pending.has(`${p.registrationId}:${s.id}`);
                      return (
                        <td key={s.id} className={styles.cell}>
                          <button
                            type="button"
                            className={`${styles.mark} ${on ? styles.on : ''}`}
                            aria-pressed={on}
                            aria-label={`${p.user.firstNameFa} ${p.user.lastNameFa} — جلسهٔ ${faDigits(i + 1)}`}
                            disabled={busy}
                            onClick={() => void toggle(p.registrationId, s.id, !on)}
                          >
                            {on ? <Icon name="check" size={15} strokeWidth={2.4} /> : null}
                          </button>
                        </td>
                      );
                    })}
                    {data.hasCertificate && (
                      <td className={a.nowrap}>
                        {p.certificateCode ? (
                          <span className={styles.cert}>
                            <Icon name="award" size={14} />
                            <span className="mono">{p.certificateCode}</span>
                          </span>
                        ) : (
                          <span className={p.eligible ? styles.eligible : styles.notYet}>{p.eligible ? 'واجد شرایط' : `${faDigits(p.percent)}٪`}</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {q && list.length === 0 && <p className={a.small}>کسی با «{q}» پیدا نشد.</p>}
      </div>

      <aside className={styles.side}>
        <CheckinBox
          sessions={sessions}
          sessionId={sessionId}
          setSessionId={setSessionId}
          onDone={(r) => {
            setData(
              (d) =>
                d && {
                  ...d,
                  sessions: d.sessions.map((s) => (s.id === r.session.id && !r.alreadyCheckedIn ? { ...s, present: s.present + 1 } : s)),
                  people: d.people.map((p) =>
                    p.registrationId === r.registrationId && !p.sessionIds.includes(r.session.id) ? { ...p, sessionIds: [...p.sessionIds, r.session.id] } : p,
                  ),
                },
            );
          }}
          people={data.people}
        />
        {focus && (
          <section className={a.box} aria-labelledby="sum-t">
            <h2 id="sum-t" className={styles.h2}>
              خلاصهٔ جلسهٔ {faDigits(sessions.indexOf(focus) + 1)}
            </h2>
            <div className={styles.summary}>
              <Ring value={data.confirmed ? focus.present / data.confirmed : 0} />
              <span>
                <strong>
                  {faDigits(focus.present)} از {faDigits(data.confirmed)}
                </strong>
                <small>
                  {focus.titleFa ?? SESSION_LABEL[focus.sessionType]}، {dateShort(focus.startsAt)} {time(focus.startsAt)}
                </small>
              </span>
            </div>
            {canCert && <IssueButton event={event} ended={data.ended} eligible={data.people.filter((p) => p.eligible && !p.certificateCode).length} onDone={load} />}
            <Button
              variant="secondary"
              full
              onClick={() =>
                downloadCsv(`attendance-${event.slug}`, [
                  ['نام', 'نام خانوادگی', 'موبایل', 'تیم', ...sessions.map((_, i) => `جلسه ${i + 1}`), 'درصد حضور', 'گواهی'],
                  ...data.people.map((p) => [
                    p.user.firstNameFa,
                    p.user.lastNameFa,
                    p.user.phone,
                    p.team,
                    ...sessions.map((s) => (p.sessionIds.includes(s.id) ? '✓' : '')),
                    `${p.percent}%`,
                    p.certificateCode ?? (p.eligible ? 'واجد شرایط' : ''),
                  ]),
                ])
              }
            >
              <Icon name="download" size={16} />
              خروجی Excel حضور
            </Button>
          </section>
        )}
      </aside>
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`${faDigits(pct)} درصد حاضر`} className={styles.ring}>
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
      <circle
        cx="38"
        cy="38"
        r={r}
        fill="none"
        stroke="var(--brand)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${(c * pct) / 100} ${c}`}
        transform="rotate(-90 38 38)"
      />
      <text x="38" y="43" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--ink)">
        {faDigits(pct)}٪
      </text>
    </svg>
  );
}

function CheckinBox({
  sessions,
  sessionId,
  setSessionId,
  onDone,
  people,
}: {
  sessions: Data['sessions'];
  sessionId: string;
  setSessionId: (v: string) => void;
  onDone: (r: CheckinResult & { registrationId: string }) => void;
  people: Data['people'];
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ tone: 'ok' | 'warn' | 'bad'; text: string } | null>(null);
  const send = async (raw: string) => {
    const c = raw.trim().toUpperCase();
    if (c.length < 4 || busy) return;
    setBusy(true);
    try {
      const r = await api<CheckinResult>('/checkin', { method: 'POST', json: { code: c, ...(sessionId ? { sessionId } : {}) } });
      const n = sessions.findIndex((s) => s.id === r.session.id);
      const who = `${r.attendee.firstNameFa} ${r.attendee.lastNameFa}`;
      setLast({
        tone: r.alreadyCheckedIn ? 'warn' : 'ok',
        text: r.alreadyCheckedIn ? `${who} قبلاً برای جلسهٔ ${faDigits(n + 1)} ثبت شده بود` : `${who} — جلسهٔ ${faDigits(n + 1)} ثبت شد`,
      });
      const p = people.find((x) => x.checkinCode === c);
      if (p) onDone({ ...r, registrationId: p.registrationId });
      setCode('');
    } catch (e) {
      setLast({ tone: 'bad', text: e instanceof ApiError && e.code === 'ticket_not_found' ? `بلیت ${c} پیدا نشد` : errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={a.box} aria-labelledby="ci-t">
      <h2 id="ci-t" className={styles.h2}>
        چک‌این با QR
      </h2>
      <Select aria-label="جلسه" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
        <option value="">جلسهٔ در حال برگزاری (خودکار)</option>
        {sessions.map((s, i) => (
          <option key={s.id} value={s.id}>
            جلسهٔ {faDigits(i + 1)} — {dateShort(s.startsAt)}
            {s.titleFa ? `، ${s.titleFa}` : ''}
          </option>
        ))}
      </Select>
      <QrScanner onCode={(c) => void send(c)} paused={busy} />
      <div aria-live="polite">
        {last && (
          <p className={`${styles.result} ${styles[last.tone]}`}>
            <Icon name={last.tone === 'ok' ? 'check' : last.tone === 'warn' ? 'info' : 'alert'} size={17} />
            {last.text}
          </p>
        )}
      </div>
      <form
        className={styles.codeRow}
        onSubmit={(e) => {
          e.preventDefault();
          void send(code);
        }}
      >
        <Input aria-label="کد بلیت" ltr placeholder="کد بلیت" value={code} maxLength={40} autoComplete="off" onChange={(e) => setCode(e.target.value)} />
        <Button type="submit" loading={busy} disabled={code.trim().length < 4}>
          ثبت
        </Button>
      </form>
    </section>
  );
}

function IssueButton({ event, ended, eligible, onDone }: { event: AdminEvent; ended: boolean; eligible: number; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const r = await api<{ issued: number; alreadyHad: number; notEligible: number }>(`/admin/events/${event.id}/certificates${ended ? '' : '?beforeEnd=true'}`, {
        method: 'POST',
      });
      toast.ok(r.issued ? `${faDigits(r.issued)} گواهی صادر شد؛ فایل‌هاشون چند دقیقهٔ دیگه آماده می‌شه` : 'گواهی تازه‌ای برای صدور نبود');
      setOpen(false);
      await onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        full
        onClick={() => setOpen(true)}
        disabled={!eligible || event.status !== 'published'}
        title={event.status !== 'published' ? 'رویداد منتشرنشده یا لغوشده گواهی نداره' : !eligible ? 'کسی منتظر گواهی نیست' : undefined}
      >
        <Icon name="award" size={16} />
        صدور گواهی‌ها{eligible ? ` (${faDigits(eligible)})` : ''}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        busy={busy}
        title="صدور گواهی‌ها"
        footer={
          <>
            <Button onClick={() => void run()} loading={busy}>
              صدور {faDigits(eligible)} گواهی
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p className={a.small}>
          برای {faDigits(eligible)} نفری که شرط حضور رو دارن و هنوز گواهی نگرفتن، گواهی با کد استعلام صادر می‌شه و توی پنل کاربریشون می‌آد. گواهی صادرشده فقط با ابطال برمی‌گرده.
        </p>
        {!ended && <p className={a.small}>⚠️ رویداد هنوز تموم نشده؛ کسایی که جلسه‌های بعد رو بیان و شرط رو بعداً پیدا کنن، باید دوباره صادر کنی.</p>}
      </Modal>
    </>
  );
}
