'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { EventDetail, MyRegistration } from '@/lib/content-types';
import { REG_STATUS_LABEL, eventHref } from '@/lib/events';
import { dateRange, faDigits, isFree, toman } from '@/lib/fa';
import { copyText, mmss, useCountdown, useNow } from '@/lib/hooks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill, type Tone } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { PageHead } from './AccountShell';
import styles from './MyEvents.module.css';
import { useApi } from '@/lib/query';
import { useQuery } from '@tanstack/react-query';

const STATUS_TONE: Record<string, Tone> = { confirmed: 'ok', pending_payment: 'copper', waitlisted: 'brand', cancelled: 'muted' };

interface TeamInfo {
  id: string;
  name: string;
  inviteCode: string | null;
  members: { id: string; firstNameFa: string; lastNameFa: string; status: string; isLeader: boolean }[];
  minSize: number | null;
  confirmed: number;
}

/** «رویدادهای من»: one ticket per registration, with its QR, calendar file, payment and cancel actions. */
export function MyEvents() {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  // fixed at load so the split between tabs doesn't move while the page is open
  const [now] = useState(() => Date.now());

  const { data: list, failed, reload: load } = useApi<MyRegistration[]>('/me/registrations');

  const { upcoming, past } = useMemo(() => {
    const up: MyRegistration[] = [];
    const old: MyRegistration[] = [];
    for (const r of list ?? []) (new Date(r.event.endsAt).getTime() > now || r.event.seriesOpen ? up : old).push(r);
    up.sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
    return { upcoming: up, past: old };
  }, [list, now]);

  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <>
      <PageHead title="رویدادهای من">
        <div className={styles.tabs} role="tablist" aria-label="زمان رویداد">
          {(['upcoming', 'past'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={styles.tab} onClick={() => setTab(t)}>
              {t === 'upcoming' ? 'پیش‌رو' : 'گذشته'} ({faDigits((t === 'upcoming' ? upcoming : past).length)})
            </button>
          ))}
        </div>
      </PageHead>
      <p className={styles.lead}>بلیت QR را هنگام ورود ارائه دهید؛ حضور شما در هر جلسه با همین بلیت ثبت می‌شود.</p>

      {failed ? (
        <div className={styles.empty}>
          <p>{failed}</p>
          <Button variant="secondary" onClick={load}>
            تلاش دوباره
          </Button>
        </div>
      ) : !list ? (
        <Loading />
      ) : shown.length === 0 ? (
        <div className={styles.empty}>
          <Icon name="ticket" size={30} />
          <h2>{tab === 'upcoming' ? 'ثبت‌نام فعالی ندارید' : 'هنوز در رویدادی شرکت نکرده‌اید'}</h2>
          <p>{tab === 'upcoming' ? 'کارگاه‌ها، همایش‌ها و مسابقه‌های این نیم‌سال را ببینید و ثبت‌نام کنید.' : 'رویدادهایی که در آن‌ها شرکت کنید، در این بخش باقی می‌مانند.'}</p>
          <ButtonLink href="/events" variant="secondary">
            دیدن رویدادها
          </ButtonLink>
        </div>
      ) : (
        <ul className={styles.list}>
          {shown.map((r) => (
            <li key={r.id}>
              <Ticket r={r} past={tab === 'past'} onChange={load} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Ticket({ r, past, onChange }: { r: MyRegistration; past: boolean; onChange: () => void }) {
  const toast = useToast();
  const e = r.event;
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState<'pay' | 'cancel' | 'ics' | null>(null);
  const holdLeft = useCountdown(r.status === 'pending_payment' && r.holdExpiresAt ? new Date(r.holdExpiresAt).getTime() : null);
  const now = useNow(60_000);
  const started = now === null || new Date(e.startsAt).getTime() <= now; // unknown yet (hydrating): no cancel button
  const paidConfirmed = r.status === 'confirmed' && !isFree(r.amount);
  const canCancel = !past && !started && !paidConfirmed && r.status !== 'cancelled';

  // the ticket's QR, drawn once per code (cached like data; a failure just leaves the placeholder)
  const code = r.checkinCode;
  const qr =
    useQuery({
      queryKey: ['qr', code],
      queryFn: () => QRCode.toString(code!, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B1B2E', light: '#FFFFFF' } }),
      enabled: !!code,
      staleTime: Infinity,
      retry: false,
    }).data ?? null;
  const team = useApi<TeamInfo>(r.team ? `/me/registrations/${r.id}/team` : null).data ?? null;

  const pay = async () => {
    setBusy('pay');
    try {
      const res = await api<{ payUrl: string }>(`/me/registrations/${r.id}/pay`, { method: 'POST' });
      window.location.assign(res.payUrl);
    } catch (err) {
      toast.error(errorText(err));
      setBusy(null);
      onChange();
    }
  };

  const cancel = async () => {
    setBusy('cancel');
    try {
      await api(`/me/registrations/${r.id}`, { method: 'DELETE' });
      toast.ok('ثبت‌نام شما لغو شد');
      setConfirmCancel(false);
      onChange();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const calendar = async () => {
    setBusy('ics');
    try {
      // the sessions make one calendar entry each (a 6-week class is 6 entries)
      const detail = await api<EventDetail>(`/events/${encodeURIComponent(e.slug)}`).catch(() => null);
      downloadIcs(r, detail);
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className={`${styles.ticket} ${past ? styles.past : ''}`} aria-labelledby={`t-${r.id}`}>
      <div className={styles.body}>
        <div className={styles.pills}>
          <Pill tone={STATUS_TONE[r.status]}>{REG_STATUS_LABEL[r.status]}</Pill>
          {r.payment?.status === 'paid' && (
            <Pill tone="muted" dot={false}>
              پرداخت‌شده، {toman(r.amount)}
            </Pill>
          )}
          {r.discountCode && (
            <Pill tone="muted" dot={false}>
              کد <span className="mono ltr">{r.discountCode.code}</span>
            </Pill>
          )}
        </div>
        <h2 id={`t-${r.id}`} className={styles.title}>
          {e.archivedAt ? e.titleFa : <Link href={eventHref(e.slug)}>{e.titleFa}</Link>}
        </h2>
        <span className={styles.meta}>
          <Icon name="calendar" size={16} />
          {dateRange(e.startsAt, e.endsAt)}
        </span>
        <span className={styles.meta}>
          <Icon name={e.isOnline ? 'online' : 'pin'} size={16} />
          {e.isOnline ? (e.onlineLink ? 'آنلاین' : 'آنلاین — لینک پس از قطعی شدن ثبت‌نام') : e.venueFa || 'محل به‌زودی اعلام می‌شود'}
        </span>

        {team && (
          <div className={styles.team}>
            <span className={styles.teamName}>
              <Icon name="users" size={16} />
              تیم <bdi>{team.name}</bdi>
              <small>{faDigits(team.members.length)} عضو</small>
            </span>
            <span className={styles.members}>
              {team.members.map((m) => (
                <span key={m.id} className={m.status === 'confirmed' ? undefined : styles.memberPending} title={REG_STATUS_LABEL[m.status as keyof typeof REG_STATUS_LABEL]}>
                  {m.firstNameFa} {m.lastNameFa}
                  {m.isLeader && ' (سرگروه)'}
                </span>
              ))}
            </span>
            {!past && team.minSize && team.confirmed < team.minSize ? (
              <span className={styles.short}>
                <Icon name="alert" size={15} />
                تیم هنوز {faDigits(team.minSize - team.confirmed)} عضو قطعی کم دارد (حداقل {faDigits(team.minSize)} نفر)؛ تیم ناقص امتیاز دریافت نمی‌کند.
              </span>
            ) : null}
            {team.inviteCode && !past && (
              <button type="button" className={styles.code} onClick={async () => ((await copyText(team.inviteCode!)) ? toast.ok('کد دعوت کپی شد') : toast.error('کپی نشد'))}>
                کد دعوت: <span className="mono ltr">{team.inviteCode}</span>
                <Icon name="copy" size={14} />
              </button>
            )}
          </div>
        )}

        {r.status === 'pending_payment' && (
          <p className={styles.hold}>
            <Icon name="clock" size={16} />
            {holdLeft > 0
              ? `جای شما تا ${faDigits(mmss(holdLeft))} دیگر رزرو شده است؛ برای قطعی شدن، پرداخت را انجام دهید.`
              : 'مهلت پرداخت به پایان رسیده است؛ در صورت وجود ظرفیت، با پرداخت دوباره رزرو می‌شود.'}
          </p>
        )}
        {r.status === 'waitlisted' && <p className={styles.hold}>در صورت خالی شدن ظرفیت پیامک دریافت می‌کنید و جای شما تا ۲۴ ساعت رزرو می‌شود.</p>}

        {!past && (
          <div className={styles.actions}>
            {r.status === 'pending_payment' && (
              <Button onClick={pay} loading={busy === 'pay'}>
                پرداخت {toman(r.amount)}
              </Button>
            )}
            {r.status === 'confirmed' && e.onlineLink && (
              <a href={e.onlineLink} target="_blank" rel="noopener noreferrer" className={styles.action}>
                <Icon name="link" size={16} />
                ورود به جلسهٔ آنلاین
              </a>
            )}
            {r.status === 'confirmed' && (
              <button type="button" className={styles.action} onClick={calendar} disabled={busy === 'ics'}>
                <Icon name="calendar" size={16} />
                افزودن به تقویم
              </button>
            )}
            {canCancel && (
              <button type="button" className={`${styles.action} ${styles.danger}`} onClick={() => setConfirmCancel(true)}>
                <Icon name="close" size={16} />
                {r.status === 'waitlisted' ? 'خروج از فهرست انتظار' : 'لغو ثبت‌نام'}
              </button>
            )}
          </div>
        )}
        {!past && paidConfirmed && !started && <p className={styles.small}>برای انصراف و بازگشت وجه با انجمن تماس بگیرید.</p>}
      </div>

      <div className={styles.stub}>
        {r.status === 'confirmed' && r.checkinCode ? (
          <>
            {qr ? (
              // the SVG comes from the qrcode library for a code the API generated (letters and digits)
              <div className={styles.qr} role="img" aria-label={`QR بلیت ${r.checkinCode}`} dangerouslySetInnerHTML={{ __html: qr }} />
            ) : (
              <div className={`${styles.qr} ${styles.qrWait}`} aria-hidden="true" />
            )}
            <span className={`${styles.ticketCode} mono ltr`}>{r.checkinCode}</span>
          </>
        ) : (
          <span className={styles.noQr}>
            <Icon name="qr" size={34} strokeWidth={1.4} />
            {r.status === 'pending_payment' ? 'بلیت پس از پرداخت' : r.status === 'waitlisted' ? 'بلیت پس از قطعی شدن' : 'بدون بلیت'}
          </span>
        )}
      </div>

      {confirmCancel && (
        <Modal
          open
          onClose={() => setConfirmCancel(false)}
          busy={busy === 'cancel'}
          title={r.status === 'waitlisted' ? 'خروج از فهرست انتظار؟' : 'لغو ثبت‌نام؟'}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)} disabled={busy === 'cancel'}>
                منصرف شدم
              </Button>
              <Button variant="danger" onClick={cancel} loading={busy === 'cancel'}>
                {r.status === 'waitlisted' ? 'خروج از فهرست' : 'لغو ثبت‌نام'}
              </Button>
            </>
          }
        >
          <p>
            ثبت‌نام شما در «<bdi>{e.titleFa}</bdi>» لغو می‌شود و جای شما به نفر بعدی می‌رسد.
            {team && team.members.length > 1 && ' ثبت‌نام سایر اعضای تیم باقی می‌ماند.'} اگر بعداً منصرف شدید، تا زمانی که ظرفیت وجود داشته باشد می‌توانید دوباره ثبت‌نام کنید.
          </p>
        </Modal>
      )}
    </article>
  );
}

/* ---------------------------------------------------------------- calendar (.ics) */

const icsDate = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const icsText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/[,;]/g, (m) => `\\${m}`);
/** Lines longer than 75 bytes are folded (RFC 5545), counting UTF-8 bytes so Persian text isn't cut mid-letter. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function downloadIcs(r: MyRegistration, detail: EventDetail | null) {
  const e = r.event;
  const url = `${window.location.origin}${eventHref(e.slug)}`;
  const where = e.isOnline ? (e.onlineLink ?? 'آنلاین') : (e.venueFa ?? 'دانشگاه تبریز');
  const parts = detail?.sessions.length
    ? detail.sessions.map((s) => ({ id: s.id, start: s.startsAt, end: s.endsAt, title: s.titleFa ? `${e.titleFa} — ${s.titleFa}` : e.titleFa, where: s.venueFa ?? where }))
    : [{ id: 'all', start: e.startsAt, end: e.endsAt, title: e.titleFa, where }];
  const stamp = icsDate(new Date().toISOString());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IEEE Student Branch - University of Tabriz//FA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const p of parts) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:reg-${r.id}-${p.id}@ieee-tabriz`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(p.start)}`,
      `DTEND:${icsDate(p.end)}`,
      fold(`SUMMARY:${icsText(p.title)}`),
      fold(`LOCATION:${icsText(p.where)}`),
      fold(`DESCRIPTION:${icsText(`بلیت: ${r.checkinCode ?? ''}\n${url}`)}`),
      `URL:${url}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT1H',
      'ACTION:DISPLAY',
      fold(`DESCRIPTION:${icsText(p.title)}`),
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${e.slug}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
