import type { FaqItem } from '@/lib/content-types';
import { JsonLd } from './JsonLd';
import styles from './Faq.module.css';

/** An answer's paragraphs: a blank line starts a new one. */
const paras = (t: string) =>
  t
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/**
 * «سؤال‌های پرتکرار» at the bottom of a page (edited in «صفحه‌های سایت»): native disclosure widgets, so every answer is
 * in the page's HTML (search engines and AI assistants read them, the browser's find-in-page opens them), plus the same
 * questions as schema.org FAQPage. Nothing when the page has no questions.
 */
/** `wrap={false}` inside a page column that already has the site's width. */
export function Faq({ items: all, title, wrap = true, en }: { items: FaqItem[]; title?: string; wrap?: boolean; en?: boolean }) {
  // English: only the questions that have both an English question and answer
  const items = en ? all.filter((f) => f.questionEn?.trim() && f.answerEn?.trim()).map((f) => ({ ...f, questionFa: f.questionEn!, answerFa: f.answerEn! })) : all;
  title ??= en ? 'Frequently asked questions' : 'سؤال‌های پرتکرار';
  if (!items.length) return null;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.questionFa, acceptedAnswer: { '@type': 'Answer', text: paras(f.answerFa).join('\n\n') } })),
  };
  return (
    <section className={wrap ? `wrap ${styles.faq}` : styles.faq} aria-labelledby="faq-t">
      <JsonLd data={ld} />
      <h2 id="faq-t">{title}</h2>
      <div className={styles.list}>
        {items.map((f) => (
          <details key={f.id} className={styles.item}>
            <summary>{f.questionFa}</summary>
            <div className={styles.answer}>
              {paras(f.answerFa).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
