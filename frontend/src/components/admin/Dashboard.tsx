'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { AUDIT_ICON, AUDIT_LABEL, collapseRuns, has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { JALALI_MONTHS, dateShort, faDigits, jalaliMonthOf, lastJalaliMonths, timeAgo, tomanShort } from '@/lib/fa';
import { Avatar } from '../layout/Avatar';
import { ButtonLink } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead, useBadges } from './AdminShell';
import { Failed } from './Failed';
import a from './admin.module.css';
import styles from './Dashboard.module.css';
import { useNow } from '@/lib/hooks';
import { useApi } from '@/lib/query';

interface Person {
  id: string;
  firstNameFa: string;
  lastNameFa: string;
  avatarUrl: string | null;
}
export interface Data {
  members: {
    approved: number;
    approvedRecent: number;
    pending: number;
    oldestPendingAt: string | null;
    queue: {
      id: string;
      createdAt: string;
      user: Person & { userEducation: { universityName: string | null; major: { nameFa: string } | null } | null; userResidence: { city: { nameFa: string } } | null };
    }[];
  } | null;
  registrations: { last30: number; previous30: number } | null;
  income: { events: string; courses: string } | null;
  unreadMessages: number | null;
  upcoming:
    | {
        id: string;
        slug: string;
        titleFa: string;
        startsAt: string;
        endsAt: string;
        status: string;
        capacity: number | null;
        isTeamBased: boolean;
        registrationOpensAt: string | null;
        registrationClosesAt: string | null;
        registered: number;
        teams: number | null;
      }[]
    | null;
  chart: { day: string; events: number; courses: number }[] | null;
  recent: { id: string; action: string; entityType: string; createdAt: string; actor: { firstNameFa: string; lastNameFa: string } | null }[] | null;
}

/** The panel's home: the numbers that matter, what is waiting for a decision, and what is coming up. */
export function Dashboard() {
  const { data: d, failed, reload: load } = useApi<Data>('/admin/dashboard');

  return (
    <>
      <AdminHead title="پیشخوان">
        <NewEvent />
      </AdminHead>
      <div className={a.page}>{failed ? <Failed text={failed} retry={load} /> : !d ? <Loading /> : <Body d={d} reload={load} />}</div>
    </>
  );
}

function NewEvent() {
  const { user } = useAuth();
  if (!has(user, 'events.manage', 'events.manage_own')) return null;
  return (
    <ButtonLink href="/admin/events/new" size="sm">
      <Icon name="plus" size={16} />
      رویداد جدید
    </ButtonLink>
  );
}

