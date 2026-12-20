'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { MyCourse } from '@/lib/content-types';
import { courseHref, learnHref } from '@/lib/courses';
import { faDigits, formatJalali, toman } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { ProgressRing } from '@/components/courses/ProgressRing';
import { PageHead } from './AccountShell';
import styles from './MyCourses.module.css';
import { useApi } from '@/lib/query';

/** «دوره‌های من»: each course with its progress and the one next step (continue, exam, certificate, pay). */
export function MyCourses() {
  const { data: list, failed, reload: load } = useApi<MyCourse[]>('/me/courses');

  return (
    <>
      <PageHead title="دوره‌های من" />
      {failed ? (
        <div className={styles.empty}>
          <p>{failed}</p>
          <Button variant="secondary" onClick={load}>
            تلاش دوباره
          </Button>
        </div>
      ) : !list ? (
        <Loading />
      ) : list.length === 0 ? (
        <div className={styles.empty}>
          <Icon name="book" size={30} />
          <h2>هنوز دوره‌ای ندارید</h2>
          <p>دوره‌های ویدیویی انجمن را هر زمان که بخواهید ببینید؛ همراه با گواهی پایان دوره.</p>
          <ButtonLink href="/courses" variant="secondary">
            دیدن دوره‌ها
          </ButtonLink>
        </div>
      ) : (
        <>
          <ul className={styles.list}>
            {list.map((m) => (
              <li key={m.id}>
                <Row m={m} onChange={load} />
              </li>
            ))}
          </ul>
          <div className={styles.more}>
            <span>به دنبال دورهٔ بعدی هستید؟</span>
            <ButtonLink href="/courses" variant="secondary">
              مشاهدهٔ همهٔ دوره‌ها
            </ButtonLink>
          </div>
        </>
      )}
    </>
  );
}

function Row({ m, onChange }: { m: MyCourse; onChange: () => void }) {
  const toast = useToast();
  const [paying, setPaying] = useState(false);
  const slug = m.course.slug;
  const pending = m.status === 'pending_payment';
  // bought before it was published: nothing to watch yet
  const early = m.course.status !== 'published' && m.course.status !== 'archived';
  const watched = !!m.videosCompletedAt || (m.lessonsTotal > 0 && m.lessonsDone >= m.lessonsTotal);
  const href = pending || early ? courseHref(slug) : learnHref(slug, m.nextLesson?.id);

  const pay = async () => {
    setPaying(true);
    try {
      const r = await api<{ payUrl: string }>(`/me/enrollments/${m.id}/pay`, { method: 'POST' });
      window.location.assign(r.payUrl);
    } catch (e) {
      toast.error(errorText(e));
      setPaying(false);
      onChange();
    }
  };

  let note: string;
  let action: React.ReactNode;
  if (pending) {
    note = `در انتظار پرداخت، ${toman(m.amount)}`;
    action = (
      <Button onClick={pay} loading={paying}>
        پرداخت و شروع
      </Button>
    );
  } else if (early) {
    note = m.refundRequestedAt
      ? 'پیش‌خرید؛ درخواست بازپرداخت شما ثبت شده است'
      : `پیش‌خرید، ${m.course.startsOn ? `در ${formatJalali(m.course.startsOn)} منتشر می‌شود` : 'به‌زودی منتشر می‌شود'}؛ در روز انتشار پیامک دریافت می‌کنید`;
    action = (
      <ButtonLink href={href} variant="secondary">
        صفحهٔ دوره
      </ButtonLink>
    );
  } else if (m.certificate) {
    note = 'به پایان رسیده؛ گواهی صادر شد';
    action = (
      <ButtonLink href={`/certificates/${m.certificate.code}`} variant="secondary">
        <Icon name="award" size={17} />
        دیدن گواهی
      </ButtonLink>
    );
  } else if (!watched) {
    note = m.nextLesson
      ? `درس بعدی: ${m.nextLesson.titleFa}، ${faDigits(m.lessonsDone)} از ${faDigits(m.lessonsTotal)} درس`
      : `${faDigits(m.lessonsDone)} از ${faDigits(m.lessonsTotal)} درس`;
    action = <ButtonLink href={href}>{m.lessonsDone ? 'ادامهٔ یادگیری' : 'شروع دوره'}</ButtonLink>;
  } else if (m.exam && !m.exam.passed && (m.exam.open || m.exam.attemptsLeft > 0)) {
    note = m.exam.open ? 'همهٔ درس‌ها دیده شد؛ آزمون شما نیمه‌کاره مانده است' : `همهٔ درس‌ها دیده شد، آزمون پایانی باز است (${faDigits(m.exam.attemptsLeft)} فرصت)`;
    action = <ButtonLink href={`/courses/${encodeURIComponent(slug)}/exam`}>{m.exam.open ? 'ادامهٔ آزمون' : 'شرکت در آزمون'}</ButtonLink>;
  } else {
    note =
      m.exam && !m.exam.passed
        ? 'همهٔ درس‌ها دیده شد؛ فرصت‌های آزمون به پایان رسیده است'
        : m.course.hasCertificate && m.exam?.passed
          ? 'به پایان رسیده؛ گواهی در حال صدور است'
          : 'دوره به پایان رسیده است';
    action = (
      <ButtonLink href={learnHref(slug)} variant="secondary">
        مرور دوره
      </ButtonLink>
    );
  }

  return (
    <article className={styles.row}>
      <Link href={href} className={styles.thumb} tabIndex={-1} aria-hidden="true">
        <Cover src={m.course.coverUrl} label="" />
        <Icon name="play" size={22} />
      </Link>
      <div className={styles.body}>
        <h2 className={styles.title}>
          <Link href={href}>{m.course.titleFa}</Link>
          {pending && <Pill tone="copper">پرداخت نشده</Pill>}
          {early && !pending && <Pill tone="copper">پیش‌خرید</Pill>}
        </h2>
        <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.progressPercent} aria-label="پیشرفت دوره">
          <i style={{ width: `${m.progressPercent}%` }} />
        </div>
        <p className={styles.note}>{note}</p>
      </div>
      {!pending && !early && <ProgressRing value={m.progressPercent} size={52} />}
      <div className={styles.action}>{action}</div>
    </article>
  );
}
