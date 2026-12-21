import type { Metadata } from 'next';
import Link from 'next/link';
import { getFaqs, listCourses } from '@/lib/content';
import { faDigits, isFree } from '@/lib/fa';
import { CourseCard } from '@/components/courses/CourseCard';
import { Faq } from '@/components/site/Faq';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Icon, type IconName } from '@/components/ui/Icon';
import events from '../events/events.module.css';
import styles from './courses.module.css';

const LEVELS = [
  { value: '', label: 'همهٔ سطح‌ها' },
  { value: 'beginner', label: 'مقدماتی' },
  { value: 'intermediate', label: 'متوسط' },
  { value: 'advanced', label: 'پیشرفته' },
] as const;
const PAGE_SIZE = 9;

const PERKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'play', title: 'تماشا در هر زمان', text: 'دسترسی دائمی به ویدیوها در موبایل و لپ‌تاپ' },
  { icon: 'award', title: 'گواهی با کد استعلام', text: 'پس از مشاهدهٔ همهٔ ویدیوها و قبولی در آزمون پایانی' },
  { icon: 'users', title: 'تخفیف اعضا', text: 'اعضای تأییدشدهٔ انجمن با تخفیف ویژهٔ اعضا ثبت‌نام می‌کنند' },
];

type Search = { level?: string; free?: string; q?: string; page?: string };

function parse(sp: Search) {
  const level = LEVELS.some((l) => l.value === sp.level) ? (sp.level as string) : '';
  const free = sp.free === '1';
  const q = (sp.q ?? '').trim().slice(0, 100);
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? '1', 10) || 1));
  return { level, free, q, page };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { level, free, q, page } = parse(await searchParams);
  return {
    title: 'دوره‌ها',
    description: 'دوره‌های ویدیویی و کلاس‌های حضوری مهندسی برق و کامپیوتر از مدرسان دانشگاه و صنعت؛ با آزمون پایانی و گواهی دارای کد استعلام.',
    alternates: { canonical: '/courses' },
    robots: level || free || q || page > 1 ? { index: false, follow: true } : undefined,
  };
}

export default async function CoursesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { level, free, q, page } = parse(await searchParams);
  // the questions only on the page itself, not on a filtered or later page (those aren't indexed)
  const plain = !level && !free && !q && page === 1;
  const [data, faqs, all] = await Promise.all([
    listCourses({ level: level || undefined, free: free || undefined, q: q || undefined, page, pageSize: PAGE_SIZE }),
    plain ? getFaqs('courses') : Promise.resolve([]),
    listCourses({ pageSize: 50 }),
  ]);
  // the promises of a video course (watch any time, a certificate, the member price) wait for the first one to be out
  const videoOut = all.items.some((c) => !c.comingSoon && c.delivery === 'video');
  // only chips that find something: a level no course has, or «رایگان» while no free course is out yet (a course still
  // to come has no price), would always come up empty; the one in use always stays, so it can be undone
  const levels = LEVELS.filter((l) => !l.value || l.value === level || all.items.some((c) => c.level === l.value));
  const showLevels = levels.length > 2 || !!level;
  const showFree = free || all.items.some((c) => !c.comingSoon && isFree(c.price));

  const href = (over: Partial<{ level: string; free: boolean; q: string; page: number }>) => {
    const v = { level, free, q, page: 1, ...over };
    const sp = new URLSearchParams();
    if (v.level) sp.set('level', v.level);
    if (v.free) sp.set('free', '1');
    if (v.q) sp.set('q', v.q);
    if (v.page > 1) sp.set('page', String(v.page));
    const s = sp.toString();
    return s ? `/courses?${s}` : '/courses';
  };

  return (
    <>
      <PageIntro
        title="دوره‌ها"
        crumbs={[{ label: 'دوره‌ها' }]}
        lead={
          videoOut
            ? 'هر زمان که بخواهید تماشا کنید، آزمون دهید و گواهی بگیرید؛ دوره‌هایی که مدرسان دانشگاه و صنعت برای دانشجویان مهندسی برق و کامپیوتر ضبط کرده‌اند، به‌علاوهٔ کلاس‌های حضوری انجمن.'
            : 'دوره‌های ویدیویی و کلاس‌های حضوری مهندسی برق و کامپیوتر، از مدرسان دانشگاه و صنعت. دوره‌های ویدیویی به‌زودی منتشر می‌شود؛ با زدن «خبرم کن»، در روز انتشار پیامک دریافت می‌کنید.'
        }
      />
      <div className="wrap">
        {videoOut && (
          <ul className={styles.perks}>
            {PERKS.map((p) => (
              <li key={p.title}>
                <Icon name={p.icon} size={22} />
                <div>
                  <strong>{p.title}</strong>
                  <span>{p.text}</span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={events.filters}>
          {(showLevels || showFree) && (
            <nav aria-label="فیلتر دوره‌ها" className={events.chips}>
              {showLevels &&
                levels.map((l) => (
                  <Link key={l.value || 'all'} href={href({ level: l.value })} className={events.chip} aria-current={level === l.value ? 'true' : undefined} scroll={false}>
                    {l.label}
                  </Link>
                ))}
              {showFree && (
                <Link href={href({ free: !free })} className={events.chip} aria-current={free ? 'true' : undefined} scroll={false}>
                  رایگان
                </Link>
              )}
            </nav>
          )}
          <form action="/courses" className={events.search} role="search">
            {level && <input type="hidden" name="level" value={level} />}
            {free && <input type="hidden" name="free" value="1" />}
            <label htmlFor="co-q" className="sr-only">
              جستجو در دوره‌ها
            </label>
            <input id="co-q" name="q" type="search" defaultValue={q} placeholder="جستجو…" maxLength={100} />
            <button type="submit" aria-label="جستجو">
              <Icon name="search" size={17} />
            </button>
          </form>
        </div>

        {q && (
          <p className={events.found} aria-live="polite">
            {data.total ? `${faDigits(data.total)} دوره برای «${q}»` : `دوره‌ای برای «${q}» یافت نشد`}، <Link href={href({ q: '' })}>پاک کردن جستجو</Link>
          </p>
        )}

        {data.items.length ? (
          <>
            {/* the cards' titles are h3: a heading for the list keeps the outline h1 → h2 → h3 */}
            <h2 className="sr-only">فهرست دوره‌ها</h2>
            <div className={events.grid}>
              {data.items.map((c) => (
                <CourseCard key={c.id} c={c} />
              ))}
            </div>
          </>
        ) : (
          !q && (
            <div className={events.empty}>
              <Icon name="book" size={28} />
              <h2>{level || free ? 'دوره‌ای با این فیلتر وجود ندارد' : 'دوره‌ها به‌زودی منتشر می‌شود'}</h2>
              <p>{level || free ? 'سطح دیگری را امتحان کنید.' : 'مدرسان در حال ضبط نخستین دوره‌ها هستند.'}</p>
              {(level || free) && (
                <Link href="/courses" className={events.emptyLink}>
                  همهٔ دوره‌ها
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