function Body({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const now = useNow(60_000);
  const stats: { label: string; icon: IconName; value: string; note: string; tone?: 'warn' | 'bad' | 'muted' }[] = [];
  if (d.members) {
    stats.push({
      label: 'اعضای تأییدشده',
      icon: 'users',
      value: faDigits(d.members.approved.toLocaleString('en-US')),
      note: d.members.approvedRecent ? `+${faDigits(d.members.approvedRecent)} در ۳۰ روز اخیر` : 'در ۳۰ روز اخیر عضو تازه‌ای نیومده',
      tone: d.members.approvedRecent ? undefined : 'muted',
    });
    const days = d.members.oldestPendingAt && now !== null ? Math.floor((now - new Date(d.members.oldestPendingAt).getTime()) / 86_400_000) : 0;
    stats.push({
      label: 'درخواست عضویت در انتظار',
      icon: 'shield',
      value: faDigits(d.members.pending),
      note: d.members.pending ? `قدیمی‌ترین: ${d.members.oldestPendingAt ? timeAgo(d.members.oldestPendingAt) : ''}` : 'همه بررسی شدن',
      tone: !d.members.pending ? 'muted' : days >= 2 ? 'bad' : 'warn',
    });
  }
  if (d.registrations) {
    const { last30, previous30 } = d.registrations;
    const change = previous30 ? Math.round(((last30 - previous30) * 100) / previous30) : null;
    stats.push({
      label: 'ثبت‌نام رویدادها (۳۰ روز)',
      icon: 'ticket',
      value: faDigits(last30),
      note: change === null ? 'نسبت به ۳۰ روز قبل: —' : `${change >= 0 ? '+' : '−'}${faDigits(Math.abs(change))}٪ نسبت به ۳۰ روز قبل`,
      tone: change !== null && change < 0 ? 'bad' : change === null ? 'muted' : undefined,
    });
  }
  if (d.income) {
    const ev = BigInt(d.income.events);
    const co = BigInt(d.income.courses);
    const all = ev + co;
    const pct = (x: bigint) => (all ? faDigits(Number((x * 100n) / all)) : '۰');
    stats.push({
      label: 'درآمد این ماه (تومان)',
      icon: 'card',
      value: tomanShort(all.toString()),
      note: all ? `دوره‌ها ${pct(co)}٪، رویدادها ${pct(ev)}٪` : 'هنوز پرداختی ثبت نشده',
      tone: all ? undefined : 'muted',
    });
  }

  return (
    <>
      {stats.length > 0 && (
        <ul className={a.stats}>
          {stats.map((s) => (
            <li key={s.label} className={a.stat}>
              <span className={a.statHead}>
                {s.label}
                <Icon name={s.icon} size={18} />
              </span>
              <strong>{s.value}</strong>
              <small className={s.tone ? a[s.tone] : undefined}>{s.note}</small>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.grid}>
        {d.chart && <Chart days={d.chart} />}
        {d.members && <Queue queue={d.members.queue} pending={d.members.pending} reload={reload} />}
        {d.upcoming && <Upcoming list={d.upcoming} />}
        {d.recent && <Recent list={d.recent} />}
      </div>
    </>
  );
}

/** Twelve Persian months up to this one; the bars count event registrations, course enrolments, or both. */
function Chart({ days }: { days: NonNullable<Data['chart']> }) {
  const [kind, setKind] = useState<'all' | 'events' | 'courses'>('all');
  const months = useMemo(() => {
    const out = lastJalaliMonths(12).map((x) => ({ ...x, events: 0, courses: 0 }));
    for (const x of days) {
      const at = jalaliMonthOf(`${x.day}T12:00:00+03:30`);
      const slot = out.find((o) => o.y === at.y && o.m === at.m);
      if (slot) {
        slot.events += x.events;
        slot.courses += x.courses;
      }
    }
    return out;
  }, [days]);
  const value = (o: (typeof months)[number]) => (kind === 'events' ? o.events : kind === 'courses' ? o.courses : o.events + o.courses);
  const top = Math.max(1, ...months.map(value));
  const total = months.reduce((s, o) => s + value(o), 0);
  return (
    <section className={`${a.box} ${styles.chartBox}`} aria-labelledby="chart-t">
      <div className={a.boxHead}>
        <h2 id="chart-t">ثبت‌نام‌ها در ۱۲ ماه اخیر</h2>
        <div className={a.tabs} role="group" aria-label="نوع ثبت‌نام">
          {(
            [
              ['all', 'همه'],
              ['events', 'رویدادها'],
              ['courses', 'دوره‌ها'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <ol className={styles.chart}>
        {months.map((o, i) => {
          const v = value(o);
          return (
            <li key={`${o.y}-${o.m}`} className={i === months.length - 1 ? styles.now : undefined} title={`${JALALI_MONTHS[o.m - 1]} ${faDigits(o.y)}: ${faDigits(v)}`}>
              <span className={styles.val}>{v ? faDigits(v) : ''}</span>
              <span className={styles.col} aria-hidden="true">
                <i style={{ height: `${v ? Math.max((v / top) * 100, 3) : 0}%` }} />
              </span>
              <span className={styles.mon}>
                {JALALI_MONTHS[o.m - 1].slice(0, 3)}
                <span className="sr-only">
                  {' '}
                  {faDigits(o.y)}: {faDigits(v)}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className={a.small}>جمع ۱۲ ماه: {faDigits(total.toLocaleString('en-US'))} ثبت‌نام</p>
    </section>
  );
}

function Queue({ queue, pending, reload }: { queue: NonNullable<Data['members']>['queue']; pending: number; reload: () => Promise<void> }) {
  const { user } = useAuth();
  const toast = useToast();
  const { refresh } = useBadges();
  const [busy, setBusy] = useState<string | null>(null);
  const review = has(user, 'members.review');
  const approve = async (id: string, name: string) => {
    setBusy(id);
    try {
      await api(`/admin/memberships/${id}/approve`, { method: 'POST', json: {} });
      toast.ok(`عضویت ${name} تأیید شد`);
      refresh();
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className={a.box} aria-labelledby="queue-t">
      <div className={a.boxHead}>
        <h2 id="queue-t">در انتظار بررسی {pending > 0 && <span className={styles.muted}>({faDigits(pending)})</span>}</h2>
        <Link href="/admin/members">همه</Link>
      </div>
      {queue.length === 0 ? (
        <p className={a.small}>درخواستی در انتظار نیست.</p>
      ) : (
        <ul className={styles.queue}>
          {queue.map((m) => {
            const name = `${m.user.firstNameFa} ${m.user.lastNameFa}`;
            const line = [m.user.userEducation?.major?.nameFa, m.user.userEducation?.universityName, m.user.userResidence?.city.nameFa, timeAgo(m.createdAt)]
              .filter(Boolean)
              .join('، ');
            return (
              <li key={m.id}>
                <Link href={`/admin/members?id=${m.id}`} className={a.person}>
                  <Avatar user={m.user} size={36} />
                  <span>
                    <strong>{name}</strong>
                    <small>{line}</small>
                  </span>
                </Link>
                {review && (
                  <span className={a.actions}>
                    <button
                      type="button"
                      className={`${a.iconBtn} ${a.ok}`}
                      aria-label={`تأیید عضویت ${name}`}
                      title="تأیید"
                      disabled={busy !== null}
                      onClick={() => void approve(m.id, name)}
                    >
                      <Icon name="check" size={16} />
                    </button>
                    <Link href={`/admin/members?id=${m.id}&reject=1`} className={`${a.iconBtn} ${a.bad}`} aria-label={`رد درخواست ${name}`} title="رد (با نوشتن دلیل)">
                      <Icon name="x" size={16} />
                    </Link>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function eventState(e: NonNullable<Data['upcoming']>[number]): [string, 'ok' | 'brand' | 'muted' | 'copper'] {
  const now = Date.now();
  if (e.status === 'draft') return ['پیش‌نویس', 'muted'];
  if (new Date(e.startsAt).getTime() <= now) return ['در جریان', 'ok'];
  if (e.registrationClosesAt && new Date(e.registrationClosesAt).getTime() < now) return ['ثبت‌نام بسته', 'copper'];
  if (e.registrationOpensAt && new Date(e.registrationOpensAt).getTime() > now) return ['ثبت‌نام به‌زودی', 'muted'];
  return ['ثبت‌نام باز', 'brand'];
}

function Upcoming({ list }: { list: NonNullable<Data['upcoming']> }) {
  return (
    <section className={`${a.box} ${styles.wide}`} aria-labelledby="up-t">
      <div className={a.boxHead}>
        <h2 id="up-t">رویدادهای نزدیک</h2>
        <Link href="/admin/events">همهٔ رویدادها</Link>
      </div>
      {list.length === 0 ? (
        <p className={a.small}>رویداد پیش‌رویی نیست.</p>
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th scope="col">رویداد</th>
                <th scope="col">تاریخ</th>
                <th scope="col">ثبت‌نام</th>
                <th scope="col">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => {
                const [label, tone] = eventState(e);
                return (
                  <tr key={e.id}>
                    <td>
                      <Link href={`/admin/events/${e.id}`} className={styles.link}>
                        {e.titleFa}
                      </Link>
                    </td>
                    <td className={a.num}>{dateShort(e.startsAt)}</td>
                    <td className={a.num}>
                      {faDigits(e.registered)}
                      {e.capacity ? `/${faDigits(e.capacity)}` : ''}
                      {e.teams !== null ? `، ${faDigits(e.teams)} تیم` : ''}
                    </td>
                    <td>
                      <Pill tone={tone}>{label}</Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Recent({ list }: { list: NonNullable<Data['recent']> }) {
  return (
    <section className={a.box} aria-labelledby="recent-t">
      <div className={a.boxHead}>
        <h2 id="recent-t">فعالیت اخیر</h2>
        <Link href="/admin/security?tab=audit">همهٔ فعالیت‌ها</Link>
      </div>
      {list.length === 0 ? (
        <p className={a.small}>هنوز فعالیتی ثبت نشده.</p>
      ) : (
        <ul className={styles.recent}>
          {collapseRuns(list).map((r) => (
            <li key={r.id}>
              <Icon name={AUDIT_ICON(r.action)} size={17} />
              <span>
                <strong>
                  {r.actor ? `${r.actor.firstNameFa} ${r.actor.lastNameFa}` : 'سیستم'} {AUDIT_LABEL[r.action] ?? 'تغییری ثبت کرد'}
                  {r.times > 1 && <span className={styles.times}> ({faDigits(r.times)} بار)</span>}
                </strong>
                <small>{timeAgo(r.createdAt)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
