'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText, upload } from '@/lib/api';
import { faDigits, toLatinDigits } from '@/lib/fa';
import type { AdminExam, ExamQuestion, TeachCourse } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { CoursePicker, useCourseParam } from './CoursePicker';
import { Failed, useTeaching } from './TeachDashboard';
import t from './teach.module.css';
import styles from './TeachExam.module.css';
import { useApi } from '@/lib/query';

let seq = 0;
const key = () => `o${++seq}`;
const rate = (q: ExamQuestion) => (q.stats.answered ? Math.round((q.stats.correct * 100) / q.stats.answered) : null);

/** «سؤال‌های آزمون»: a course's final exam — its rules and its bank of single-answer questions. */
export function TeachExam() {
  const { data, failed, load } = useTeaching();
  const { course, params, setQuery } = useCourseParam(data?.courses);
  const [settings, setSettings] = useState(false);
  const picked = params.get('q');

  // null = this course has no exam yet; undefined = loading
  const examQ = useApi<AdminExam | null>(course ? `/admin/courses/${course.id}/exam` : null, {
    why: (e) => (e instanceof ApiError && e.status === 403 ? 'اجازهٔ ویرایش آزمون این دوره رو نداری.' : null),
  });
  const exam = examQ.data;
  const err = examQ.failed;

  if (failed) return <Failed text={failed} retry={load} />;
  if (!data) return <Loading />;
  if (!course)
    return (
      <>
        <PageHead title="سؤال‌های آزمون" />
        <div className={t.empty}>
          <Icon name="check" size={28} />
          <p>اول یه دوره بساز؛ آزمون پایانی مال هر دوره جداست.</p>
        </div>
      </>
    );

  const reload = examQ.reload;
  const qs = exam?.examQuestions ?? [];
  const current = picked === 'new' ? null : (qs.find((q) => q.id === picked) ?? qs[0] ?? null);
  const pick = (id: string | null) => setQuery({ q: id }, false);

  return (
    <>
      <PageHead title="سؤال‌های آزمون">
        {exam && (
          <Button variant="secondary" size="sm" onClick={() => setSettings(true)}>
            <Icon name="edit" size={15} />
            تنظیمات آزمون
          </Button>
        )}
      </PageHead>
      <CoursePicker courses={data.courses} value={course.id} onChange={(id) => setQuery({ course: id, q: null }, true)}>
        {exam && (
          <Button size="sm" onClick={() => pick('new')}>
            <Icon name="file" size={15} />
            سؤال جدید
          </Button>
        )}
      </CoursePicker>

      {err ? (
        <Failed text={err} retry={reload} />
      ) : exam === undefined ? (
        <Loading />
      ) : exam === null ? (
        <section className={styles.box} aria-labelledby="new-exam">
          <h2 id="new-exam">این دوره هنوز آزمون نداره</h2>
          <p className={styles.small}>با ساختن آزمون، گواهی دوره فقط به کسایی می‌رسه که بعد از دیدن همهٔ درس‌ها قبول بشن. اول قواعد رو تعیین کن، بعد سؤال‌ها رو اضافه کن.</p>
          <ExamForm course={course} exam={null} onSaved={reload} />
        </section>
      ) : (
        <>
          {!exam.isActive && (
            <div className={t.note} role="status">
              <Icon name="alert" size={18} />
              <span>آزمون غیرفعاله و دانشجوها نمی‌تونن شرکت کنن؛ از «تنظیمات آزمون» فعالش کن.</span>
            </div>
          )}
          <div className={styles.grid}>
            <aside className={styles.list} aria-label="سؤال‌ها">
              <p className={styles.listHead}>
                {faDigits(qs.length)} سؤال، هر آزمون {exam.questionsPerAttempt ? `${faDigits(Math.min(exam.questionsPerAttempt, qs.length))} تا تصادفی` : 'همهٔ سؤال‌ها'}، قبولی{' '}
                {faDigits(exam.passingScore)}٪
              </p>
              {qs.length === 0 ? (
                <p className={styles.small} style={{ padding: 16 }}>
                  هنوز سؤالی نداره.
                </p>
              ) : (
                <ol>
                  {qs.map((q, i) => {
                    const r = rate(q);
                    return (
                      <li key={q.id}>
                        <button type="button" className={current?.id === q.id ? styles.on : undefined} aria-current={current?.id === q.id || undefined} onClick={() => pick(q.id)}>
                          <span className={styles.qText}>
                            {faDigits(i + 1)}. {q.bodyFa}
                          </span>
                          <span className={styles.qMeta}>
                            <span>{faDigits(q.examOptions.length)} گزینه</span>
                            {r === null ? <span>بدون پاسخ</span> : <Pill tone={r < 50 ? 'danger' : r < 70 ? 'copper' : 'ok'}>درست: {faDigits(r)}٪</Pill>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </aside>
            {qs.length === 0 || picked === 'new' || current ? (
              <QuestionEditor
                key={current?.id ?? 'new'}
                examId={exam.id}
                question={picked === 'new' || !current ? null : current}
                number={current && picked !== 'new' ? qs.indexOf(current) + 1 : qs.length + 1}
                onSaved={async (id) => {
                  await reload();
                  pick(id);
                }}
                onDeleted={async () => {
                  await reload();
                  pick(null);
                }}
              />
            ) : null}
          </div>
        </>
      )}
      {settings && exam && (
        <Modal open onClose={() => setSettings(false)} title="تنظیمات آزمون" wide>
          <ExamForm
            course={course}
            exam={exam}
            onSaved={async () => {
              setSettings(false);
              await reload();
            }}
          />
        </Modal>
      )}
    </>
  );
}

/* ───────────────────────────── exam rules ───────────────────────────── */

const num = (s: string) => {
  const n = Number(toLatinDigits(s.trim()));
  return s.trim() && Number.isInteger(n) ? n : null;
};

function ExamForm({ course, exam, onSaved }: { course: TeachCourse; exam: AdminExam | null; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState({
    titleFa: exam?.titleFa ?? `آزمون پایانی ${course.titleFa}`.slice(0, 300),
    instructionsFa: exam?.instructionsFa ?? '',
    passingScore: String(exam?.passingScore ?? 70),
    timeLimitMinutes: exam?.timeLimitMinutes ? String(exam.timeLimitMinutes) : '',
    maxAttempts: String(exam?.maxAttempts ?? 3),
    questionsPerAttempt: exam?.questionsPerAttempt ? String(exam.questionsPerAttempt) : '',
    shuffleOptions: exam?.shuffleOptions ?? true,
    isActive: exam?.isActive ?? true,
  });
  const [bad, setBad] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setBad((b) => ({ ...b, [k]: '' }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const b: Record<string, string> = {};
    const pass = num(f.passingScore);
    const time = f.timeLimitMinutes.trim() ? num(f.timeLimitMinutes) : null;
    const tries = num(f.maxAttempts);
    const per = f.questionsPerAttempt.trim() ? num(f.questionsPerAttempt) : null;
    if (f.titleFa.trim().length < 3) b.titleFa = 'حداقل ۳ حرف';
    if (pass === null || pass < 1 || pass > 100) b.passingScore = 'عددی بین ۱ تا ۱۰۰';
    if (f.timeLimitMinutes.trim() && (time === null || time < 1 || time > 600)) b.timeLimitMinutes = 'بین ۱ تا ۶۰۰ دقیقه، یا خالی';
    if (tries === null || tries < 1 || tries > 20) b.maxAttempts = 'بین ۱ تا ۲۰';
    if (f.questionsPerAttempt.trim() && (per === null || per < 1)) b.questionsPerAttempt = 'عدد مثبت، یا خالی';
    setBad(b);
    if (Object.keys(b).length) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/courses/${course.id}/exam`, {
        method: 'PUT',
        json: {
          titleFa: f.titleFa.trim(),
          titleEn: exam?.titleEn ?? null,
          instructionsFa: f.instructionsFa.trim() || null,
          instructionsEn: exam?.instructionsEn ?? null,
          passingScore: pass,
          timeLimitMinutes: time,
          maxAttempts: tries,
          questionsPerAttempt: per,
          shuffleOptions: f.shuffleOptions,
          isActive: f.isActive,
        },
      });
      toast.ok(exam ? 'تنظیمات آزمون ذخیره شد' : 'آزمون ساخته شد؛ حالا سؤال‌ها رو اضافه کن');
      await onSaved();
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  const numField = (k: 'passingScore' | 'timeLimitMinutes' | 'maxAttempts' | 'questionsPerAttempt', label: string, hint?: string) => (
    <Field label={label} hint={hint} error={bad[k]}>
      {({ id, describedBy, invalid }) => (
        <Input id={id} inputMode="numeric" ltr aria-describedby={describedBy} invalid={invalid} value={f[k]} maxLength={4} onChange={(e) => set(k, e.target.value)} />
      )}
    </Field>
  );
  return (
    <form className={styles.form} onSubmit={save} noValidate>
      <Field label="عنوان آزمون" required error={bad.titleFa}>
        {({ id, invalid }) => <Input id={id} invalid={invalid} value={f.titleFa} maxLength={300} onChange={(e) => set('titleFa', e.target.value)} />}
      </Field>
      <Field label="توضیح قبل از شروع" hint="مثلاً منابع مجاز یا نکته‌های آزمون؛ اختیاری">
        {({ id, describedBy }) => (
          <Textarea id={id} rows={3} maxLength={5000} aria-describedby={describedBy} value={f.instructionsFa} onChange={(e) => set('instructionsFa', e.target.value)} />
        )}
      </Field>
      <div className={styles.four}>
        {numField('passingScore', 'نمرهٔ قبولی (٪)')}
        {numField('maxAttempts', 'دفعات مجاز', 'بیشتر کردنش به کسی که جواب‌ها رو دیده فرصت تازه نمی‌ده')}
        {numField('timeLimitMinutes', 'زمان (دقیقه)', 'خالی = بدون محدودیت')}
        {numField('questionsPerAttempt', 'سؤال هر آزمون', 'خالی = همه؛ وگرنه تصادفی از بانک')}
      </div>
      <Checkbox checked={f.shuffleOptions} onChange={(v) => set('shuffleOptions', v)}>
        ترتیب گزینه‌ها برای هر دانشجو به‌هم بریزه
      </Checkbox>
      <Checkbox checked={f.isActive} onChange={(v) => set('isActive', v)}>
        آزمون فعاله و دانشجوها می‌تونن شرکت کنن
      </Checkbox>
      <div className={styles.foot}>
        <FormError>{err}</FormError>
        <Button type="submit" loading={busy}>
          <Icon name="check" size={16} />
          {exam ? 'ذخیرهٔ تنظیمات' : 'ساخت آزمون'}
        </Button>
      </div>
    </form>
  );
}

/* ───────────────────────────── one question ───────────────────────────── */

interface Opt {
  key: string;
  id?: string;
  bodyFa: string;
  bodyEn: string | null;
  isCorrect: boolean;
}

function QuestionEditor({
  examId,
  question,
  number,
  onSaved,
  onDeleted,
}: {
  examId: string;
  question: ExamQuestion | null;
  number: number;
  onSaved: (id: string) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const toast = useToast();
  const image = useRef<HTMLInputElement>(null);
  const locked = (question?._count.examAnswers ?? 0) > 0; // answered before: options can be reworded, not added or removed
  const [body, setBody] = useState(question?.bodyFa ?? '');
  const [explain, setExplain] = useState(question?.explanationFa ?? '');
  const [points, setPoints] = useState(String(question?.points ?? 1));
  const [img, setImg] = useState<string | null>(question?.imageUrl ?? null);
  const [opts, setOpts] = useState<Opt[]>(() =>
    question
      ? question.examOptions.map((o) => ({ key: `e${o.id}`, id: o.id, bodyFa: o.bodyFa, bodyEn: o.bodyEn, isCorrect: o.isCorrect }))
      : [0, 1, 2, 3].map((i) => ({ key: key(), bodyFa: '', bodyEn: null, isCorrect: i === 0 })),
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const touch = () => (setDirty(true), setErr(null));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const sendImage = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('تصویر فقط JPG، PNG یا WebP');
    if (file.size > 10 * 1024 * 1024) return toast.error('حجم تصویر حداکثر ۱۰ مگابایت');
    setImgBusy(true);
    try {
      setImg((await upload<{ url: string }>('/admin/uploads/image', file)).url);
      touch();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setImgBusy(false);
      if (image.current) image.current.value = '';
    }
  };

  const save = async () => {
    const p = num(points);
    if (body.trim().length < 3) return setErr('متن سؤال حداقل ۳ حرف باشه.');
    if (opts.some((o) => !o.bodyFa.trim())) return setErr('متن همهٔ گزینه‌ها رو بنویس یا گزینهٔ خالی رو حذف کن.');
    if (opts.length < 2) return setErr('حداقل دو گزینه لازمه.');
    if (opts.filter((o) => o.isCorrect).length !== 1) return setErr('گزینهٔ درست رو علامت بزن.');
    if (p === null || p < 1 || p > 100) return setErr('نمرهٔ سؤال عددی بین ۱ تا ۱۰۰ باشه.');
    setBusy(true);
    try {
      const json = {
        bodyFa: body.trim(),
        bodyEn: question?.bodyEn ?? null,
        explanationFa: explain.trim() || null,
        explanationEn: question?.explanationEn ?? null,
        imageUrl: img,
        points: p,
        options: opts.map((o) => ({ ...(o.id ? { id: o.id } : {}), bodyFa: o.bodyFa.trim(), bodyEn: o.bodyEn, isCorrect: o.isCorrect })),
      };
      const saved = question
        ? await api<{ id: string }>(`/admin/questions/${question.id}`, { method: 'PUT', json })
        : await api<{ id: string }>(`/admin/exams/${examId}/questions`, { json });
      setDirty(false);
      toast.ok(question ? 'سؤال ذخیره شد' : 'سؤال اضافه شد');
      await onSaved(saved.id);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!question) return;
    setBusy(true);
    try {
      await api(`/admin/questions/${question.id}`, { method: 'DELETE' });
      setDirty(false);
      setConfirm(false);
      toast.ok('سؤال حذف شد');
      await onDeleted();
    } catch (e) {
      setConfirm(false);
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const r = question ? rate(question) : null;
  return (
    <section className={styles.box} aria-labelledby="q-t">
      <div className={styles.qHead}>
        <h2 id="q-t">{question ? `ویرایش سؤال ${faDigits(number)}` : 'سؤال جدید'}</h2>
        <div className={styles.points}>
          <label htmlFor="q-points">نمره</label>
          <Input id="q-points" inputMode="numeric" ltr value={points} maxLength={3} onChange={(e) => (setPoints(e.target.value), touch())} />
        </div>
      </div>
      {question && r !== null && (
        <p className={styles.small}>
          {faDigits(question.stats.answered)} بار جواب داده شده؛ {faDigits(r)}٪ درست.
        </p>
      )}
      <Field label="متن سؤال" required>
        {({ id }) => <Textarea id={id} rows={3} maxLength={5000} value={body} onChange={(e) => (setBody(e.target.value), touch())} />}
      </Field>
      <div className={styles.imgRow}>
        <div className={styles.imgBox}>
          {img ? (
            <img src={img} alt="تصویر سؤال" />
          ) : (
            <span>
              <Icon name="image" size={20} />
              بدون تصویر
            </span>
          )}
        </div>
        <span className={styles.imgActions}>
          <Button variant="secondary" size="sm" onClick={() => image.current?.click()} loading={imgBusy}>
            <Icon name="image" size={14} />
            {img ? 'تغییر تصویر' : 'افزودن تصویر'}
          </Button>
          {img && (
            <Button variant="ghost" size="sm" onClick={() => (setImg(null), touch())}>
              حذف تصویر
            </Button>
          )}
          <input
            ref={image}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            aria-label="تصویر سؤال"
            onChange={(e) => e.target.files?.[0] && void sendImage(e.target.files[0])}
          />
        </span>
      </div>

      <fieldset className={styles.opts}>
        <legend>گزینه‌ها (گزینهٔ درست رو علامت بزن)</legend>
        {locked && (
          <p className={styles.small}>
            <Icon name="lock" size={14} />
            دانشجوها به این سؤال جواب دادن؛ متن و گزینهٔ درست قابل تغییره ولی گزینه اضافه یا حذف نمی‌شه.
          </p>
        )}
        {opts.map((o, i) => (
          <div key={o.key} className={`${styles.opt} ${o.isCorrect ? styles.right : ''}`}>
            <input
              type="radio"
              name="correct"
              checked={o.isCorrect}
              aria-label={`گزینهٔ ${faDigits(i + 1)} درسته`}
              onChange={() => (setOpts((x) => x.map((y) => ({ ...y, isCorrect: y.key === o.key }))), touch())}
            />
            <Input
              value={o.bodyFa}
              maxLength={2000}
              aria-label={`متن گزینهٔ ${faDigits(i + 1)}`}
              placeholder={`گزینهٔ ${faDigits(i + 1)}`}
              onChange={(e) => (setOpts((x) => x.map((y) => (y.key === o.key ? { ...y, bodyFa: e.target.value } : y))), touch())}
            />
            {!locked && (
              <button
                type="button"
                className={styles.del}
                aria-label={`حذف گزینهٔ ${faDigits(i + 1)}`}
                disabled={opts.length <= 2}
                onClick={() => {
                  setOpts((x) => {
                    const next = x.filter((y) => y.key !== o.key);
                    return o.isCorrect && next.length ? next.map((y, j) => ({ ...y, isCorrect: j === 0 })) : next;
                  });
                  touch();
                }}
              >
                <Icon name="x" size={16} />
              </button>
            )}
          </div>
        ))}
        {!locked && opts.length < 10 && (
          <Button
            variant="secondary"
            size="sm"
            className={styles.addOpt}
            onClick={() => (setOpts((x) => [...x, { key: key(), bodyFa: '', bodyEn: null, isCorrect: false }]), touch())}
          >
            <Icon name="layers" size={14} />
            افزودن گزینه
          </Button>
        )}
      </fieldset>

      <Field label="توضیح جواب" hint="بعد از تحویل آزمون به دانشجو نشون داده می‌شه؛ اختیاری">
        {({ id, describedBy }) => (
          <Textarea id={id} rows={3} maxLength={5000} aria-describedby={describedBy} value={explain} onChange={(e) => (setExplain(e.target.value), touch())} />
        )}
      </Field>
      <div className={styles.foot}>
        <FormError>{err}</FormError>
        {question && (
          <Button variant="ghost" onClick={() => setConfirm(true)} disabled={busy}>
            <Icon name="x" size={15} />
            حذف سؤال
          </Button>
        )}
        <Button onClick={save} loading={busy && !confirm} disabled={busy || (!!question && !dirty)}>
          <Icon name="check" size={16} />
          {question ? 'ذخیره' : 'افزودن سؤال'}
        </Button>
      </div>
      {confirm && (
        <Modal
          open
          busy={busy}
          onClose={() => setConfirm(false)}
          title="این سؤال حذف بشه؟"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
                برگشت
              </Button>
              <Button variant="danger" onClick={remove} loading={busy}>
                حذف
              </Button>
            </>
          }
        >
          <p>سؤالی که توی آزمون‌های قبلی اومده حذف نمی‌شه؛ اگه نمی‌خوای دیگه بیاد، متنش رو اصلاح کن.</p>
        </Modal>
      )}
    </section>
  );
}
