import type { Metadata } from 'next';
import Link from 'next/link';
import { getCertificate } from '@/lib/content';
import { ContentError } from '@/lib/server-api';
import { formatJalali, faDigits } from '@/lib/fa';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import { CertForm, normalizeCode } from '@/components/site/CertForm';
import styles from '../cert.module.css';

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: `استعلام گواهی ${normalizeCode(decodeURIComponent((await params).code))}`, robots: { index: false, follow: false } };
}

const TYPE: Record<string, string> = { attendance: 'گواهی حضور', completion: 'گواهی پایان دوره', legacy: 'گواهی' };

/** Always read fresh from the API: a certificate revoked a minute ago must show as revoked. */
export default async function CertificatePage({ params }: Params) {
  const code = normalizeCode(decodeURIComponent((await params).code));
  // undefined: the API couldn't be reached; 'limited': this visitor checked too many codes in a short time
  const c = code ? await getCertificate(code).catch((e: unknown) => (e instanceof ContentError && e.status === 429 ? ('limited' as const) : undefined)) : null;

  return (
    <div className={`wrap ${styles.page}`}>
      <Breadcrumb items={[{ href: '/certificates', label: 'استعلام گواهی' }, { label: code || 'کد نامعتبر' }]} />
      {c === 'limited' ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>تعداد استعلام‌ها بیش از حد مجاز است</h1>
          <p>در چند دقیقهٔ اخیر از این اتصال کدهای زیادی استعلام شده است. لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید.</p>
        </section>
      ) : c === undefined ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>در حال حاضر امکان استعلام وجود ندارد</h1>
          <p>ارتباط با سرور برقرار نشد. لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید.</p>
        </section>
      ) : !c ? (
        <section className={`${styles.card} ${styles.bad}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="close" size={28} strokeWidth={2.2} />
          </span>
          <h1>گواهی‌ای با این کد یافت نشد</h1>
          <p>
            کد <span className="mono ltr">{code}</span> در سامانهٔ انجمن ثبت نشده است. کد را دوباره با گواهی مقایسه کنید؛ اگر از درستی آن اطمینان دارید، این گواهی از سوی انجمن صادر
            نشده است.
          </p>
          <CertForm value={code} />
        </section>
      ) : (
        <section className={`${styles.card} ${c.valid ? styles.ok : styles.bad}`} aria-labelledby="cert-h">
          <span className={styles.icon} aria-hidden="true">
            <Icon name={c.valid ? 'check' : 'close'} size={28} strokeWidth={2.2} />
          </span>
          <h1 id="cert-h">{c.valid ? 'این گواهی معتبر است' : 'این گواهی باطل شده است'}</h1>
          <p>
            {c.valid
              ? 'این گواهی توسط انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز صادر شده و اطلاعات آن با سامانهٔ انجمن مطابقت دارد.'
              : `این گواهی ${c.revokedAt ? `در ${formatJalali(c.revokedAt)} ` : ''}توسط انجمن باطل شده است و دیگر اعتبار ندارد.`}
          </p>
          <dl className={styles.rows}>
            <div>
              <dt>صادرشده برای</dt>
              <dd>
                {c.recipientNameFa}
                {c.recipientNameEn && (
                  <span dir="ltr" lang="en">
                    {c.recipientNameEn}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>{TYPE[c.certType] ?? 'عنوان'}</dt>
              <dd>
                {c.titleFa}
                {c.titleEn && (
                  <span dir="ltr" lang="en">
                    {c.titleEn}
                  </span>
                )}
              </dd>
            </div>
            {c.scorePercent !== null && (
              <div>
                <dt>نمرهٔ آزمون</dt>
                <dd>{faDigits(c.scorePercent)}٪</dd>
              </div>
            )}
            <div>
              <dt>تاریخ صدور</dt>
              <dd>{formatJalali(c.issuedAt)}</dd>
            </div>
            <div>
              <dt>کد گواهی</dt>
              <dd className="mono ltr">{c.code}</dd>
            </div>
          </dl>
          {c.valid && c.pdfUrl && (
            <a href={c.pdfUrl} className={styles.pdf} target="_blank" rel="noopener noreferrer">
              <Icon name="download" size={17} />
              دریافت فایل گواهی
            </a>
          )}
          <Link href="/certificates" className={styles.again}>
            استعلام کد دیگر
          </Link>
        </section>
      )}
    </div>
  );
}
