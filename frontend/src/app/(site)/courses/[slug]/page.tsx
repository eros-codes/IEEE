import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/content';
import type { CourseDetail } from '@/lib/content-types';
import { courseHref, videoTime } from '@/lib/courses';
import { LEVEL_LABEL } from '@/lib/events';
import { faDigits, formatJalali } from '@/lib/fa';
import { og, SITE_URL } from '@/lib/site';
import { speakerHref } from '@/lib/speakers';
import { CourseBuyBox } from '@/components/courses/CourseBuyBox';
import { Curriculum } from '@/components/courses/Curriculum';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import styles from './course.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const c = await getCourse(decodeURIComponent((await params).slug));
  if (!c) return { title: 'دوره یافت نشد' };
  return {
    title: c.titleFa,
    description: c.summaryFa ?? `دورهٔ ${c.delivery === 'in_person' ? 'حضوری' : 'ویدیویی'} انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز`,
    alternates: { canonical: courseHref(c.slug) },
    openGraph: og({ type: 'website', url: courseHref(c.slug), title: c.titleFa, description: c.summaryFa ?? undefined, cover: c.coverUrl }),
  };
}

export default async function CoursePage({ params }: Params) {
  const c = await getCourse(decodeURIComponent((await params).slug));
  if (!c) notFound();
  const outcomes = (c.outcomesFa ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  // a course to come lists its planned lessons, whose videos (a free preview's too) aren't there yet
  const preview = c.comingSoon ? null : (c.sections.flatMap((s) => s.lessons).find((l) => l.isFreePreview) ?? null);
  const live = c.delivery === 'in_person';
  // `lessons` counts lessons with a ready video; a course to come counts what's planned
  const lessons = c.comingSoon ? c.sections.reduce((n, s) => n + s.lessons.length, 0) : c.lessons;

  return (
    <article>
      <JsonLd c={c} />
      <header className={styles.head}>
        <div className="wrap">
          <Breadcrumb items={[{ href: '/courses', label: 'دوره‌ها' }, { label: c.titleFa }]} />
          <h1>{c.titleFa}</h1>
          {c.summaryFa && <p className={styles.lead}>{c.summaryFa}</p>}
          <div className={styles.meta}>
            {c.students > 0 && (
              <span>
                <Icon name="users" size={16} />
                {faDigits(c.students)} دانشجو
              </span>
            )}
            {c.comingSoon && <span className={`${styles.level} ${styles.soon}`}>به‌زودی</span>}
            {live && <span className={styles.level}>حضوری</span>}
            {c.comingSoon && c.startsOn && (
              <span>
                <Icon name="calendar" size={16} />
                {`انتشار ${formatJalali(c.startsOn)}`}
              </span>
            )}
            {lessons > 0 && (
              <span>
                <Icon name="book" size={16} />
                {faDigits(lessons)} {c.comingSoon ? 'سرفصل' : 'درس'}
                {c.seconds > 0 && `، ${videoTime(c.seconds)} ویدیو`}
              </span>
            )}
            {c.level && <span className={styles.level}>{LEVEL_LABEL[c.level]}</span>}
            {c.contentLang === 'en' && <span className={styles.level}>به زبان انگلیسی</span>}
          </div>
        </div>
      </header>

      <div className={`wrap ${styles.grid}`}>
        <div className={styles.main}>
          {outcomes.length > 0 && (
            <section className={styles.panel} aria-labelledby="learn">
              <h2 id="learn">آنچه در این دوره می‌آموزید</h2>
              <ul className={styles.outcomes}>
                {outcomes.map((o) => (
                  <li key={o}>
                    <Icon name="check" size={16} />
                    {o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.panel} aria-labelledby="curriculum">
            <div className={styles.panelHead}>
              <h2 id="curriculum">سرفصل‌ها</h2>
              {c.sections.length > 0 && (
                <span className={styles.muted}>
                  {faDigits(c.sections.length)} بخش، {faDigits(lessons)} {c.comingSoon ? 'سرفصل' : 'درس'}
                </span>
              )}
            </div>
            {c.sections.some((s) => s.lessons.length) ? (
              <Curriculum slug={c.slug} sections={c.sections} planned={c.comingSoon} />
            ) : (
              <p className={styles.muted}>{c.comingSoon ? 'سرفصل‌ها به‌زودی اعلام می‌شود.' : 'ویدیوهای این دوره در حال آماده‌سازی است.'}</p>
            )}
          </section>

          {c.hasCertificate && (
            <section className={styles.cert} aria-labelledby="cert">
              <Icon name="award" size={28} />
              <div>
                <h2 id="cert">گواهی دوره</h2>
                <p>
                  {live
                    ? 'در پایان کلاس، گواهی شرکت در دوره صادر می‌شود.'
                    : c.exam
                      ? `پس از مشاهدهٔ همهٔ ویدیوها، آزمون پایانی (${faDigits(c.exam.questions)} سؤال${c.exam.timeLimitMinutes ? `، ${faDigits(c.exam.timeLimitMinutes)} دقیقه` : ''}) فعال می‌شود. با کسب نمرهٔ ${faDigits(c.exam.passingScore)}٪ یا بیشتر، گواهی PDF دارای کد استعلام صادر می‌شود؛ ${faDigits(c.exam.maxAttempts)} بار فرصت شرکت در آزمون دارید.`
                      : 'پس از مشاهدهٔ همهٔ ویدیوها، گواهی PDF دارای کد استعلام برای شما صادر می‌شود.'}
                </p>
              </div>
            </section>
          )}

          {c.descriptionFa && (
            <section className={styles.panel} aria-labelledby="about">
              <h2 id="about">دربارهٔ دوره</h2>
              <div className="prose" dangerouslySetInnerHTML={{ __html: c.descriptionFa }} />
              {c.prerequisitesFa && (
                <p className={styles.prereq}>
                  <strong>پیش‌نیاز:</strong> {c.prerequisitesFa}
                </p>
              )}
            </section>
          )}

          {c.instructors.length > 0 && (
            <section className={styles.panel} aria-labelledby="teachers">
              <h2 id="teachers">{c.instructors.length > 1 ? 'مدرسان' : 'مدرس'}</h2>
              <ul className={styles.teachers}>
                {c.instructors.map((t) => (
                  <li key={t.id}>
                    {t.photoUrl ? (
                      <img src={t.photoUrl} alt="" loading="lazy" />
                    ) : (
                      <span className={styles.avatar} aria-hidden="true">
                        {t.fullNameFa.replace(/^(دکتر|مهندس|استاد)\s+/, '').slice(0, 1)}
                      </span>
                    )}
                    <div>
                      <strong>
                        <Link href={speakerHref(t.id)}>{t.fullNameFa}</Link>
                      </strong>
                      {t.headlineFa && <span>{t.headlineFa}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className={styles.aside} aria-label={c.comingSoon ? 'ثبت‌نام دوره' : 'خرید دوره'}>
          <CourseBuyBox
            course={{
              id: c.id,
              slug: c.slug,
              titleFa: c.titleFa,
              price: c.price,
              listPrice: c.listPrice,
              memberPrice: c.memberPrice,
              lessons,
              seconds: c.seconds,
              sections: c.sections.length,
              hasCertificate: c.hasCertificate,
              exam: c.exam,
              coverUrl: c.coverUrl,
              comingSoon: c.comingSoon,
              delivery: c.delivery,
              presale: c.presale,
              startsOn: c.startsOn,
            }}
            preview={preview}
          />
        </aside>
      </div>
    </article>
  );
}

function JsonLd({ c }: { c: CourseDetail }) {
  const url = `${SITE_URL}${courseHref(c.slug)}`;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: c.titleFa,
    description: c.summaryFa ?? undefined,
    url,
    inLanguage: c.contentLang,
    image: c.coverUrl ? new URL(c.coverUrl, SITE_URL).toString() : undefined,
    provider: { '@type': 'Organization', name: 'انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز', sameAs: SITE_URL },
    instructor: c.instructors.map((i) => ({ '@type': 'Person', name: i.fullNameFa, url: `${SITE_URL}${speakerHref(i.id)}` })),
    // a course to come with no price yet has no offer to describe
    offers:
      c.comingSoon && BigInt(c.price) === 0n ? undefined : { '@type': 'Offer', price: c.price, priceCurrency: 'IRR', category: BigInt(c.price) === 0n ? 'Free' : 'Paid', url },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: c.delivery === 'in_person' ? 'onsite' : 'online',
      courseWorkload: c.seconds ? `PT${Math.max(1, Math.round(c.seconds / 60))}M` : undefined,
    },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
