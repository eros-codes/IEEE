'use client';

import { useCallback, useEffect, useRef, useState, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { EventDetail, MyRegistration } from '@/lib/content-types';
import { REG_STATE_LABEL, TYPE_LABEL, canRegister, eventHref, priceLabel, seats, seriesLine, whenLine } from '@/lib/events';
import { dateLong, faDigits, isFree, toman, untilText } from '@/lib/fa';
import { copyText, mmss, useCountdown, useNow } from '@/lib/hooks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { Pill, type Tone } from '@/components/ui/Pill';
import { RegisterModal, type Registered } from './RegisterModal';
import styles from './RegisterBox.module.css';
import { useApi } from '@/lib/query';

export type BoxEvent = Omit<EventDetail, 'descriptionFa' | 'outcomesFa' | 'speakers' | 'sponsors' | 'posts' | 'albums'>;

const STATE_TONE: Record<string, Tone> = { open: 'ok', walk_in: 'ok', waitlist: 'copper', full: 'muted', closed: 'muted', not_open: 'brand', ended: 'muted', cancelled: 'danger' };

/**
 * The sticky box beside an event: price, seats, dates and the one next step for this visitor.
 * The page HTML is cached for everyone, so the seats and the visitor's own registration are read again here.
 */
export function RegisterBox({ event }: { event: BoxEvent }) {
  const { status, user } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [boxSeen, setBoxSeen] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);
  const now = useNow(30_000);

  // the seats and my registration, read again in the browser once the session check is done (by then an expired
  // access token has been refreshed, so the API sees who this is); a failure keeps the cached numbers
  const freshQ = useApi<EventDetail>(status !== 'loading' ? `/events/${encodeURIComponent(event.slug)}` : null);
  const fresh = freshQ.data;
  const ev = useMemo(
    () =>
      fresh
        ? { ...event, registration: fresh.registration, myRegistration: fresh.myRegistration, onlineLink: fresh.onlineLink, capacity: fresh.capacity, status: fresh.status }
        : event,
    [event, fresh],
  );
  const myId = fresh?.myRegistration?.id;
  const mineQ = useApi<MyRegistration>(myId ? `/me/registrations/${myId}` : null);
  const mine = myId ? (mineQ.data ?? null) : null;
  // true once this visitor's own state has been read (until then the button can't know what to offer)
  const live = (!!fresh || !!freshQ.failed) && (!myId || !!mineQ.data || !!mineQ.failed);
  const reloadFresh = freshQ.reload;
  const reloadMine = mineQ.reload;
  const reload = useCallback(async () => {
    await Promise.all([reloadFresh(), myId ? reloadMine() : undefined]);
  }, [reloadFresh, reloadMine, myId]);

  // the mobile bar shows only while the box itself is off screen
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setBoxSeen(e.isIntersecting), { rootMargin: '0px 0px -80px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const reg = ev.registration;
  const my = ev.myRegistration;
  const s = reg.state === 'walk_in' ? null : seats(ev);
  const free = isFree(ev.price);
  const holdLeft = useCountdown(my?.status === 'pending_payment' && my.holdExpiresAt ? new Date(my.holdExpiresAt).getTime() : null);
  const deadline = reg.state === 'open' && now ? untilText(reg.closesAt, now) : null;
  const memberCheaper = ev.memberPrice !== null && BigInt(ev.memberPrice) < BigInt(ev.price);
  const next = eventHref(ev.slug);

  const pay = async () => {
    if (!my) return;
    setPaying(true);
    try {
      const r = await api<{ payUrl: string }>(`/me/registrations/${my.id}/pay`, { method: 'POST' });
      window.location.assign(r.payUrl);
    } catch (e) {
      toast.error(errorText(e));
      setPaying(false);
      void reload();
    }
  };

  const onRegistered = (r: Registered | null) => {
    if (r?.payUrl) return; // the modal is already on its way to the bank
    void reload();
  };

  // the main action, shared by the box and the mobile bar
  let action: React.ReactNode = null;
  let note: React.ReactNode = null;
  if (my?.status === 'confirmed') {
    action = (
      <ButtonLink href="/account/events" full size="lg">
        <Icon name="ticket" size={18} />
        {ev.isTeamBased ? 'بلیت ورود تیم' : 'مشاهدهٔ بلیت'}
      </ButtonLink>
    );
  } else if (my?.status === 'pending_payment') {
    action = (
      <Button full size="lg" onClick={pay} loading={paying}>
        پرداخت {toman(my.amount)}
      </Button>
    );
    note =
      holdLeft > 0 ? <>جای شما تا {faDigits(mmss(holdLeft))} دیگر رزرو شده است</> : <>مهلت رزرو جای شما به پایان رسیده است؛ در صورت وجود ظرفیت، با پرداخت دوباره رزرو می‌شود</>;
  } else if (my?.status === 'waitlisted') {
    note = <>در فهرست انتظار هستید. در صورت خالی شدن ظرفیت پیامک دریافت می‌کنید و جای شما تا ۲۴ ساعت رزرو می‌شود.</>;
  } else if (canRegister(reg.state)) {
    const label = reg.state === 'waitlist' ? 'ورود به فهرست انتظار' : `ثبت‌نام در ${TYPE_LABEL[ev.eventType]}`;
    action =
      status === 'guest' ? (
        <ButtonLink href={`/login?next=${encodeURIComponent(next)}`} full size="lg">
          {label}
        </ButtonLink>
      ) : (
        <Button full size="lg" onClick={() => setOpen(true)} loading={status === 'loading' || !live}>
          {label}
        </Button>
      );
    if (status === 'guest') note = <>برای ثبت‌نام، ابتدا وارد حساب کاربری خود شوید؛ ثبت‌نام در سایت تنها دو دقیقه زمان می‌برد.</>;
    else if (deadline) note = <>مهلت ثبت‌نام: {deadline} دیگر</>;
  } else if (reg.state === 'walk_in') {
    note = <>ثبت‌نام لازم نیست و ورود برای همه آزاد است. کافی است سر وقت در محل برگزاری حاضر شوید.</>;
  } else if (reg.state === 'not_open' && ev.registrationOpensAt) {
    note = <>ثبت‌نام از {dateLong(ev.registrationOpensAt)} آغاز می‌شود.</>;
  }

  return (
    <>
      <div className={styles.box} ref={boxRef}>
        <div className={styles.pills}>
          <Pill tone={my?.status === 'confirmed' ? 'ok' : STATE_TONE[reg.state]}>{my?.status === 'confirmed' ? 'ثبت‌نام شما قطعی است' : REG_STATE_LABEL[reg.state]}</Pill>
          {ev.hasCertificate && <Pill tone="copper">گواهی دارد</Pill>}
        </div>

        {reg.state !== 'ended' && reg.state !== 'cancelled' && (
          <div className={styles.price}>
            <span className={styles.label}>هزینهٔ شرکت</span>
            <strong className={free ? styles.free : undefined}>{priceLabel(ev)}</strong>
            {free ? (
              <span className={styles.sub}>برای اعضا و غیراعضا</span>
            ) : (
              memberCheaper && <span className={styles.member}>اعضا: {isFree(ev.memberPrice) ? 'رایگان' : toman(ev.memberPrice)}</span>
            )}
          </div>
        )}

        {s && reg.state !== 'ended' && reg.state !== 'cancelled' && (
          <div className={styles.cap}>
            <div className={styles.capRow}>
              <span>ظرفیت</span>
              <span>
                {faDigits(s.taken)} از {faDigits(s.capacity)} نفر
              </span>
            </div>
            <div className={styles.bar} role="progressbar" aria-label="ظرفیت پرشده" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={s.taken}>
              <i style={{ width: `${Math.min(100, (s.taken / s.capacity) * 100)}%` }} />
            </div>
          </div>
        )}

        <ul className={styles.meta}>
          <li>
            <Icon name="calendar" size={17} />
            {whenLine(ev)}
          </li>
          {ev.plannedSessions && (
            <li>
              <Icon name="layers" size={17} />
              {seriesLine(ev)}
            </li>
          )}
          <li>
            <Icon name={ev.isOnline ? 'online' : 'pin'} size={17} />
            {ev.isOnline ? 'آنلاین — لینک پس از ثبت‌نام' : ev.venueFa || 'محل برگزاری به‌زودی اعلام می‌شود'}
          </li>
          {ev.isTeamBased && ev.minTeamSize && ev.maxTeamSize && (
            <li>
              <Icon name="users" size={17} />
              تیم‌های {faDigits(ev.minTeamSize)} تا {faDigits(ev.maxTeamSize)} نفره
            </li>
          )}
          {ev.hasCertificate && (
            <li>
              <Icon name="award" size={17} />
              {ev.certificateMinAttendance && ev.sessions.length > 1
                ? `گواهی با حضور در ${faDigits(ev.certificateMinAttendance)} جلسه از ${faDigits(ev.sessions.length)} جلسه`
                : 'گواهی حضور برای همهٔ شرکت‌کنندگان'}
            </li>
          )}
        </ul>

        {mine?.team && (
          <div className={styles.team}>
            <span className={styles.label}>تیم شما</span>
            <strong>
              <bdi>{mine.team.name}</bdi>
            </strong>
            {mine.team.inviteCode && (
              <button
                type="button"
                className={styles.code}
                onClick={async () => ((await copyText(mine.team!.inviteCode!)) ? toast.ok('کد دعوت کپی شد') : toast.error('کپی نشد؛ کد را دستی بنویسید'))}
                aria-label={`کپی کد دعوت ${mine.team.inviteCode}`}
              >
                کد دعوت هم‌تیمی‌ها: <span className="mono ltr">{mine.team.inviteCode}</span>
                <Icon name="copy" size={15} />
              </button>
            )}
          </div>
        )}

        {my?.status === 'confirmed' && ev.onlineLink && (
          <a href={ev.onlineLink} target="_blank" rel="noopener noreferrer" className={styles.online}>
            <Icon name="link" size={16} />
            لینک ورود به جلسهٔ آنلاین
          </a>
        )}

        {action}
        {note && <p className={styles.note}>{note}</p>}
        {my?.status === 'confirmed' && user && <p className={styles.note}>بلیت و جزئیات آن در بخش «رویدادهای من» قرار دارد و پیامک آن نیز برای شما ارسال شده است.</p>}

        <Share slug={ev.slug} title={ev.titleFa} />
      </div>

      {action && !boxSeen && !open && (
        <div className={styles.mobileBar}>
          <div className={styles.mobilePrice}>
            <strong className={free ? styles.free : undefined}>{priceLabel(ev)}</strong>
            {deadline && <span>{deadline} تا پایان ثبت‌نام</span>}
          </div>
          <div className={styles.mobileAction}>{action}</div>
        </div>
      )}

      {open && <RegisterModal event={ev} onClose={() => setOpen(false)} onDone={onRegistered} />}
    </>
  );
}

const noSubscribe = () => () => {};

function Share({ slug, title }: { slug: string; title: string }) {
  const toast = useToast();
  // the full address is known only in the browser (empty on the server, so the HTML matches)
  const origin = useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => '',
  );
  const url = origin ? `${origin}${eventHref(slug)}` : '';
  const enc = encodeURIComponent;
  return (
    <div className={styles.share} aria-label="اشتراک‌گذاری">
      <button type="button" onClick={async () => ((await copyText(url)) ? toast.ok('لینک کپی شد') : toast.error('کپی نشد'))}>
        <Icon name="copy" size={15} />
        کپی لینک
      </button>
      <a
        href={url ? `https://t.me/share/url?url=${enc(url)}&text=${enc(title)}` : undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="اشتراک در تلگرام"
        title="تلگرام"
      >
        <BrandIcon name="telegram" size={16} />
      </a>
      <a
        href={url ? `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` : undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="اشتراک در لینکدین"
        title="لینکدین"
      >
        <BrandIcon name="linkedin" size={16} />
      </a>
    </div>
  );
}
