'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, errorText } from '@/lib/api';
import type { LearnData } from '@/lib/content-types';
import { attachmentHref, clock, courseHref } from '@/lib/courses';
import { faDigits } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import { ProgressRing } from './ProgressRing';
import { VideoPlayer, type ProgressResult } from './VideoPlayer';
import styles from './Learn.module.css';
import { useAdopt, useApi } from '@/lib/query';

type Lesson = LearnData['sections'][number]['lessons'][number];

/** The course player: outline with progress on one side, the lesson (video, notes, files) on the other. */
export function Learn({ slug }: { slug: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  // a finished lesson is marked in the cached copy (set), without reloading the whole course
  const { data, error: e, reload: load, set: setData } = useApi<LearnData>(`/me/courses/${encodeURIComponent(slug)}`);
  const error = e ? { text: errorText(e), code: e instanceof ApiError ? e.code : undefined } : null;

  // without ?lesson= the page opens on the first unwatched lesson, and stays on it once it's watched
  const [startId, setStartId] = useState<string | null>(null);
  useAdopt(data, (d) => {
    const all = d.sections.flatMap((s) => s.lessons);
    setStartId((id) => id ?? (all.find((l) => !l.progress?.completedAt) ?? all[0])?.id ?? null);
  });

  const lessons = useMemo(() => data?.sections.flatMap((s) => s.lessons) ?? [], [data]);
  const done = lessons.filter((l) => l.progress?.completedAt).length;
  const current: Lesson | undefined = lessons.find((l) => l.id === sp.get('lesson')) ?? lessons.find((l) => l.id === startId) ?? lessons[0];
  const idx = current ? lessons.indexOf(current) : -1;
  const go = (l: Lesson | undefined) => l && router.replace(`?lesson=${l.id}`, { scroll: false });

  const onProgress = (r: ProgressResult) => {
    if (!current || !r.justCompleted) return;
    setData(
      (d) =>
        d && {
          ...d,
          sections: d.sections.map((s) => ({
            ...s,
            lessons: s.lessons.map((l) =>
              l.id === current.id
                ? {
                    ...l,
                    progress: {
                      lessonId: l.id,
                      lastPositionSeconds: l.progress?.lastPositionSeconds ?? 0,
                      watchedSeconds: r.watchedSeconds,
                      completedAt: new Date().toISOString(),
                    },
                  }
                : l,
            ),
          })),
        },
    );
    if (done + 1 >= lessons.length) {
      toast.ok(data?.exam ? 'همهٔ درس‌ها را دیده‌اید؛ آزمون پایانی فعال شد' : 'تبریک! دوره را به پایان رساندید');
      void load();
    } else toast.ok('این درس دیده شد');
  };

  if (error)
    return (
      <div className={`wrap ${styles.blocked}`}>
        <Icon name="lock" size={30} />
        <h1>{error.code === 'not_enrolled' ? 'هنوز در این دوره ثبت‌نام نکرده‌اید' : 'دوره باز نشد'}</h1>
        <FormError>{error.code === 'not_enrolled' ? null : error.text}</FormError>
        <ButtonLink href={courseHref(slug)}>صفحهٔ دوره</ButtonLink>
      </div>
    );
  if (!data) return <Loading />;
  const percent = lessons.length ? Math.floor((done * 100) / lessons.length) : 0;

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <div className="wrap">
          <div className={styles.barTitle}>
            <Link href="/account/courses">دوره‌های من</Link>
            <span aria-hidden="true"> / </span>
            <h1>{data.course.titleFa}</h1>
          </div>
          <div className={styles.overall} aria-label={`پیشرفت کل دوره ${faDigits(percent)}٪`}>
            <span>پیشرفت کل دوره</span>
            <span className={styles.track}>
              <i style={{ width: `${percent}%` }} />
            </span>
            <b>{faDigits(percent)}٪</b>
          </div>
        </div>
      </div>

      <div className={`wrap ${styles.grid}`}>
        <div className={styles.main}>
          {current ? (
            <>
              <VideoPlayer key={current.id} lessonId={current.id} title={current.titleFa} track onProgress={onProgress} />
              <div className={styles.lessonHead}>
                <h2>{current.titleFa}</h2>
                <div className={styles.nav}>
                  <Button variant="secondary" onClick={() => go(lessons[idx - 1])} disabled={idx <= 0}>
                    درس قبلی
                  </Button>
                  <Button onClick={() => go(lessons[idx + 1])} disabled={idx >= lessons.length - 1}>
                    درس بعدی
                  </Button>
                </div>
              </div>
              {current.descriptionFa && <p className={styles.desc}>{current.descriptionFa}</p>}
              {current.lessonAttachments.length > 0 && (
                <section className={styles.files} aria-labelledby="files">
                  <h3 id="files">فایل‌های این درس</h3>
                  <ul>
                    {current.lessonAttachments.map((a) => (
                      <li key={a.id}>
                        {/* only for this signed-in account: the API checks the enrollment on every download */}
                        <a href={attachmentHref(a.id)} download>
                          <Icon name="file" size={17} />
                          <span>{a.title}</span>
                          <Icon name="download" size={16} />
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <p className={styles.desc}>ویدیوهای این دوره هنوز آماده نشده است.</p>
          )}
        </div>

        <aside className={styles.side} aria-label="سرفصل‌ها">
          <div className={styles.sideHead}>
            <ProgressRing value={percent} size={52} />
            <div>
              <strong>پیشرفت شما</strong>
              <span>
                {faDigits(done)} از {faDigits(lessons.length)} درس دیده شده
              </span>
            </div>
          </div>
          <nav className={styles.outline}>
            {data.sections.map((s, si) => (
              <div key={s.id}>
                <span className={styles.secTitle}>
                  بخش {faDigits(si + 1)}: {s.titleFa}
                </span>
                <ul>
                  {s.lessons.map((l) => {
                    const isCur = l.id === current?.id;
                    const isDone = !!l.progress?.completedAt;
                    return (
                      <li key={l.id}>
                        <Link href={`?lesson=${l.id}`} scroll={false} replace className={`${styles.lesson} ${isCur ? styles.cur : ''}`} aria-current={isCur ? 'true' : undefined}>
                          <Icon name={isDone ? 'check' : 'play'} size={15} className={isDone ? styles.icDone : styles.icPlay} />
                          <span className={styles.lessonTitle}>{l.titleFa}</span>
                          <span className={`${styles.len} mono`} dir="ltr">
                            {clock(l.durationSeconds)}
                          </span>
                          <span className="sr-only">{isDone ? ' (دیده شده)' : ''}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <ExamCard data={data} />
        </aside>
      </div>
    </div>
  );
}

function ExamCard({ data }: { data: LearnData }) {
  const { exam, certificate, enrollment, course } = data;
  const examHref = `/courses/${encodeURIComponent(course.slug)}/exam`;
  if (certificate)
    return (
      <div className={`${styles.exam} ${styles.examOk}`}>
        <Icon name="award" size={22} />
        <div>
          <strong>دوره را به پایان رساندید{certificate.scorePercent !== null ? ` (نمره ${faDigits(certificate.scorePercent)}٪)` : ''}</strong>
          <span>
            <Link href={`/certificates/${certificate.code}`}>گواهی {certificate.code}</Link>
            {certificate.pdfUrl && (
              <>
                {'، '}
                <a href={certificate.pdfUrl} target="_blank" rel="noopener noreferrer">
                  دانلود PDF
                </a>
              </>
            )}
          </span>
        </div>
      </div>
    );
  if (!exam)
    return enrollment.completedAt ? (
      <div className={`${styles.exam} ${styles.examOk}`}>
        <Icon name="check" size={22} />
        <div>
          <strong>دوره را به پایان رساندید</strong>
          {course.hasCertificate && <span>گواهی شما به‌زودی در پنل کاربری قرار می‌گیرد.</span>}
        </div>
      </div>
    ) : null;
  const passed = exam.attempts.some((a) => a.passed);
  const open = exam.attempts.find((a) => !a.submittedAt);
  if (!enrollment.videosCompletedAt)
    return (
      <div className={styles.exam}>
        <Icon name="lock" size={22} />
        <div>
          <strong>{exam.titleFa}</strong>
          <span>پس از مشاهدهٔ همهٔ درس‌ها فعال می‌شود</span>
        </div>
      </div>
    );
  if (passed)
    return (
      <div className={`${styles.exam} ${styles.examOk}`}>
        <Icon name="check" size={22} />
        <div>
          <strong>در آزمون قبول شدید</strong>
          <Link href={examHref}>دیدن نتیجه</Link>
        </div>
      </div>
    );
  return (
    <div className={`${styles.exam} ${styles.examOpen}`}>
      <Icon name="file" size={22} />
      <div>
        <strong>{exam.titleFa}</strong>
        <span>
          {open
            ? 'یک آزمون نیمه‌کاره دارید'
            : exam.attemptsLeft > 0
              ? `${faDigits(exam.attemptsLeft)} فرصت باقی مانده است، قبولی: ${faDigits(exam.passingScore)}٪`
              : 'فرصت‌های آزمون به پایان رسیده است؛ با انجمن تماس بگیرید.'}
        </span>
        {(open || exam.canStart) && (
          <ButtonLink href={examHref} size="md">
            {open ? 'ادامهٔ آزمون' : 'شرکت در آزمون'}
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
