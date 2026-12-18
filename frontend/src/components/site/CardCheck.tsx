'use client';

import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { CARD_KIND_LABEL, useApiImage, type CardCheck as Check } from '@/lib/cards';
import { faDigits, formatJalali } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { Breadcrumb } from './PageIntro';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import { TierBadge } from '../ui/TierBadge';
import styles from '@/app/(site)/certificates/cert.module.css';

const SERIAL = /^[A-Z]{2}-\d{5}$/;

/**
 * A scanned membership card. Read fresh from the API on every visit (a card revoked a minute ago shows as revoked);
 * signed-in staff who can see members also get the photo on the card (to compare with the face) and a link to the
 * member's panel.
 */
export function CardCheck({ serial, sig }: { serial: string; sig: string }) {
  const ok = SERIAL.test(serial) && /^[A-Za-z0-9_-]{10}$/.test(sig);
  const q = useApi<Check>(ok ? `/cards/${serial}/${sig}` : null);
  const photo = useApiImage(q.data?.staff ? `/admin/cards/by-serial/${serial}/photo` : null);
  const notFound = !ok || (q.error instanceof ApiError && q.error.status === 404);

  return (
    <div className={`wrap ${styles.page}`}>
      <Breadcrumb items={[{ label: 'استعلام کارت عضویت' }, { label: ok ? serial : 'کارت نامعتبر' }]} />
      {notFound ? (
        <section className={`${styles.card} ${styles.bad}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="close" size={28} strokeWidth={2.2} />
          </span>
          <h1>این کارت در سامانهٔ انجمن ثبت نشده</h1>
          <p>لینک این QR با هیچ کارت عضویتی که انجمن صادر کرده جور نیست. اگه کارت رو کسی بهت نشون داده، از طرف انجمن صادر نشده.</p>
        </section>
      ) : q.failed ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>الان نمی‌شه استعلام گرفت</h1>
          <p>{q.failed}</p>
        </section>
      ) : !q.data ? (
        <Loading />
      ) : (
        <Result c={q.data} photo={photo.url} />
      )}
    </div>
  );
}

function Result({ c, photo }: { c: Check; photo: string | null }) {
  const title = c.valid
    ? 'کارت عضویت معتبره'
    : c.status === 'revoked'
      ? 'این کارت باطل شده'
      : c.membership === 'ended'
        ? 'عضویت صاحب این کارت تموم شده'
        : 'اعتبار این کارت تموم شده';
  const text = c.valid
    ? 'این کارت رو شاخهٔ دانشجویی IEEE دانشگاه تبریز صادر کرده و صاحبش الان عضو فعال انجمنه.'
    : c.status === 'revoked'
      ? `این کارت ${c.revokedAt ? `در ${formatJalali(c.revokedAt)} ` : ''}توسط انجمن باطل شده (مثلاً گم شده یا کارت تازه‌ای جاش صادر شده) و دیگه اعتبار نداره.`
      : c.membership === 'ended'
        ? 'کارت از طرف انجمن صادر شده، ولی صاحبش دیگه عضو نیست.'
        : `این کارت تا ${formatJalali(c.validUntil)} اعتبار داشت. ${c.membership === 'active' ? 'صاحبش هنوز عضو انجمنه؛ کارت سال جدیدش رو از اتاق انجمن بگیره.' : ''}`;
  return (
    <section className={`${styles.card} ${c.valid ? styles.ok : styles.bad}`} aria-labelledby="card-h" data-testid="card-check">
      <span className={styles.icon} aria-hidden="true">
        <Icon name={c.valid ? 'check' : 'close'} size={28} strokeWidth={2.2} />
      </span>
      <h1 id="card-h">{title}</h1>
      <p>{text}</p>
      {photo && <img src={photo} alt={`عکس روی کارت ${c.nameFa}`} style={{ width: 120, borderRadius: 8, border: '1px solid var(--line)' }} />}
      <dl className={styles.rows}>
        <div>
          <dt>صاحب کارت</dt>
          <dd>{c.nameFa}</dd>
        </div>
        {c.tier && (
          <div>
            <dt>سطح عضو (الان)</dt>
            <dd>
              <TierBadge tier={c.kindNow ?? c.tier} prefix="" />
              {c.kindNow && c.kindNow !== c.kind ? ` — کارتش ${CARD_KIND_LABEL[c.kind]} چاپ شده` : ''}
            </dd>
          </div>
        )}
        <div>
          <dt>اعتبار تا</dt>
          <dd>{formatJalali(c.validUntil)}</dd>
        </div>
        <div>
          <dt>شمارهٔ سریال</dt>
          <dd className="mono ltr">{c.serial}</dd>
        </div>
        {c.staff && (
          <>
            {c.staff.studentId && (
              <div>
                <dt>کد دانشجویی</dt>
                <dd className="mono">{faDigits(c.staff.studentId)}</dd>
              </div>
            )}
            {c.staff.revokeReason && (
              <div>
                <dt>دلیل باطل شدن</dt>
                <dd>{c.staff.revokeReason}</dd>
              </div>
            )}
          </>
        )}
      </dl>
      {c.staff && (
        <Link href={`/admin/members?status=${c.membership === 'active' ? 'approved' : 'cancelled'}&id=${c.staff.membershipId}`} className={styles.again}>
          پروندهٔ عضو در پنل
        </Link>
      )}
    </section>
  );
}
