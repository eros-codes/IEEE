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
          <h1>این کارت در سامانهٔ انجمن ثبت نشده است</h1>
          <p>لینک این QR با هیچ‌یک از کارت‌های عضویت صادرشده توسط انجمن مطابقت ندارد. اگر این کارت به شما ارائه شده است، از سوی انجمن صادر نشده است.</p>
        </section>
      ) : q.failed ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>در حال حاضر امکان استعلام وجود ندارد</h1>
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
    ? 'کارت عضویت معتبر است'
    : c.status === 'revoked'
      ? 'این کارت باطل شده است'
      : c.membership === 'ended'
        ? 'عضویت دارندهٔ این کارت به پایان رسیده است'
        : 'اعتبار این کارت به پایان رسیده است';
  const text = c.valid
    ? 'این کارت توسط شاخهٔ دانشجویی IEEE دانشگاه تبریز صادر شده و دارندهٔ آن در حال حاضر عضو فعال انجمن است.'
    : c.status === 'revoked'
      ? `این کارت ${c.revokedAt ? `در ${formatJalali(c.revokedAt)} ` : ''}توسط انجمن باطل شده است (برای نمونه به دلیل مفقود شدن یا صدور کارت جایگزین) و دیگر اعتبار ندارد.`
      : c.membership === 'ended'
        ? 'این کارت از سوی انجمن صادر شده، اما دارندهٔ آن دیگر عضو انجمن نیست.'
        : `این کارت تا ${formatJalali(c.validUntil)} اعتبار داشت. ${c.membership === 'active' ? 'دارندهٔ آن همچنان عضو انجمن است و می‌تواند کارت سال جدید را از دفتر انجمن دریافت کند.' : ''}`;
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
          <dt>دارندهٔ کارت</dt>
          <dd>{c.nameFa}</dd>
        </div>
        {c.tier && (
          <div>
            <dt>سطح عضویت (فعلی)</dt>
            <dd>
              <TierBadge tier={c.kindNow ?? c.tier} prefix="" />
              {c.kindNow && c.kindNow !== c.kind ? ` — کارت با سطح ${CARD_KIND_LABEL[c.kind]} چاپ شده است` : ''}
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
