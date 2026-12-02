'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorText } from '@/lib/api';
import { faDigits, timeAgo } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, type TeachCourse, type Teaching } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import t from './teach.module.css';
import styles from './TeachDashboard.module.css';

export function useTeaching() {
  const [data, setData] = useState<Teaching | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await api<Teaching>('/me/teaching'));
      setFailed(null);
    } catch (e) {
      setFailed(errorText(e));
    }
  }, []);
  useEffect(() => void load(), [load]);
  return { data, failed, load };
}

export function Failed({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div className={t.empty} role="alert">
      <p>{text}</p>
      <Button variant="secondary" onClick={retry}>
        تلاش دوباره
      </Button>
    </div>
  );
}

const pct = (n: number) => `${faDigits(n)}٪`;

/** «پیشخوان مدرس»: totals over all my courses, each course with its next step, and who has been watching lately. */
export function TeachDashboard() {
  const { user } = useAuth();
  const { data, failed, load } = useTeaching();
  if (failed) return <Failed text={failed} retry={load} />;
  if (!data) return <Loading />;

  const cs = data.courses;
  const students = cs.reduce((s, c) => s + c.students, 0);
  const fresh = cs.reduce((s, c) => s + c.newStudents, 0);
  const avg = students ? Math.round(cs.reduce((s, c) => s + c.avgProgress * c.students, 0) / students) : 0;
  const passed = cs.reduce((s, c) => s + c.passed, 0);
  const certs = cs.reduce((s, c) => s + c.certificates, 0);
  const inReview = cs.filter((c) => c.status === 'in_review').length;
  const stats: { icon: IconName; label: string; value: string; sub?: string; warn?: boolean }[] = [
    { icon: 'users', label: 'دانشجوی دوره‌های من', value: faDigits(students), sub: fresh ? `+${faDigits(fresh)} در این هفته` : undefined },
    { icon: 'book', label: 'میانگین پیشرفت', value: pct(avg) },
    { icon: 'award', label: 'قبولی در آزمون پایانی', value: students ? pct(Math.round((passed * 100) / students)) : '—', sub: certs ? `${faDigits(certs)} گواهی صادر شد` : undefined },
    { icon: 'layers', label: 'دوره', value: faDigits(cs.length), sub: inReview ? `${faDigits(inReview)} منتظر بررسی ادمین` : undefined, warn: !!inReview },
  ];

  return (
    <>
      <PageHead title={`سلام ${user?.firstNameFa ?? ''}، خوش اومدی`} />
      {!data.speaker && (
        <div className={t.note} role="status">
          <Icon name="alert" size={18} />
          <span>پروفایل مدرس تو هنوز ساخته نشده؛ تا ادمین اون رو به حسابت وصل نکنه، نمی‌تونی دوره بسازی یا درآمد ببینی.</span>
        </div>
      )}
      <div className={t.stats}>
        {stats.map((s) => (
          <div key={s.label} className={t.stat}>
            <span className={t.statHead}>
              {s.label}
              <Icon name={s.icon} size={18} />
            </span>
            <strong>{s.value}</strong>
            {s.sub && <small className={s.warn ? t.warn : undefined}>{s.sub}</small>}
          </div>
        ))}
      </div>
      <div className={t.note}>
        <Icon name="shield" size={18} />
        <span>قیمت، تخفیف و انتشار نهایی دوره با ادمین شاخه‌ست. تو محتوا، ویدیوها و سؤال‌های آزمون رو مدیریت می‌کنی و برای بررسی می‌فرستی.</span>
      </div>

      <section aria-labelledby="my-courses">
        <div className={t.sectionHead}>
          <h2 id="my-courses">دوره‌های من</h2>
          <Link href="/teach/courses">همهٔ دوره‌ها</Link>
        </div>
        {cs.length === 0 ? (
          <div className={t.empty} style={{ marginTop: 14 }}>
            <Icon name="book" size={28} />
            <h2>هنوز دوره‌ای نداری</h2>
            <p>اولین دوره‌ات رو بساز؛ بعد از آپلود ویدیوها برای بررسی می‌فرستیش.</p>
            <ButtonLink href="/teach/courses?new=1">ساخت دورهٔ جدید</ButtonLink>
          </div>
        ) : (
          <ul className={styles.cards}>
            {cs.slice(0, 6).map((c) => (
              <li key={c.id}>
                <CourseCard c={c} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.recent.length > 0 && (
        <section aria-labelledby="recent-t">
          <div className={t.sectionHead}>
            <h2 id="recent-t">فعالیت دانشجوها</h2>
            <Link href="/teach/students">همهٔ دانشجوها</Link>
          </div>
          <div className={t.tableWrap} style={{ marginTop: 14 }}>
            <table className={t.table}>
              <thead>
                <tr>
                  <th scope="col">دانشجو</th>
                  <th scope="col">دوره</th>
                  <th scope="col">پیشرفت</th>
                  <th scope="col">آخرین فعالیت</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.enrollmentId}>
                    <td>
                      <span className={t.person}>
                        {r.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.avatarUrl} alt="" />
                        ) : (
                          <span aria-hidden="true">{r.name.slice(0, 1)}</span>
                        )}
                        {r.name}
                      </span>
                    </td>
                    <td>{r.course.titleFa}</td>
                    <td>
                      <Progress value={r.progressPercent} />
                    </td>
                    <td>{timeAgo(r.lastActivityAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <span className={t.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label="پیشرفت">
      <span>
        <i style={{ width: `${value}%` }} />
      </span>
      <b>{pct(value)}</b>
    </span>
  );
}

function CourseCard({ c }: { c: TeachCourse }) {
  const edit = `/teach/courses/${c.id}`;
  return (
    <article className={styles.card}>
      <div className={styles.media}>
        <Cover src={c.coverUrl} label="" className={styles.cover} />
        <Pill tone={STATUS_TONE[c.status]} className={styles.status}>
          {STATUS_LABEL[c.status]}
        </Pill>
      </div>
      <div className={styles.body}>
        <h3>
          <Link href={edit}>{c.titleFa}</Link>
        </h3>
        <p className={styles.facts}>
          <span>
            <Icon name="users" size={15} />
            {faDigits(c.students)} دانشجو
          </span>
          <span>
            <Icon name="layers" size={15} />
            {faDigits(c.lessons)} درس
            {c.readyLessons < c.lessons && ` (${faDigits(c.lessons - c.readyLessons)} بدون ویدیو)`}
          </span>
        </p>
        {c.status === 'changes_requested' && c.reviewNote && (
          <p className={styles.review} role="note">
            یادداشت ادمین: «{c.reviewNote}»
          </p>
        )}
        {c.status === 'in_review' && c.submittedAt && <p className={styles.muted}>برای بررسی فرستادی؛ {timeAgo(c.submittedAt)}</p>}
        <div className={styles.actions}>
          {c.canEdit ? (
            <ButtonLink href={edit} size="sm" variant={c.status === 'changes_requested' ? 'primary' : 'secondary'}>
              <Icon name="file" size={15} />
              {c.status === 'changes_requested' ? 'اعمال اصلاحات' : 'مدیریت محتوا'}
            </ButtonLink>
          ) : (
            <ButtonLink href={edit} size="sm" variant="secondary">
              <Icon name="eye" size={15} />
              مشاهده
            </ButtonLink>
          )}
          <ButtonLink href={`/teach/students?course=${c.id}`} size="sm" variant="ghost">
            دانشجوها
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
