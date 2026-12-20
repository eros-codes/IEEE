'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import type { ExamAttempt, LearnData } from '@/lib/content-types';
import { courseHref, learnHref } from '@/lib/courses';
import { faDigits } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Loading } from '@/components/ui/Spinner';
import styles from './Exam.module.css';
import { useAdopt, useApi } from '@/lib/query';

const LETTERS = ['الف', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ی'];

/**
 * The final exam: an intro, then one question at a time with every pick saved right away, a timer when the exam
 * has one (the server grades whatever was saved when it runs out), and the result with the right answers.
 */
export function Exam({ slug }: { slug: string }) {
  const infoQ = useApi<LearnData>(`/me/courses/${encodeURIComponent(slug)}`);
  const info = infoQ.data;
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [startErr, setStartErr] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // on arrival, open the attempt in progress (or the passed one); later, start / submit decide what's shown
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  useAdopt(info, (d) => {
    if (openId === undefined) setOpenId((d.exam?.attempts.find((a) => !a.submittedAt) ?? d.exam?.attempts.find((a) => a.passed))?.id ?? null);
  });
  const opened = useApi<ExamAttempt>(openId ? `/me/exam-attempts/${openId}` : null, { manual: true });
  useAdopt(opened.data, setAttempt);
  const failed = infoQ.failed ?? opened.failed ?? startErr;

  const start = async () => {
    setStarting(true);
    setStartErr(null);
    try {
      setAttempt(await api<ExamAttempt>(`/me/courses/${encodeURIComponent(slug)}/exam/attempts`, { method: 'POST' }));
    } catch (e) {
      setStartErr(errorText(e));
    } finally {
      setStarting(false);
    }
  };

  const crumbs = <Breadcrumb items={[{ href: '/account/courses', label: 'دوره‌های من' }, { href: learnHref(slug), label: info?.course.titleFa ?? 'دوره' }, { label: 'آزمون' }]} />;

  if (failed && !info)
    return (
      <div className={`wrap ${styles.page}`}>
        {crumbs}
        <FormError>{failed}</FormError>
        <ButtonLink href={courseHref(slug)} variant="secondary">
          صفحهٔ دوره
        </ButtonLink>
      </div>
    );
  // wait for the attempt to open too, so the intro doesn't flash before it
  if (!info || openId === undefined || (openId && !attempt && !opened.failed)) return <Loading />;
  const exam = info.exam;

  return (
    <div className={`wrap ${styles.page}`}>
      {crumbs}
      <h1 className={styles.h1}>{exam?.titleFa ?? 'آزمون پایانی'}</h1>
      {!exam ? (
        <p>این دوره آزمون ندارد.</p>
      ) : attempt && !attempt.submittedAt ? (
        <Taking
          key={attempt.id}
          attempt={attempt}
          courseTitle={info.course.titleFa}
          maxAttempts={exam.maxAttempts}
          onDone={(a) => {
            setAttempt(a);
            void infoQ.reload(); // attempts left, passed: the course as the server now sees it
          }}
        />
      ) : attempt ? (
        <Result attempt={attempt} info={info} onRetry={start} retrying={starting} slug={slug} />
      ) : (
        <section className={styles.intro}>
          {exam.instructionsFa && <p className={styles.lead}>{exam.instructionsFa}</p>}
          <ul className={styles.facts}>
            <li>
              <Icon name="check" size={17} />
              قبولی با {faDigits(exam.passingScore)}٪ یا بیشتر
            </li>
            <li>
              <Icon name="clock" size={17} />
              {exam.timeLimitMinutes ? `${faDigits(exam.timeLimitMinutes)} دقیقه فرصت دارید؛ پس از پایان زمان، پاسخ‌های ذخیره‌شده تصحیح می‌شود` : 'محدودیت زمانی ندارد'}
            </li>
            <li>
              <Icon name="refresh" size={17} />
              {faDigits(exam.attemptsLeft)} فرصت از {faDigits(exam.maxAttempts)} باقی مانده است
            </li>
            <li>
              <Icon name="file" size={17} />
              پاسخ‌ها به‌طور خودکار ذخیره می‌شوند؛ اگر صفحه بسته شد، از همان‌جا ادامه می‌دهید
            </li>
          </ul>
          {exam.attempts.length > 0 && <p className={styles.prev}>نمرهٔ آخرین تلاش: {faDigits(exam.attempts[exam.attempts.length - 1].scorePercent ?? 0)}٪</p>}
          <FormError>{failed}</FormError>
          {exam.canStart ? (
            <Button size="lg" onClick={start} loading={starting}>
              شروع آزمون
            </Button>
          ) : (
            <p className={styles.locked}>
              <Icon name="lock" size={18} />
              {!info.enrollment.videosCompletedAt
                ? 'آزمون پس از مشاهدهٔ همهٔ درس‌ها فعال می‌شود.'
                : exam.attempts.some((a) => a.passed)
                  ? 'در این آزمون قبول شده‌اید.'
                  : exam.attempts.length < exam.maxAttempts
                    ? 'پاسخ‌های درست این آزمون را دیده‌اید، از این رو فرصت تازه‌ای ندارید.'
                    : 'فرصت‌های آزمون به پایان رسیده است؛ برای فرصت دوباره با انجمن تماس بگیرید.'}
            </p>
          )}
          <Link href={learnHref(slug)} className={styles.back}>
            بازگشت به درس‌ها
          </Link>
        </section>
      )}
    </div>
  );
}

function Taking({ attempt, courseTitle, maxAttempts, onDone }: { attempt: ExamAttempt; courseTitle: string; maxAttempts: number; onDone: (a: ExamAttempt) => void }) {
  const toast = useToast();
  const [picks, setPicks] = useState<Record<string, string | null>>(() => Object.fromEntries(attempt.questions.map((q) => [q.id, q.selected])));
  const [i, setI] = useState(() =>
    Math.max(
      0,
      attempt.questions.findIndex((q) => !q.selected),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const autoSent = useRef(false);
  const q = attempt.questions[i];
  const unanswered = attempt.questions.filter((x) => !picks[x.id]).length;

  const submit = useCallback(async () => {
    setSubmitting(true);
    try {
      onDone(await api<ExamAttempt>(`/me/exam-attempts/${attempt.id}/submit`, { method: 'POST' }));
    } catch (e) {
      toast.error(errorText(e));
      setSubmitting(false);
    }
  }, [attempt.id, onDone, toast]);

  useEffect(() => {
    if (!attempt.deadlineAt) return;
    const end = new Date(attempt.deadlineAt).getTime();
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !autoSent.current) {
        autoSent.current = true;
        toast.show('زمان آزمون به پایان رسید؛ پاسخ‌ها ثبت شد');
        void submit();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [attempt.deadlineAt, submit, toast]);

  const pick = async (optionId: string) => {
    const before = picks[q.id];
    setPicks((p) => ({ ...p, [q.id]: optionId }));
    setSaving(true);
    try {
      await api(`/me/exam-attempts/${attempt.id}/answers`, { method: 'PUT', json: { answers: [{ questionId: q.id, optionId }] } });
    } catch (e) {
      setPicks((p) => ({ ...p, [q.id]: before }));
      toast.error(errorText(e));
      // the time ran out (or another tab submitted): show the graded result
      if (e instanceof ApiError && (e.code === 'time_up' || e.code === 'attempt_submitted')) void submit();
    } finally {
      setSaving(false);
    }
  };

  const mmss = (s: number) => faDigits(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);

  return (
    <>
      <div className={styles.status}>
        <div>
          <span>آزمون پایانی</span>
          <strong>{courseTitle}</strong>
        </div>
        <span className={styles.meta}>
          تلاش {faDigits(attempt.attemptNumber)} از {faDigits(maxAttempts)}، قبولی: {faDigits(attempt.passingScore)}٪
        </span>
        {left !== null && (
          <span className={`${styles.timer} ${left < 60 ? styles.hurry : ''}`} role="timer" aria-label="زمان باقی‌مانده">
            {mmss(left)}
          </span>
        )}
      </div>

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby={`q-${q.id}`}>
          <div className={styles.qHead}>
            <span className={styles.points}>
              سؤال {faDigits(i + 1)} از {faDigits(attempt.questions.length)}، {faDigits(q.points)} نمره
            </span>
            <span className={styles.saved} aria-live="polite">
              {saving ? 'در حال ذخیره…' : picks[q.id] ? 'ذخیره شد' : ''}
            </span>
          </div>
          <h2 id={`q-${q.id}`} className={styles.question}>
            {q.bodyFa}
          </h2>
          {q.imageUrl && <img src={q.imageUrl} alt="تصویر سؤال" className={styles.qImg} />}
          <div role="radiogroup" aria-labelledby={`q-${q.id}`} className={styles.options}>
            {q.options.map((o, k) => (
              <label key={o.id} className={`${styles.option} ${picks[q.id] === o.id ? styles.picked : ''}`}>
                <input type="radio" name={`q-${q.id}`} value={o.id} checked={picks[q.id] === o.id} onChange={() => void pick(o.id)} disabled={submitting} />
                <span className={styles.letter}>{LETTERS[k]}</span>
                <span>{o.bodyFa}</span>
              </label>
            ))}
          </div>
          <div className={styles.qNav}>
            <Button variant="secondary" onClick={() => setI(i - 1)} disabled={i === 0}>
              سؤال قبلی
            </Button>
            {i < attempt.questions.length - 1 ? <Button onClick={() => setI(i + 1)}>سؤال بعدی</Button> : <Button onClick={() => setConfirm(true)}>ثبت نهایی</Button>}
          </div>
        </section>

        <aside className={styles.side} aria-label="فهرست سؤال‌ها">
          <h2>سؤال‌ها</h2>
          <ol className={styles.map}>
            {attempt.questions.map((x, k) => (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => setI(k)}
                  className={k === i ? styles.mapCur : picks[x.id] ? styles.mapDone : undefined}
                  aria-current={k === i ? 'step' : undefined}
                  aria-label={`سؤال ${faDigits(k + 1)}${picks[x.id] ? ' (پاسخ داده‌شده)' : ''}`}
                >
                  {faDigits(k + 1)}
                </button>
              </li>
            ))}
          </ol>
          <p className={styles.legend}>
            <i className={styles.lgDone} /> پاسخ داده‌شده <i className={styles.lgCur} /> سؤال فعلی
          </p>
          <Button variant="secondary" full onClick={() => setConfirm(true)}>
            ثبت نهایی آزمون
          </Button>
        </aside>
      </div>

      {confirm && (
        <Modal
          open
          onClose={() => setConfirm(false)}
          busy={submitting}
          title="ثبت نهایی آزمون؟"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)} disabled={submitting}>
                برگشت به سؤال‌ها
              </Button>
              <Button onClick={submit} loading={submitting}>
                ثبت نهایی
              </Button>
            </>
          }
        >
          <p>
            {unanswered ? `${faDigits(unanswered)} سؤال بی‌پاسخ مانده است. ` : 'به همهٔ سؤال‌ها پاسخ داده‌اید. '}
            پس از ثبت نهایی، امکان تغییر پاسخ‌ها وجود ندارد.
          </p>
        </Modal>
      )}
    </>
  );
}

