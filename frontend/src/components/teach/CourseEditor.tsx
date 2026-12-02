'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText, upload } from '@/lib/api';
import { courseHref, videoTime } from '@/lib/courses';
import { faDigits, formatDateTime, toman } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, VIDEO_LABEL, can, htmlToText, textToHtml, type AdminCourse, type AdminExam, type AdminLesson } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { VideoPlayer } from '@/components/courses/VideoPlayer';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, Field, FormError, Input, Select, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { Failed } from './TeachDashboard';
import t from './teach.module.css';
import styles from './CourseEditor.module.css';

const VIDEO_MAX = 4 * 1024 ** 3;
const ATTACH_MAX = 100 * 1024 ** 2;
let seq = 0;
const key = () => `n${++seq}`;

interface LessonDraft {
  key: string;
  id?: string;
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string;
  descriptionEn: string | null;
  isFreePreview: boolean;
}
interface SectionDraft {
  key: string;
  id?: string;
  titleFa: string;
  titleEn: string | null;
  lessons: LessonDraft[];
}

const toTree = (c: AdminCourse): SectionDraft[] =>
  c.courseSections.map((s) => ({
    key: `s${s.id}`,
    id: s.id,
    titleFa: s.titleFa,
    titleEn: s.titleEn,
    lessons: s.courseLessons.map((l) => ({ key: `l${l.id}`, id: l.id, titleFa: l.titleFa, titleEn: l.titleEn, descriptionFa: l.descriptionFa ?? '', descriptionEn: l.descriptionEn, isFreePreview: l.isFreePreview })),
  }));

/**
 * Editing one course: its page text and cover, the curriculum (sections, lessons, free previews), each lesson's video
 * and attachments, and sending it for review. Price and publishing stay with the branch's admins.
 */
export function CourseEditor({ id }: { id: string }) {
  const { user } = useAuth();
  const [course, setCourse] = useState<AdminCourse | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCourse(await api<AdminCourse>(`/admin/courses/${id}`));
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof ApiError && e.status === 404 ? 'این دوره پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این دوره دسترسی نداری.' : errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  // a video still being processed by the video service: look again every 10 seconds
  const processing = course?.courseSections.some((s) => s.courseLessons.some((l) => l.videoStatus === 'processing'));
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, [processing, load]);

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

