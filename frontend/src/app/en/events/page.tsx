import type { Metadata } from 'next';
import Link from 'next/link';
import { listEvents } from '@/lib/content';
import { en } from '@/lib/en';
import { renderTime } from '@/lib/render-time';
import { EventCard } from '@/components/events/EventCard';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/events/events.module.css';

const WHEN = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
] as const;
type When = (typeof WHEN)[number]['value'];
const PAGE_SIZE = 9;
type Search = { when?: string; page?: string };

function parse(sp: Search) {
  const when: When = sp.when === 'past' ? 'past' : 'upcoming';
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? '1', 10) || 1));
  return { when, page };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { when, page } = parse(await searchParams);
  return {
    title: 'Events',
    description: 'Workshops, conferences, talk series and competitions run by the IEEE Student Branch at the University of Tabriz.',
    alternates: { canonical: '/en/events', languages: { fa: '/events', en: '/en/events', 'x-default': '/events' } },
    robots: when !== 'upcoming' || page > 1 ? { index: false, follow: true } : undefined,
  };
}

/** The events that have English text (all of them are on the Persian page). */
export default async function EnglishEvents({ searchParams }: { searchParams: Promise<Search> }) {
  const { when, page } = parse(await searchParams);
  const data = await listEvents({ when, lang: 'en', page, pageSize: PAGE_SIZE });
  const items = data.items.filter((e) => en(e.titleEn));
  const now = renderTime();
  const href = (w: When, p = 1) => {
    const sp = new URLSearchParams();
    if (w !== 'upcoming') sp.set('when', w);
    if (p > 1) sp.set('page', String(p));
    const s = sp.toString();
    return s ? `/en/events?${s}` : '/en/events';
  };

  return (
    <>
      <PageIntro en title="Events" crumbs={[{ label: 'Events' }]} lead="Workshops, conferences, talk series and competitions. Most are open to every student, and many are free." />
      <div className="wrap">
        <div className={styles.filters}>
          <nav aria-label="When" className={styles.chips}>
            {WHEN.map((w) => (
              <Link key={w.value} href={href(w.value)} className={styles.chip} aria-current={when === w.value ? 'true' : undefined} scroll={false}>
                {w.label}
              </Link>
            ))}
          </nav>
        </div>
        {items.length ? (
          <>
            <h2 className="sr-only">Event list</h2>
            <div className={styles.grid}>
              {items.map((e) => (
                <EventCard key={e.id} e={e} now={now} en />
              ))}
            </div>
          </>
        ) : (
          <div className={styles.empty}>
            <Icon name="calendar" size={28} />
            <h2>{when === 'upcoming' ? 'Nothing coming up right now' : 'No past events in English yet'}</h2>
            <p>
              {when === 'upcoming' ? 'New events are usually announced at the start of each term. ' : ''}
              <Link href={when === 'upcoming' ? href('past') : '/events?when=past'}>{when === 'upcoming' ? 'See past events' : 'See them on the Persian page'}</Link>.
            </p>
          </div>
        )}
        <Pagination en page={data.page} pages={data.pages} href={(p) => href(when, p)} />
      </div>
    </>
  );
}
