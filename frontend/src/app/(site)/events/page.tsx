import type { Metadata } from 'next';
import Link from 'next/link';
import { getFaqs, listEvents } from '@/lib/content';
import type { EventType } from '@/lib/content-types';
import { TYPE_FILTERS, TYPE_LABEL } from '@/lib/events';
import { faDigits } from '@/lib/fa';
import { EventCard } from '@/components/events/EventCard';
import { Faq } from '@/components/site/Faq';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Icon } from '@/components/ui/Icon';
import styles from './events.module.css';
import { renderTime } from '@/lib/render-time';

const WHEN = [
  { value: 'upcoming', label: 'پیش‌رو' },
  { value: 'ongoing', label: 'در جریان' },
  { value: 'past', label: 'برگزارشده' },
] as const;
type When = (typeof WHEN)[number]['value'];

const PAGE_SIZE = 9;
const TYPES = new Set(Object.keys(TYPE_LABEL));

type Search = { type?: string; when?: string; q?: string; page?: string };

function parse(sp: Search) {
  const type = sp.type && TYPES.has(sp.type) ? (sp.type as EventType) : '';
  const when: When = WHEN.some((w) => w.value === sp.when) ? (sp.when as When) : 'upcoming';
  const q = (sp.q ?? '').trim().slice(0, 100);
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? '1', 10) || 1));
  return { type, when, q, page };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { type, when, q, page } = parse(await searchParams);
  const filtered = type || when !== 'upcoming' || q || page > 1;
  return {
    title: type ? `${TYPE_LABEL[type as EventType]}‌ها` : 'رویدادها',
    description: 'کارگاه‌ها، کلاس‌ها، همایش‌ها، مسابقه‌ها و بازدیدهای انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز؛ ثبت‌نام آنلاین و تخفیف برای اعضا.',
    alternates: { canonical: '/events', languages: { fa: '/events', en: '/en/events', 'x-default': '/events' } },
    // filtered and paged views are for people, the plain list is the one to index
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { type, when, q, page } = parse(await searchParams);
  // the questions only on the page itself, not on a filtered or later page (those aren't indexed)
  const plain = !type && when === 'upcoming' && !q && page === 1;
  const [data, faqs] = await Promise.all([
    listEvents({ type: type || undefined, when, q: q || undefined, page, pageSize: PAGE_SIZE }),
    plain ? getFaqs('events') : Promise.resolve([]),
  ]);
  const now = renderTime();

  const href = (over: Partial<{ type: string; when: string; q: string; page: number }>) => {
    const v = { type, when, q, page: 1, ...over };
    const sp = new URLSearchParams();
    if (v.type) sp.set('type', v.type);
    if (v.when !== 'upcoming') sp.set('when', v.when);
    if (v.q) sp.set('q', v.q);
    if (v.page > 1) sp.set('page', String(v.page));
    const s = sp.toString();
    return s ? `/events?${s}` : '/events';
  };

  return (
    <>
      <PageIntro
        title="رویدادها"
        crumbs={[{ label: 'رویدادها' }]}
        lead="از کارگاه یک‌روزه تا مسابقهٔ سه‌روزه؛ همهٔ برنامه‌های این نیم‌سال انجمن در این صفحه آمده است. ثبت‌نام در بیشتر آن‌ها برای اعضا رایگان است."
      />
      <div className="wrap">
        <div className={styles.filters}>
          <nav aria-label="نوع رویداد" className={styles.chips}>
            {TYPE_FILTERS.map((t) => (
              <Link key={t.value || 'all'} href={href({ type: t.value })} className={styles.chip} aria-current={type === t.value ? 'true' : undefined} scroll={false}>
                {t.label}
              </Link>
            ))}
          </nav>
          <div className={styles.side}>
            <nav aria-label="زمان" className={styles.chips}>
              {WHEN.map((w) => (
                <Link key={w.value} href={href({ when: w.value })} className={styles.chip} aria-current={when === w.value ? 'true' : undefined} scroll={false}>
                  {w.label}
                </Link>
              ))}
            </nav>
            <form action="/events" className={styles.search} role="search">
              {type && <input type="hidden" name="type" value={type} />}
              {when !== 'upcoming' && <input type="hidden" name="when" value={when} />}
              <label htmlFor="ev-q" className="sr-only">
                جستجو در رویدادها
              </label>
              <input id="ev-q" name="q" type="search" defaultValue={q} placeholder="جستجو…" maxLength={100} />
              <button type="submit" aria-label="جستجو">
                <Icon name="search" size={17} />
              </button>
            </form>
          </div>
        </div>

        {q && (
          <p className={styles.found} aria-live="polite">
            {data.total ? `${faDigits(data.total)} رویداد برای «${q}»` : `رویدادی برای «${q}» یافت نشد`}
            {'، '}
            <Link href={href({ q: '' })}>پاک کردن جستجو</Link>
          </p>
        )}

        {data.items.length ? (
          <>
            {/* the cards' titles are h3: a heading for the list keeps the outline h1 → h2 → h3 */}
            <h2 className="sr-only">فهرست رویدادها</h2>
            <div className={styles.grid}>
              {data.items.map((e) => (
                <EventCard key={e.id} e={e} now={now} />
              ))}
            </div>
          </>
        ) : (
          !q && (
            <div className={styles.empty}>
              <Icon name="calendar" size={28} />
              <h2>
                {when === 'ongoing' ? 'در حال حاضر رویدادی در جریان نیست' : when === 'past' ? 'هنوز رویدادی ثبت نشده است' : 'در حال حاضر رویداد پیش‌رویی برنامه‌ریزی نشده است'}
              </h2>
              <p>{when === 'upcoming' ? 'رویدادهای جدید معمولاً در آغاز هر نیم‌سال اعلام می‌شود. رویدادهای برگزارشده را ببینید.' : 'بازهٔ زمانی یا نوع دیگری را امتحان کنید.'}</p>
              {when === 'upcoming' && (
                <Link href={href({ when: 'past' })} className={styles.emptyLink}>
                  رویدادهای برگزارشده
                </Link>
              )}
            </div>
          )
        )}

        <Pagination page={data.page} pages={data.pages} href={(p) => href({ page: p })} />
      </div>
      <Faq items={faqs} />
    </>
  );
}
