'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, type AdminCourse, type AdminExam } from '@/lib/teaching';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill } from '@/components/ui/Pill';
import styles from './CourseEditor.module.css';
import { useApi } from '@/lib/query';

export function Status({ course, editable, readyCount, reload }: { course: AdminCourse; editable: boolean; readyCount: number; reload: () => Promise<void> }) {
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
          <p>ادمین انجمن دوره رو می‌بینه، قیمت رو تعیین می‌کنه و منتشرش می‌کنه یا برای اصلاح برمی‌گردونه. تا اون موقع هم می‌تونی ویرایشش کنی.</p>
        </Modal>
      )}
    </section>
  );
}

export function ExamBox({ courseId }: { courseId: string }) {
  const exam = useApi<AdminExam | null>(`/admin/courses/${courseId}/exam`).data; // a failure just hides the box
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