function Result({ attempt, info, onRetry, retrying, slug }: { attempt: ExamAttempt; info: LearnData; onRetry: () => void; retrying: boolean; slug: string }) {
  const passed = !!attempt.passed;
  const left = info.exam?.attemptsLeft ?? 0;
  return (
    <>
      <section className={`${styles.result} ${passed ? styles.ok : styles.bad}`} aria-live="polite">
        <span className={styles.score}>{faDigits(attempt.scorePercent ?? 0)}٪</span>
        <div>
          <h2>{passed ? 'قبول شدید!' : 'این بار قبول نشدید'}</h2>
          <p>
            {passed
              ? info.certificate
                ? 'گواهی دوره صادر شد.'
                : info.course.hasCertificate
                  ? 'گواهی شما تا چند لحظهٔ دیگر صادر می‌شود.'
                  : 'دوره را به پایان رسانده‌اید.'
              : `برای قبولی ${faDigits(attempt.passingScore)}٪ لازم است. ${left ? `${faDigits(left)} فرصت دیگر دارید؛ درس‌ها را مرور کنید و دوباره تلاش کنید.` : 'فرصت‌های شما به پایان رسیده است.'}`}
          </p>
          <div className={styles.actions}>
            {passed && info.certificate && (
              <ButtonLink href={`/certificates/${info.certificate.code}`}>
                <Icon name="award" size={17} />
                دیدن گواهی
              </ButtonLink>
            )}
            {!passed && left > 0 && (
              <Button onClick={onRetry} loading={retrying}>
                تلاش دوباره
              </Button>
            )}
            <ButtonLink href={learnHref(slug)} variant="secondary">
              بازگشت به درس‌ها
            </ButtonLink>
          </div>
        </div>
      </section>

      {attempt.reviewAvailable ? <Review attempt={attempt} /> : <p className={styles.reviewNote}>پاسخ‌های درست پس از قبولی یا پس از آخرین فرصت نمایش داده می‌شوند.</p>}
    </>
  );
}

