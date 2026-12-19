import Link from 'next/link';
import { PageIntro } from '@/components/site/PageIntro';
import styles from './LegalDoc.module.css';

export type LegalSection = { id: string; title: string; body: React.ReactNode };
export type LegalKind = 'privacy' | 'terms' | 'cookies' | 'refunds';

/** The four documents, in the order they're listed everywhere (footer, the list beside each document). */
export const LEGAL_DOCS: { kind: LegalKind; fa: string; en: string }[] = [
  { kind: 'privacy', fa: 'حریم خصوصی', en: 'Privacy policy' },
  { kind: 'terms', fa: 'قوانین و شرایط استفاده', en: 'Terms and conditions' },
  { kind: 'refunds', fa: 'بازگشت وجه', en: 'Refund policy' },
  { kind: 'cookies', fa: 'کوکی‌ها', en: 'Cookie policy' },
];

/**
 * One legal document: its title and date, its numbered sections with anchors (#id), and beside them a contents list
 * and links to the other documents. The Persian text is the binding one; the English pages say so at the top.
 */
export function LegalDoc({ kind, updated, sections, en, lead }: { kind: LegalKind; updated: string; sections: LegalSection[]; en?: boolean; lead?: React.ReactNode }) {
  const doc = LEGAL_DOCS.find((d) => d.kind === kind)!;
  const title = en ? doc.en : doc.fa;
  return (
    <>
      <PageIntro en={en} title={title} crumbs={[{ label: title }]} lead={en ? `Last updated: ${updated}` : `آخرین به‌روزرسانی: ${updated}`} />
      <div className={`wrap ${styles.layout}`}>
        <article className={styles.body}>
          {en && (
            <p className={styles.notice}>
              This is a translation for readers of English. The{' '}
              <Link href={`/${kind}`} hrefLang="fa" lang="fa" dir="rtl">
                Persian text
              </Link>{' '}
              is the binding version; if the two differ, the Persian one applies.
            </p>
          )}
          {lead}
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`}>
              <h2 id={`${s.id}-t`}>
                {en ? i + 1 : (i + 1).toLocaleString('fa-IR')}. {s.title}
              </h2>
              <div className="prose">{s.body}</div>
            </section>
          ))}
        </article>
        <nav className={styles.toc} aria-label={en ? 'On this page' : 'فهرست این صفحه'}>
          <h2>{en ? 'Contents' : 'فهرست'}</h2>
          <ol>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ol>
          <div className={styles.docs}>
            <h2>{en ? 'Policies' : 'قوانین و سیاست‌ها'}</h2>
            <ul>
              {LEGAL_DOCS.map((d) => (
                <li key={d.kind}>
                  <Link href={en ? `/en/${d.kind}` : `/${d.kind}`} aria-current={d.kind === kind ? 'page' : undefined}>
                    {en ? d.en : d.fa}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </>
  );
}

/** A table that scrolls sideways on a narrow screen instead of squeezing its columns. */
export function LegalTable({ head, rows, caption }: { head: string[]; rows: React.ReactNode[][]; caption: string }) {
  return (
    <div className={styles.tableWrap} role="region" aria-label={caption} tabIndex={0}>
      <table className={styles.table}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j}>{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
