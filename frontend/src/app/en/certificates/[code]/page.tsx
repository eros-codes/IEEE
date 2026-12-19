import type { Metadata } from 'next';
import Link from 'next/link';
import { getCertificate } from '@/lib/content';
import { EN_NAME, enDate } from '@/lib/en';
import { ContentError } from '@/lib/server-api';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import { CertForm, normalizeCode } from '@/components/site/CertForm';
import styles from '@/app/(site)/certificates/cert.module.css';

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: `Certificate ${normalizeCode(decodeURIComponent((await params).code))}`, robots: { index: false, follow: false } };
}

const TYPE: Record<string, string> = { attendance: 'Certificate of attendance', completion: 'Certificate of completion', legacy: 'Certificate' };

/**
 * The verification page in English, for an employer or a university abroad. Unlike the other English pages it works
 * for every certificate: one issued without English text shows its Persian name and title, marked as such.
 * Always read fresh: a certificate revoked a minute ago must show as revoked.
 */
export default async function EnglishCertificate({ params }: Params) {
  const code = normalizeCode(decodeURIComponent((await params).code));
  const c = code ? await getCertificate(code).catch((e: unknown) => (e instanceof ContentError && e.status === 429 ? ('limited' as const) : undefined)) : null;

  return (
    <div className={`wrap ${styles.page}`}>
      <Breadcrumb en items={[{ href: '/en/certificates', label: 'Verify a certificate' }, { label: code || 'Invalid code' }]} />
      {c === 'limited' ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>Too many checks</h1>
          <p>Many codes were checked from this connection in the last few minutes. Please try again in a few minutes.</p>
        </section>
      ) : c === undefined ? (
        <section className={`${styles.card} ${styles.warn}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="alert" size={28} />
          </span>
          <h1>Verification is unavailable right now</h1>
          <p>We couldn&apos;t reach our server. Please try again in a few minutes.</p>
        </section>
      ) : !c ? (
        <section className={`${styles.card} ${styles.bad}`} role="status">
          <span className={styles.icon} aria-hidden="true">
            <Icon name="close" size={28} strokeWidth={2.2} />
          </span>
          <h1>No certificate with this code</h1>
          <p>
            The code <span className="mono">{code}</span> is not in our records. Compare it with the certificate again; if it is correct, the certificate was not issued by us.
          </p>
          <CertForm value={code} en />
        </section>
      ) : (
        <section className={`${styles.card} ${c.valid ? styles.ok : styles.bad}`} aria-labelledby="cert-h">
          <span className={styles.icon} aria-hidden="true">
            <Icon name={c.valid ? 'check' : 'close'} size={28} strokeWidth={2.2} />
          </span>
          <h1 id="cert-h">{c.valid ? 'This certificate is valid' : 'This certificate has been revoked'}</h1>
          <p>
            {c.valid
              ? `This certificate was issued by the ${EN_NAME} and matches our records.`
              : `This certificate was revoked by the branch${c.revokedAt ? ` on ${enDate(c.revokedAt)}` : ''} and is no longer valid.`}
          </p>
          <dl className={styles.rows}>
            <div>
              <dt>Issued to</dt>
              <dd>
                {c.recipientNameEn ?? (
                  <span lang="fa" dir="rtl">
                    {c.recipientNameFa} <small>(name in Persian)</small>
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>{TYPE[c.certType] ?? 'Title'}</dt>
              <dd>
                {c.titleEn ?? (
                  <span lang="fa" dir="rtl">
                    {c.titleFa} <small>(title in Persian)</small>
                  </span>
                )}
              </dd>
            </div>
            {c.scorePercent !== null && (
              <div>
                <dt>Exam score</dt>
                <dd>{c.scorePercent}%</dd>
              </div>
            )}
            <div>
              <dt>Issued on</dt>
              <dd>{enDate(c.issuedAt)}</dd>
            </div>
            <div>
              <dt>Certificate code</dt>
              <dd className="mono">{c.code}</dd>
            </div>
          </dl>
          {c.valid && c.pdfUrl && (
            <a href={c.pdfUrl} className={styles.pdf} target="_blank" rel="noopener noreferrer">
              <Icon name="download" size={17} />
              Download the certificate
            </a>
          )}
          <Link href="/en/certificates" className={styles.again}>
            Verify another code
          </Link>
        </section>
      )}
    </div>
  );
}