function Editor({ course, setCourse, reload, editable, share }: { course: AdminCourse; setCourse: (c: AdminCourse) => void; reload: () => Promise<void>; editable: boolean; share: number | null }) {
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
        <aside className={styles.side}>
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
export function CourseContent({ course, setCourse, reload, editable }: { course: AdminCourse; setCourse: (c: AdminCourse) => void; reload: () => Promise<void>; editable: boolean }) {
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

function Status({ course, editable, readyCount, reload }: { course: AdminCourse; editable: boolean; readyCount: number; reload: () => Promise<void> }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const canSubmit = editable && (course.status === 'draft' || course.status === 'changes_requested');

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/admin/courses/${course.id}/submit`, { method: 'POST' });
      toast.ok('برای بررسی ادمین فرستاده شد');
      setConfirm(false);
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.box} aria-labelledby="status-t">
      <div className={styles.boxHead}>
        <h2 id="status-t">وضعیت دوره</h2>
        <Pill tone={STATUS_TONE[course.status]}>{STATUS_LABEL[course.status]}</Pill>
      </div>
      {course.status === 'changes_requested' && course.reviewNote && (
        <p className={styles.reviewNote}>
          <strong>یادداشت ادمین:</strong> {course.reviewNote}
        </p>
      )}
      <p className={styles.small}>
        {course.status === 'draft'
          ? 'دوره هنوز روی سایت نیست. وقتی سرفصل‌ها و ویدیوها آماده شد، برای بررسی بفرست.'
          : course.status === 'in_review'
            ? 'ادمین داره بررسی می‌کنه؛ بعد از تأیید روی سایت منتشر می‌شه.'
            : course.status === 'changes_requested'
              ? 'اصلاحات رو انجام بده و دوباره برای بررسی بفرست.'
              : course.status === 'published'
                ? 'دوره روی سایته؛ تغییرهایی که ذخیره می‌کنی همون لحظه برای دانشجوها اعمال می‌شه.'
                : 'دوره بایگانی شده؛ دانشجوهای فعلی هنوز بهش دسترسی دارن.'}
      </p>
      <dl className={styles.dl}>
        <div>
          <dt>درس با ویدیوی آماده</dt>
          <dd>{faDigits(readyCount)}</dd>
        </div>
        {course.submittedAt && (
          <div>
            <dt>آخرین ارسال برای بررسی</dt>
            <dd>{formatDateTime(course.submittedAt)}</dd>
          </div>
        )}
        {course.publishedAt && (
          <div>
            <dt>انتشار</dt>
            <dd>{formatDateTime(course.publishedAt)}</dd>
          </div>
        )}
      </dl>
      {canSubmit && (
        <Button full onClick={() => setConfirm(true)} disabled={!readyCount}>
          <Icon name="check" size={17} />
          ارسال برای بررسی ادمین
        </Button>
      )}
      {canSubmit && !readyCount && <p className={styles.small}>حداقل یه درس با ویدیوی آماده لازمه.</p>}
      {confirm && (
        <Modal
          open
          onClose={() => setConfirm(false)}
          busy={busy}
          title="ارسال برای بررسی؟"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
                برگشت
              </Button>
              <Button onClick={submit} loading={busy}>
                ارسال
              </Button>
            </>
          }
        >
          <p>ادمین شاخه دوره رو می‌بینه، قیمت رو تعیین می‌کنه و منتشرش می‌کنه یا برای اصلاح برمی‌گردونه. تا اون موقع هم می‌تونی ویرایشش کنی.</p>
        </Modal>
      )}
    </section>
  );
}

function ExamBox({ courseId }: { courseId: string }) {
  const [exam, setExam] = useState<AdminExam | null | undefined>(undefined);
  useEffect(() => {
    api<AdminExam | null>(`/admin/courses/${courseId}/exam`)
      .then(setExam)
      .catch(() => setExam(undefined));
  }, [courseId]);
  if (exam === undefined) return null;
  return (
    <section className={styles.box} aria-labelledby="exam-t">
      <h2 id="exam-t">آزمون پایانی</h2>
      {exam ? (
        <dl className={styles.dl}>
          <div>
            <dt>سؤال در بانک</dt>
            <dd>{faDigits(exam.examQuestions.length)}</dd>
          </div>
          <div>
            <dt>سؤال هر آزمون</dt>
            <dd>{exam.questionsPerAttempt ? `${faDigits(exam.questionsPerAttempt)} تصادفی` : 'همه'}</dd>
          </div>
          <div>
            <dt>قبولی</dt>
            <dd>{faDigits(exam.passingScore)}٪</dd>
          </div>
          {!exam.isActive && (
            <div>
              <dt>وضعیت</dt>
              <dd>غیرفعال</dd>
            </div>
          )}
        </dl>
      ) : (
        <p className={styles.small}>این دوره هنوز آزمون نداره؛ بدون آزمون، گواهی بعد از دیدن همهٔ درس‌ها صادر می‌شه.</p>
      )}
      <ButtonLink href={`/teach/exam?course=${courseId}`} variant="secondary" full size="sm">
        <Icon name="file" size={15} />
        {exam ? 'ویرایش سؤال‌ها' : 'ساخت آزمون'}
      </ButtonLink>
    </section>
  );
}

/* ───────────────────────────── curriculum ───────────────────────────── */

function Curriculum({
  course, lessons, editable, onSaved, onPreview, reload,
}: { course: AdminCourse; lessons: Map<string, AdminLesson>; editable: boolean; onSaved: (c: AdminCourse) => void; onPreview: (l: AdminLesson) => void; reload: () => Promise<void> }) {
  const toast = useToast();
  const [tree, setTree] = useState<SectionDraft[]>(() => toTree(course));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edit = (fn: (t: SectionDraft[]) => SectionDraft[]) => {
    setTree((cur) => fn(structuredClone(cur)));
    setDirty(true);
    setErr(null);
  };
  const addSection = () => edit((x) => [...x, { key: key(), titleFa: `بخش ${faDigits(x.length + 1)}`, titleEn: null, lessons: [] }]);
  const addLesson = (si: number) =>
    edit((x) => {
      const k = key();
      x[si].lessons.push({ key: k, titleFa: 'درس جدید', titleEn: null, descriptionFa: '', descriptionEn: null, isFreePreview: false });
      setOpen(k);
      return x;
    });
  const moveSection = (si: number, by: -1 | 1) =>
    edit((x) => {
      const j = si + by;
      if (j < 0 || j >= x.length) return x;
      [x[si], x[j]] = [x[j], x[si]];
      return x;
    });
  /** Up / down inside the section; at its edge the lesson moves into the neighbouring section. */
  const moveLesson = (si: number, li: number, by: -1 | 1) =>
    edit((x) => {
      const ls = x[si].lessons;
      const j = li + by;
      if (j >= 0 && j < ls.length) [ls[li], ls[j]] = [ls[j], ls[li]];
      else if (by === -1 && si > 0) x[si - 1].lessons.push(...ls.splice(li, 1));
      else if (by === 1 && si < x.length - 1) x[si + 1].lessons.unshift(...ls.splice(li, 1));
      return x;
    });
  const removeLesson = (si: number, li: number) => {
    const l = tree[si].lessons[li];
    const srv = l.id ? lessons.get(l.id) : undefined;
    if (srv && srv._count.lessonProgresses > 0) return toast.error('دانشجوها این درس رو دیدن؛ حذف نمی‌شه. می‌تونی اسم و ویدیوش رو عوض کنی.');
    edit((x) => (x[si].lessons.splice(li, 1), x));
  };
  const removeSection = (si: number) => {
    const s = tree[si];
    if (s.lessons.some((l) => l.id && (lessons.get(l.id)?._count.lessonProgresses ?? 0) > 0)) return toast.error('توی این بخش درسی هست که دانشجوها دیدن؛ اول اون رو به بخش دیگه‌ای ببر.');
    if (s.lessons.length && !window.confirm(`بخش «${s.titleFa}» با ${faDigits(s.lessons.length)} درس حذف بشه؟`)) return;
    edit((x) => (x.splice(si, 1), x));
  };

  const save = async () => {
    const bad = tree.find((s) => s.titleFa.trim().length < 2) ?? tree.flatMap((s) => s.lessons).find((l) => l.titleFa.trim().length < 2);
    if (bad) return setErr('اسم هر بخش و درس حداقل ۲ حرف باشه.');
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}/curriculum`, {
        method: 'PUT',
        json: {
          sections: tree.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            titleFa: s.titleFa.trim(),
            titleEn: s.titleEn,
            lessons: s.lessons.map((l) => ({ ...(l.id ? { id: l.id } : {}), titleFa: l.titleFa.trim(), titleEn: l.titleEn, descriptionFa: l.descriptionFa.trim() || null, descriptionEn: l.descriptionEn, isFreePreview: l.isFreePreview })),
          })),
        },
      });
      onSaved(c);
      setTree(toTree(c));
      setDirty(false);
      toast.ok('سرفصل‌ها ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const discard = () => {
    setTree(toTree(course));
    setDirty(false);
    setErr(null);
  };

  // the server state changed (a video finished, an attachment): keep my unsaved edits, refresh nothing else
  useEffect(() => {
    if (!dirty) setTree(toTree(course));
  }, [course, dirty]);

  const total = tree.reduce((s, x) => s + x.lessons.length, 0);
  return (
    <section className={styles.box} aria-labelledby="cur-t">
      <div className={styles.boxHead}>
        <h2 id="cur-t">
          سرفصل‌ها <span className={styles.count}>({faDigits(total)} درس)</span>
        </h2>
        {editable && (
          <Button variant="secondary" size="sm" onClick={addSection}>
            <Icon name="layers" size={15} />
            افزودن بخش
          </Button>
        )}
      </div>
      {tree.length === 0 && <p className={styles.small}>هنوز بخشی نداری؛ با «افزودن بخش» شروع کن، بعد درس‌ها رو اضافه کن و ویدیوهاشون رو آپلود کن.</p>}
      <ol className={styles.sections}>
        {tree.map((s, si) => (
          <li key={s.key} className={styles.section}>
            <div className={styles.sectionHead}>
              <span className={styles.sNum}>بخش {faDigits(si + 1)}</span>
              {editable ? (
                <input className={styles.inline} value={s.titleFa} maxLength={300} aria-label={`اسم بخش ${faDigits(si + 1)}`} onChange={(e) => edit((x) => ((x[si].titleFa = e.target.value), x))} />
              ) : (
                <strong>{s.titleFa}</strong>
              )}
              {editable && (
                <span className={styles.tools}>
                  <IconBtn icon="chevronUp" label="بخش بالاتر" onClick={() => moveSection(si, -1)} disabled={si === 0} />
                  <IconBtn icon="chevronDown" label="بخش پایین‌تر" onClick={() => moveSection(si, 1)} disabled={si === tree.length - 1} />
                  <IconBtn icon="x" label={`حذف بخش ${s.titleFa}`} onClick={() => removeSection(si)} danger />
                </span>
              )}
            </div>
            <ol className={styles.lessons}>
              {s.lessons.map((l, li) => {
                const srv = l.id ? lessons.get(l.id) : undefined;
                const isOpen = open === l.key;
                return (
                  <li key={l.key} className={`${styles.lesson} ${isOpen ? styles.open : ''}`}>
                    <div className={styles.lessonRow}>
                      {editable ? (
                        <input className={styles.inline} value={l.titleFa} maxLength={300} aria-label="اسم درس" onChange={(e) => edit((x) => ((x[si].lessons[li].titleFa = e.target.value), x))} />
                      ) : (
                        <span>{l.titleFa}</span>
                      )}
                      {l.isFreePreview && <span className={styles.free}>پیش‌نمایش رایگان</span>}
                      <VideoBadge lesson={srv} />
                      {srv?.durationSeconds ? (
                        <span className={`${styles.dur} mono`} dir="ltr">
                          {videoTime(srv.durationSeconds)}
                        </span>
                      ) : null}
                      <span className={styles.tools}>
                        {editable && (
                          <>
                            <IconBtn icon="chevronUp" label="درس بالاتر" onClick={() => moveLesson(si, li, -1)} disabled={si === 0 && li === 0} />
                            <IconBtn icon="chevronDown" label="درس پایین‌تر" onClick={() => moveLesson(si, li, 1)} disabled={si === tree.length - 1 && li === s.lessons.length - 1} />
                          </>
                        )}
                        <IconBtn icon={isOpen ? 'chevronUp' : 'edit'} label={isOpen ? 'بستن جزئیات درس' : `جزئیات و ویدیوی ${l.titleFa}`} onClick={() => setOpen(isOpen ? null : l.key)} pressed={isOpen} />
                        {editable && <IconBtn icon="x" label={`حذف درس ${l.titleFa}`} onClick={() => removeLesson(si, li)} danger />}
                      </span>
                    </div>
                    {isOpen && (
                      <div className={styles.lessonBody}>
                        {editable ? (
                          <>
                            <Field label="توضیح درس" hint="زیر ویدیو نشون داده می‌شه؛ اختیاری">
                              {({ id, describedBy }) => <Textarea id={id} rows={3} maxLength={5000} aria-describedby={describedBy} value={l.descriptionFa} onChange={(e) => edit((x) => ((x[si].lessons[li].descriptionFa = e.target.value), x))} />}
                            </Field>
                            <Checkbox checked={l.isFreePreview} onChange={(v) => edit((x) => ((x[si].lessons[li].isFreePreview = v), x))}>
                              پیش‌نمایش رایگان (همه، حتی بدون ثبت‌نام، می‌بیننش)
                            </Checkbox>
                          </>
                        ) : (
                          l.descriptionFa && <p className={styles.small}>{l.descriptionFa}</p>
                        )}
                        {srv ? (
                          <LessonMedia lesson={srv} editable={editable} onChange={reload} onPreview={() => onPreview(srv)} />
                        ) : (
                          <p className={styles.hint}>
                            <Icon name="alert" size={15} />
                            برای آپلود ویدیو و پیوست، اول سرفصل‌ها رو ذخیره کن.
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {editable && (
              <button type="button" className={styles.addLesson} onClick={() => addLesson(si)}>
                <Icon name="play" size={14} />
                افزودن درس به این بخش
              </button>
            )}
          </li>
        ))}
      </ol>
      {editable && (dirty || err) && (
        <div className={styles.saveBar} role="region" aria-label="ذخیرهٔ سرفصل‌ها">
          <span>{dirty ? 'تغییرهای سرفصل ذخیره نشده' : ''}</span>
          <FormError>{err}</FormError>
          <span className={styles.saveActions}>
            <Button variant="ghost" size="sm" onClick={discard} disabled={busy}>
              برگردوندن
            </Button>
            <Button size="sm" onClick={save} loading={busy}>
              ذخیرهٔ سرفصل‌ها
            </Button>
          </span>
        </div>
      )}
    </section>
  );
}

function IconBtn({ icon, label, onClick, disabled, danger, pressed }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; pressed?: boolean }) {
  return (
    <button type="button" className={`${styles.iconBtn} ${danger ? styles.danger : ''}`} onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={pressed}>
      <Icon name={icon} size={16} />
    </button>
  );
}

function VideoBadge({ lesson }: { lesson?: AdminLesson }) {
  const s = lesson?.videoStatus ?? 'none';
  const tone = s === 'ready' ? 'ok' : s === 'processing' ? 'brand' : s === 'failed' ? 'danger' : 'muted';
  return (
    <Pill tone={tone} className={styles.vBadge}>
      {VIDEO_LABEL[s]}
    </Pill>
  );
}

/* ───────────────────────────── one lesson's video & files ───────────────────────────── */

function LessonMedia({ lesson, editable, onChange, onPreview }: { lesson: AdminLesson; editable: boolean; onChange: () => Promise<void>; onPreview: () => void }) {
  const toast = useToast();
  const video = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [vErr, setVErr] = useState<string | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  // leaving mid-upload would lose it
  useEffect(() => {
    if (progress === null) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [progress]);

  const sendVideo = async (f: File) => {
    setVErr(null);
    if (!/\.(mp4|mov|m4v)$/i.test(f.name) && !['video/mp4', 'video/quicktime'].includes(f.type)) return setVErr('فقط فایل MP4 یا MOV');
    if (f.size > VIDEO_MAX) return setVErr('حجم ویدیو حداکثر ۴ گیگابایت');
    abort.current = new AbortController();
    setName(f.name);
    setProgress(0);
    try {
      await upload(`/admin/lessons/${lesson.id}/video`, f, { onProgress: setProgress, signal: abort.current.signal });
      toast.ok(`ویدیوی «${lesson.titleFa}» آپلود شد`);
      await onChange();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setVErr(errorText(e));
    } finally {
      setProgress(null);
      abort.current = null;
      if (video.current) video.current.value = '';
    }
  };

  const sendFile = async (f: File) => {
    if (!/\.(pdf|zip)$/i.test(f.name)) return toast.error('پیوست فقط PDF یا ZIP');
    if (f.size > ATTACH_MAX) return toast.error('حجم پیوست حداکثر ۱۰۰ مگابایت');
    setAttaching(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/attachment', f);
      await api(`/admin/lessons/${lesson.id}/attachments`, { json: { title: f.name.replace(/\.[^.]+$/, '').slice(0, 300) || 'پیوست', fileUrl: up.url } });
      toast.ok('پیوست اضافه شد');
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setAttaching(false);
      if (file.current) file.current.value = '';
    }
  };
  const removeFile = async (id: string, title: string) => {
    if (!window.confirm(`پیوست «${title}» حذف بشه؟`)) return;
    try {
      await api(`/admin/attachments/${id}`, { method: 'DELETE' });
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className={styles.media}>
      <div className={styles.mediaRow}>
        <strong>ویدیو</strong>
        {progress !== null ? (
          <span className={styles.uploading} aria-live="polite">
            <span className={styles.upName}>{name}</span>
            <span className={styles.upBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="پیشرفت آپلود">
              <i style={{ width: `${progress * 100}%` }} />
            </span>
            <span>{progress < 1 ? `${faDigits(Math.round(progress * 100))}٪` : 'در حال ثبت…'}</span>
            <IconBtn icon="x" label="لغو آپلود" onClick={() => abort.current?.abort()} danger />
          </span>
        ) : (
          <span className={styles.mediaActions}>
            {lesson.videoStatus === 'ready' && (
              <Button variant="secondary" size="sm" onClick={onPreview}>
                <Icon name="play" size={14} />
                دیدن ویدیو
              </Button>
            )}
            {editable && (
              <>
                <Button variant={lesson.videoStatus === 'none' ? 'primary' : 'secondary'} size="sm" onClick={() => video.current?.click()}>
                  <Icon name="upload" size={14} />
                  {lesson.videoStatus === 'none' ? 'آپلود ویدیو' : 'جایگزینی ویدیو'}
                </Button>
                <input ref={video} type="file" accept="video/mp4,video/quicktime,.mp4,.mov,.m4v" hidden onChange={(e) => e.target.files?.[0] && void sendVideo(e.target.files[0])} />
              </>
            )}
          </span>
        )}
      </div>
      {lesson.videoStatus === 'processing' && <p className={styles.small}>ویدیو در حال پردازشه؛ چند دقیقه بعد خودش آماده می‌شه (این صفحه خودش به‌روز می‌شه).</p>}
      {lesson.videoStatus === 'failed' && <p className={styles.errText}>پردازش ویدیو انجام نشد{lesson.videoError ? `: ${lesson.videoError}` : ''}. دوباره آپلود کن.</p>}
      {vErr && (
        <p className={styles.errText} role="alert">
          {vErr}
        </p>
      )}
      <p className={styles.small}>MP4 یا MOV، حداکثر ۴ گیگابایت. مدت ویدیو خودکار از فایل خونده می‌شه.</p>

      <div className={styles.mediaRow}>
        <strong>پیوست‌ها</strong>
        {editable && (
          <>
            <Button variant="secondary" size="sm" onClick={() => file.current?.click()} loading={attaching}>
              <Icon name="file" size={14} />
              افزودن پیوست
            </Button>
            <input ref={file} type="file" accept=".pdf,.zip,application/pdf,application/zip" hidden onChange={(e) => e.target.files?.[0] && void sendFile(e.target.files[0])} />
          </>
        )}
      </div>
      {lesson.lessonAttachments.length ? (
        <ul className={styles.files}>
          {lesson.lessonAttachments.map((a) => (
            <li key={a.id}>
              <a href={a.fileUrl} target="_blank" rel="noopener noreferrer">
                <Icon name="download" size={14} />
                {a.title}
              </a>
              {editable && <IconBtn icon="x" label={`حذف پیوست ${a.title}`} onClick={() => void removeFile(a.id, a.title)} danger />}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.small}>پیوستی نداره (PDF یا ZIP، حداکثر ۱۰۰ مگابایت).</p>
      )}
    </div>
  );
}

/* ───────────────────────────── page text & cover ───────────────────────────── */

function Info({ course, editable, onSaved }: { course: AdminCourse; editable: boolean; onSaved: (c: AdminCourse) => void }) {
  const toast = useToast();
  const cover = useRef<HTMLInputElement>(null);
  const init = () => ({
    titleFa: course.titleFa,
    titleEn: course.titleEn ?? '',
    summaryFa: course.summaryFa ?? '',
    outcomesFa: course.outcomesFa ?? '',
    prerequisitesFa: course.prerequisitesFa ?? '',
    descriptionFa: htmlToText(course.descriptionFa),
    level: course.level ?? '',
    contentLang: course.contentLang,
    hasCertificate: course.hasCertificate,
    coverUrl: course.coverUrl,
  });
  const [f, setF] = useState(init);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
    setErr(null);
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const sendCover = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('کاور فقط JPG، PNG یا WebP');
    if (file.size > 10 * 1024 * 1024) return toast.error('حجم کاور حداکثر ۱۰ مگابایت');
    setCoverBusy(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/image', file);
      set('coverUrl', up.url);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setCoverBusy(false);
      if (cover.current) cover.current.value = '';
    }
  };

  const save = async () => {
    if (f.titleFa.trim().length < 3) return setErr('اسم دوره حداقل ۳ حرف باشه.');
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}`, {
        method: 'PUT',
        json: {
          titleFa: f.titleFa.trim(),
          titleEn: f.titleEn.trim() || null,
          summaryFa: f.summaryFa.trim() || null,
          outcomesFa: f.outcomesFa.trim() || null,
          prerequisitesFa: f.prerequisitesFa.trim() || null,
          descriptionFa: f.descriptionFa.trim() ? textToHtml(f.descriptionFa) : null,
          level: f.level || null,
          contentLang: f.contentLang,
          hasCertificate: f.hasCertificate,
          coverUrl: f.coverUrl,
          // the English page isn't edited here: send it back as it is, or the server would clear it
          summaryEn: course.summaryEn,
          descriptionEn: course.descriptionEn,
          prerequisitesEn: course.prerequisitesEn,
          outcomesEn: course.outcomesEn,
        },
      });
      onSaved(c);
      setDirty(false);
      toast.ok('اطلاعات دوره ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const ro = !editable;
  return (
    <section className={styles.box} aria-labelledby="info-t">
      <div className={styles.boxHead}>
        <h2 id="info-t">معرفی دوره</h2>
        <span className={styles.small}>صفحهٔ عمومی دوره از همین‌ها ساخته می‌شه</span>
      </div>
      <div className={styles.formGrid}>
        <Field label="اسم دوره" required>
          {({ id }) => <Input id={id} value={f.titleFa} maxLength={300} readOnly={ro} onChange={(e) => set('titleFa', e.target.value)} />}
        </Field>
        <Field label="اسم انگلیسی">
          {({ id }) => <Input id={id} ltr value={f.titleEn} maxLength={300} readOnly={ro} onChange={(e) => set('titleEn', e.target.value)} />}
        </Field>
        <Field label="سطح">
          {({ id }) => (
            <Select id={id} value={f.level} disabled={ro} onChange={(e) => set('level', e.target.value as typeof f.level)}>
              <option value="">نمایش داده نشه</option>
              <option value="beginner">مقدماتی</option>
              <option value="intermediate">متوسط</option>
              <option value="advanced">پیشرفته</option>
            </Select>
          )}
        </Field>
        <Field label="زبان ویدیوها">
          {({ id }) => (
            <Select id={id} value={f.contentLang} disabled={ro} onChange={(e) => set('contentLang', e.target.value as 'fa' | 'en')}>
              <option value="fa">فارسی</option>
              <option value="en">انگلیسی</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="خلاصه" hint="روی کارت دوره و زیر تیتر صفحه؛ حداکثر ۵۰۰ حرف">
        {({ id, describedBy }) => <Textarea id={id} rows={3} maxLength={500} aria-describedby={describedBy} value={f.summaryFa} readOnly={ro} onChange={(e) => set('summaryFa', e.target.value)} />}
      </Field>
      <div className={styles.formGrid}>
        <Field label="توی این دوره یاد می‌گیری" hint="هر مورد در یک خط">
          {({ id, describedBy }) => <Textarea id={id} rows={6} maxLength={5000} aria-describedby={describedBy} value={f.outcomesFa} readOnly={ro} onChange={(e) => set('outcomesFa', e.target.value)} />}
        </Field>
        <Field label="پیش‌نیازها" hint="هر مورد در یک خط">
          {({ id, describedBy }) => <Textarea id={id} rows={6} maxLength={5000} aria-describedby={describedBy} value={f.prerequisitesFa} readOnly={ro} onChange={(e) => set('prerequisitesFa', e.target.value)} />}
        </Field>
      </div>
      <Field label="توضیحات کامل" hint="پاراگراف‌ها رو با یک خط خالی جدا کن؛ خط‌هایی که با «- » شروع می‌شن فهرست می‌شن">
        {({ id, describedBy }) => <Textarea id={id} rows={8} maxLength={50000} aria-describedby={describedBy} value={f.descriptionFa} readOnly={ro} placeholder="دربارهٔ دوره، مخاطب و پروژهٔ پایانی…" onChange={(e) => set('descriptionFa', e.target.value)} />}
      </Field>
      <div className={styles.coverRow}>
        <div className={styles.coverBox}>
          {f.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.coverUrl} alt="کاور دوره" />
          ) : (
            <span>
              <Icon name="image" size={22} />
              بدون کاور
            </span>
          )}
        </div>
        <div className={styles.coverText}>
          <strong>کاور دوره</strong>
          <span className={styles.small}>تصویر ۱۶:۹ (مثلاً ۱۶۰۰×۹۰۰)، JPG یا PNG</span>
          {editable && (
            <span className={styles.mediaActions}>
              <Button variant="secondary" size="sm" onClick={() => cover.current?.click()} loading={coverBusy}>
                <Icon name="upload" size={14} />
                {f.coverUrl ? 'تغییر کاور' : 'آپلود کاور'}
              </Button>
              {f.coverUrl && (
                <Button variant="ghost" size="sm" onClick={() => set('coverUrl', null)}>
                  حذف
                </Button>
              )}
              <input ref={cover} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && void sendCover(e.target.files[0])} />
            </span>
          )}
        </div>
      </div>
      <Checkbox checked={f.hasCertificate} onChange={(v) => editable && set('hasCertificate', v)}>
        گواهی پایان دوره داره
      </Checkbox>
      {editable && (
        <div className={styles.formFoot}>
          <FormError>{err}</FormError>
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                setF(init());
                setDirty(false);
              }}
              disabled={busy}
            >
              برگردوندن
            </Button>
          )}
          <Button onClick={save} loading={busy} disabled={!dirty}>
            ذخیرهٔ اطلاعات دوره
          </Button>
        </div>
      )}
    </section>
  );
}

