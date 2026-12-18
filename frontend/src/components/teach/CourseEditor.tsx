'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api';
import { courseHref } from '@/lib/courses';
import { faDigits, toman } from '@/lib/fa';
import { can, type AdminCourse, type AdminLesson } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { VideoPlayer } from '@/components/courses/VideoPlayer';
import { Breadcrumb } from '@/components/site/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { Failed } from './TeachDashboard';
import t from './teach.module.css';
import styles from './CourseEditor.module.css';
import { useApi } from '@/lib/query';
import { Curriculum } from './CourseCurriculum';
import { Status, ExamBox } from './CourseStatus';
import { Info } from './CourseInfo';

/**
 * Editing one course: its page text and cover, the curriculum (sections, lessons, free previews), each lesson's video
 * and attachments, and sending it for review. Price and publishing stay with the branch's admins.
 */
export function CourseEditor({ id }: { id: string }) {
  const { user } = useAuth();
  const {
    data: course,
    failed,
    reload: load,
    set: setCourse,
  } = useApi<AdminCourse>(`/admin/courses/${id}`, {
    why: (e) => (e instanceof ApiError && e.status === 404 ? 'این دوره پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این دوره دسترسی نداری.' : null),
    // a video still being processed by the video service: look again every 10 seconds (unsaved curriculum edits
    // are kept, see Curriculum)
    refetchInterval: (d) => ((d as AdminCourse | undefined)?.courseSections.some((s) => s.courseLessons.some((l) => l.videoStatus === 'processing')) ? 10_000 : false),
  });

  if (failed)
    return (
      <>
        <Breadcrumb items={[{ href: '/teach/courses', label: 'دوره‌های من' }, { label: 'دوره' }]} />
        <Failed text={failed} retry={load} />
      </>
    );
  if (!course || !user) return <Loading />;
  const mine = course.courseInstructors.find((i) => i.speaker.userId === user.id);
  const editable = can(user, 'courses.manage') || !!(mine?.canEdit && can(user, 'courses.manage_own'));
  return <Editor key={course.id} course={course} setCourse={setCourse} reload={load} editable={editable} share={mine?.revenueSharePercent ?? null} />;
}

function Editor({
  course,
  setCourse,
  reload,
  editable,
  share,
}: {
  course: AdminCourse;
  setCourse: (c: AdminCourse) => void;
  reload: () => Promise<void>;
  editable: boolean;
  share: number | null;
}) {
  const { user } = useAuth();
  const readyCount = course.courseSections.flatMap((s) => s.courseLessons).filter((l) => l.videoStatus === 'ready').length;

  return (
    <>
      <Breadcrumb items={[{ href: '/teach/courses', label: 'دوره‌های من' }, { label: course.titleFa }]} />
      <PageHead title={course.titleFa}>
        {course.status === 'published' && (
          <ButtonLink href={courseHref(course.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ دوره
          </ButtonLink>
        )}
      </PageHead>
      {!editable && (
        <div className={t.note} role="status">
          <Icon name="lock" size={18} />
          <span>تو مدرس این دوره‌ای ولی اجازهٔ ویرایش محتوا رو نداری؛ برای تغییر با ادمین هماهنگ کن.</span>
        </div>
      )}
      <div className={styles.grid}>
        <div className={styles.main}>
          <CourseContent course={course} setCourse={setCourse} reload={reload} editable={editable} />
        </div>
        <aside className={styles.side} aria-label="وضعیت و قیمت دوره">
          <Status course={course} editable={editable} readyCount={readyCount} reload={reload} />
          <section className={styles.box} aria-labelledby="price-t">
            <h2 id="price-t">قیمت</h2>
            <dl className={styles.dl}>
              <div>
                <dt>قیمت</dt>
                <dd>{BigInt(course.price) === 0n ? 'رایگان' : toman(course.price)}</dd>
              </div>
              {course.memberPrice !== null && (
                <div>
                  <dt>قیمت اعضا</dt>
                  <dd>{BigInt(course.memberPrice) === 0n ? 'رایگان' : toman(course.memberPrice)}</dd>
                </div>
              )}
              {share !== null && (
                <div>
                  <dt>سهم من از هر فروش</dt>
                  <dd>{faDigits(share)}٪</dd>
                </div>
              )}
            </dl>
            <p className={styles.small}>
              <Icon name="lock" size={14} />
              قیمت و تخفیف رو فقط ادمین تغییر می‌ده.
            </p>
          </section>
          {can(user, 'exams.manage_own') && <ExamBox courseId={course.id} />}
        </aside>
      </div>
    </>
  );
}

/** The curriculum (sections, lessons, videos, attachments) and the course's page text: shared by /teach and /admin. */
export function CourseContent({
  course,
  setCourse,
  reload,
  editable,
}: {
  course: AdminCourse;
  setCourse: (c: AdminCourse) => void;
  reload: () => Promise<void>;
  editable: boolean;
}) {
  const lessons = useMemo(() => new Map(course.courseSections.flatMap((s) => s.courseLessons).map((l) => [l.id, l])), [course]);
  const [preview, setPreview] = useState<AdminLesson | null>(null);
  return (
    <>
      <Curriculum course={course} lessons={lessons} editable={editable} onSaved={setCourse} onPreview={setPreview} reload={reload} />
      <Info course={course} editable={editable} onSaved={setCourse} />
      {preview && (
        <Modal open onClose={() => setPreview(null)} title={preview.titleFa} wide>
          <VideoPlayer lessonId={preview.id} title={preview.titleFa} track={false} autoPlay />
        </Modal>
      )}
    </>
  );
}

/* ───────────────────────────── status & review ───────────────────────────── */
