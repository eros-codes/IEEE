import type { Metadata } from 'next';
import Link from 'next/link';
import { search } from '@/lib/content';
import type { SearchResult } from '@/lib/content-types';
import { courseHref } from '@/lib/courses';
import { LEVEL_LABEL, TYPE_LABEL, eventHref } from '@/lib/events';
import { dateLong, faDigits, formatJalali, monthYear } from '@/lib/fa';
import { postHref } from '@/lib/posts';
import { itemHref } from '@/lib/publications';
import { Icon, type IconName } from '@/components/ui/Icon';
import styles from './search.module.css';

export const metadata: Metadata = { title: 'جستجو', robots: { index: false, follow: true } };

type Kind = 'events' | 'courses' | 'posts' | 'issues' | 'episodes' | 'albums';
const KINDS: { key: Kind; label: string; icon: IconName }[] = [
  { key: 'events', label: 'رویداد', icon: 'ticket' },
  { key: 'courses', label: 'دوره', icon: 'book' },
  { key: 'posts', label: 'خبر و وبلاگ', icon: 'newspaper' },
  { key: 'issues', label: 'نشریه', icon: 'file' },
  { key: 'episodes', label: 'پادکست', icon: 'mic' },
  { key: 'albums', label: 'گالری', icon: 'image' },
];

interface Hit {
  kind: Kind;
  href: string;
  title: string;
  label: string;
  meta: string;
}

function hits(r: SearchResult): Hit[] {
  return [
    ...r.events.map((e) => ({
      kind: 'events' as const,
      href: eventHref(e.slug),
      title: e.titleFa,
      label: TYPE_LABEL[e.eventType as keyof typeof TYPE_LABEL] ?? 'رویداد',
      meta: dateLong(e.startsAt),
    })),
    ...r.courses.map((c) => ({
      kind: 'courses' as const,
      href: courseHref(c.slug),
      title: c.titleFa,
      label: 'دوره',
      meta: c.level ? (LEVEL_LABEL[c.level as keyof typeof LEVEL_LABEL] ?? '') : '',
    })),
    ...r.posts.map((p) => ({
      kind: 'posts' as const,
      href: postHref(p.slug),
      title: p.titleFa,
      label: p.postType === 'blog' ? 'وبلاگ' : 'خبر',
      meta: p.publishedAt ? formatJalali(p.publishedAt) : '',
    })),
    ...r.issues.map((i) => ({
      kind: 'issues' as const,
      href: itemHref(i.publication.slug, i.slug),
      title: i.titleFa,
      label: 'نشریه',
      meta: `${i.publication.nameFa}، شمارهٔ ${faDigits(i.issueNumber)}`,
    })),
    ...r.episodes.map((e) => ({
      kind: 'episodes' as const,
      href: itemHref(e.publication.slug, e.slug),
      title: e.titleFa,
      label: 'پادکست',
      meta: `${e.publication.nameFa}، قسمت ${faDigits(e.episodeNumber)}`,
    })),
    ...r.albums.map((a) => ({ kind: 'albums' as const, href: `/gallery/${encodeURIComponent(a.slug)}`, title: a.titleFa, label: 'آلبوم', meta: monthYear(a.takenAt) })),
  ];
}

/** The title with every occurrence of the query marked. */
function Marked({ text, q }: { text: string; q: string }) {
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

type Search = { q?: string; type?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 100).replace(/ي/g, 'ی').replace(/ك/g, 'ک');
  const type = KINDS.some((k) => k.key === sp.type) ? (sp.type as Kind) : null;
  let all: Hit[] = [];
  let failed = false;
  if (q.length >= 2) {
    try {
      all = hits(await search(q));
    } catch {
      failed = true;
    }
  }
  const shown = type ? all.filter((h) => h.kind === type) : all;
  const counts = Object.fromEntries(KINDS.map((k) => [k.key, all.filter((h) => h.kind === k.key).length])) as Record<Kind, number>;
  const href = (t: Kind | null) => `/search?q=${encodeURIComponent(q)}${t ? `&type=${t}` : ''}`;

  return (
    <div className={`wrap ${styles.page}`}>
      <h1 className={styles.h1}>جستجو</h1>
      <form action="/search" role="search" className={styles.form}>
        <Icon name="search" size={20} />
        <label htmlFor="sq" className="sr-only">
          عبارت جستجو
        </label>
        <input id="sq" name="q" type="search" defaultValue={q} placeholder="رویداد، دوره، خبر، نشریه…" minLength={2} maxLength={100} autoFocus={!q} />
        <button type="submit">جستجو</button>
      </form>

      {q.length < 2 ? (
        <p className={styles.hint}>
          {q ? 'دست‌کم ۲ حرف وارد کنید.' : 'به دنبال چه هستید؟ این جستجو رویدادها، دوره‌ها، اخبار، شماره‌های نشریه، قسمت‌های پادکست و آلبوم‌ها را در بر می‌گیرد.'}
        </p>
      ) : failed ? (
        <p className={styles.hint}>جستجو انجام نشد؛ لطفاً کمی بعد دوباره تلاش کنید.</p>
      ) : (
        <>
          <div className={styles.bar}>
            <nav className={styles.tabs} aria-label="نوع نتیجه">
              <Link href={href(null)} aria-current={!type ? 'true' : undefined}>
                همه ({faDigits(all.length)})
              </Link>
              {KINDS.filter((k) => counts[k.key]).map((k) => (
                <Link key={k.key} href={href(k.key)} aria-current={type === k.key ? 'true' : undefined}>
                  {k.label} ({faDigits(counts[k.key])})
                </Link>
              ))}
            </nav>
            <span className={styles.count} aria-live="polite">
              {faDigits(shown.length)} نتیجه
            </span>
          </div>
          {shown.length === 0 ? (
            <div className={styles.empty}>
              <h2>نتیجه‌ای برای «{q}» یافت نشد</h2>
              <p>واژه‌ای کوتاه‌تر یا هم‌معنی را امتحان کنید؛ برای نمونه نام رویداد یا موضوع دوره.</p>
            </div>
          ) : (
            <ul className={styles.list}>
              {shown.map((h) => (
                <li key={h.href}>
                  <Link href={h.href} className={styles.hit}>
                    <span className={styles.icon} aria-hidden="true">
                      <Icon name={KINDS.find((k) => k.key === h.kind)!.icon} size={18} />
                    </span>
                    <span className={styles.text}>
                      <span className={styles.kind}>{h.label}</span>
                      <strong dir="auto">
                        <Marked text={h.title} q={q} />
                      </strong>
                      {h.meta && <span className={styles.meta}>{h.meta}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {all.length >= 5 && <p className={styles.note}>از هر نوع حداکثر ۵ نتیجهٔ جدیدتر نمایش داده می‌شود؛ برای یافتن سایر موارد، عبارت دقیق‌تری وارد کنید.</p>}
        </>
      )}
    </div>
  );
}
