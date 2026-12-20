import Link from 'next/link';
import type { EventCard as Ev } from '@/lib/content-types';
import { PHASE_LABEL, eventHref, phaseOf, priceLabel, seats, seriesLine, typeLine, whenLine } from '@/lib/events';
import { PHASE_EN, en as enText, enHref, isFreeAmount, priceLabelEn, seriesLineEn, typeLineEn, whenLineEn } from '@/lib/en';
import { faDigits, isFree } from '@/lib/fa';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { Pill, type Tone } from '@/components/ui/Pill';
import styles from './EventCard.module.css';

const PHASE_TONE: Record<string, Tone> = { upcoming: 'brand', ongoing: 'ok', past: 'muted', cancelled: 'danger' };

/** One event in a grid: cover, status, type, date, place, seats, price and the next step. Rendered on the server. `en`: on /en. */
export function EventCard({ e, now, en }: { e: Ev; now: number; en?: boolean }) {
  if (en) return <EventCardEn e={e} now={now} />;
  const phase = phaseOf(e, now);
  const s = seats(e);
  const action =
    phase === 'past'
      ? 'جزئیات'
      : phase === 'cancelled'
        ? 'جزئیات'
        : phase === 'ongoing' && e.eventType === 'competition'
          ? 'نتایج زنده'
          : e.registration.state === 'open'
            ? 'ثبت‌نام'
            : e.registration.state === 'waitlist'
              ? 'فهرست انتظار'
              : 'جزئیات';
  return (
    <Link href={eventHref(e.slug)} className={styles.card}>
      <div className={styles.media}>
        <Cover src={e.coverUrl} alt="" className={styles.cover} />
        <Pill tone={PHASE_TONE[phase]} className={styles.phase}>
          {PHASE_LABEL[phase]}
        </Pill>
      </div>
      <div className={styles.body}>
        <span className={styles.type}>
          {typeLine(e)}
          {e.plannedSessions ? `، ${seriesLine(e)}` : ''}
        </span>
        <h3 className={styles.title}>{e.titleFa}</h3>
        <span className={styles.meta}>
          <Icon name="calendar" size={16} />
          {whenLine(e)}
        </span>
        <span className={styles.meta}>
          <Icon name={e.isOnline ? 'online' : 'pin'} size={16} />
          {e.isOnline ? 'آنلاین — لینک پس از ثبت‌نام' : e.venueFa || 'محل برگزاری به‌زودی اعلام می‌شود'}
        </span>
        {s && phase !== 'past' && phase !== 'cancelled' && (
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
        <div className={styles.foot}>
          <span className={isFree(e.price) ? styles.free : styles.price}>{priceLabel(e)}</span>
          <span className={styles.go}>{action}</span>
        </div>
      </div>
    </Link>
  );
}

/** The English card: the same layout, English text only (the list only has events with an English title). */
function EventCardEn({ e, now }: { e: Ev; now: number }) {
  const phase = phaseOf(e, now);
  const s = seats(e);
  const action =
    phase === 'ongoing' && e.eventType === 'competition'
      ? 'Live results'
      : phase !== 'past' && phase !== 'cancelled' && e.registration.state === 'open'
        ? 'Register'
        : phase !== 'past' && phase !== 'cancelled' && e.registration.state === 'waitlist'
          ? 'Waiting list'
          : 'Details';
  const series = seriesLineEn(e);
  return (
    <Link href={enHref(eventHref(e.slug))} className={styles.card}>
      <div className={styles.media}>
        <Cover src={e.coverUrl} alt="" label="Photo" className={styles.cover} />
        <Pill tone={PHASE_TONE[phase]} className={styles.phase}>
          {PHASE_EN[phase]}
        </Pill>
      </div>
      <div className={styles.body}>
        <span className={styles.type}>
          {typeLineEn(e)}
          {series ? ` · ${series}` : ''}
        </span>
        <h3 className={styles.title}>{enText(e.titleEn)}</h3>
        <span className={styles.meta}>
          <Icon name="calendar" size={16} />
          {whenLineEn(e)}
        </span>
        <span className={styles.meta}>
          <Icon name={e.isOnline ? 'online' : 'pin'} size={16} />
          {e.isOnline ? 'Online — link after registration' : (enText(e.venueEn) ?? 'Venue to be announced')}
        </span>
        {s && phase !== 'past' && phase !== 'cancelled' && (
          <div className={styles.cap}>
            <div className={styles.capRow}>
              <span>Seats</span>
              <span>
                {s.taken} of {s.capacity} taken
              </span>
            </div>
            <div className={styles.bar} role="progressbar" aria-label="Seats taken" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={s.taken}>
              <i style={{ width: `${Math.min(100, (s.taken / s.capacity) * 100)}%` }} />
            </div>
          </div>
        )}
        <div className={styles.foot}>
          <span className={isFreeAmount(e.price) ? styles.free : styles.price}>{priceLabelEn(e)}</span>
          <span className={styles.go}>{action}</span>
        </div>
      </div>
    </Link>
  );
}