/** The answer key of a finished exam (only sent by the API once the student passed or used every attempt). */
function Review({ attempt }: { attempt: ExamAttempt }) {
  return (
    <>
      <h2 className={styles.reviewTitle}>مرور پاسخ‌ها</h2>
      <ol className={styles.review}>
        {attempt.questions.map((q, k) => {
          const right = q.options.find((o) => o.isCorrect);
          const ok = !!right && q.selected === right.id;
          return (
            <li key={q.id} className={ok ? styles.rOk : styles.rBad}>
              <div className={styles.rHead}>
                <span>سؤال {faDigits(k + 1)}</span>
                <span>{ok ? 'درست' : q.selected ? 'نادرست' : 'بی‌پاسخ'}</span>
              </div>
              <p className={styles.rQ}>{q.bodyFa}</p>
              <ul>
                {q.options.map((o) => (
                  <li key={o.id} className={o.isCorrect ? styles.oRight : q.selected === o.id ? styles.oWrong : undefined}>
                    <span className={styles.mark} aria-hidden>
                      {o.isCorrect ? <Icon name="check" size={14} /> : q.selected === o.id ? <Icon name="close" size={14} /> : null}
                    </span>
                    <span className={styles.oText}>{o.bodyFa}</span>
                    {q.selected === o.id && <span className={styles.mine}>پاسخ شما</span>}
                    {o.isCorrect && <span className="sr-only">(گزینهٔ درست)</span>}
                  </li>
                ))}
              </ul>
              {q.explanationFa && <p className={styles.why}>{q.explanationFa}</p>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
