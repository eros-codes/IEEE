'use client';

import { useFeatures } from '@/contexts/FeaturesContext';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import type { MyCourse, MyRegistration } from '@/lib/content-types';
import { learnHref } from '@/lib/courses';
import { REG_STATUS_LABEL, eventHref } from '@/lib/events';
import { dayNum, faDigits, monthName, time, weekday } from '@/lib/fa';
import { ButtonLink } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { ProgressRing } from '../courses/ProgressRing';
import { PageHead, Panel } from './AccountShell';
import styles from './Dashboard.module.css';
import { useApi } from '@/lib/query';
import { useNow } from '@/lib/hooks';

/**
 * The dashboard: the next events this person is registered for, the courses they are in the middle of,
 * and what the account still needs.
 */
export function Dashboard() {
  const { user } = useAuth();
  const { elections } = useFeatures();
  // the same cached lists as «رویدادهای من» and «دوره‌های من»; a failure just hides the section
  const regs = useApi<MyRegistration[]>(user ? '/me/registrations' : null);
  const mine = useApi<MyCourse[]>(user ? '/me/courses' : null);
  const now = useNow(60_000);
  const next = regs.failed
    ? []
    : regs.data && now !== null
      ? regs.data
          .filter((r) => r.status !== 'cancelled' && (new Date(r.event.endsAt).getTime() > now || r.event.seriesOpen))
          .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt))
          .slice(0, 3)
      : null;
  const learning = mine.failed
    ? []
    : (mine.data?.filter((c) => c.status === 'active' && !c.completedAt && c.lessonsTotal > 0 && ['published', 'archived'].includes(c.course.status)).slice(0, 3) ?? null);
  if (!user) return null;
  const todo: { icon: 'user' | 'mail' | 'users' | 'shield'; title: string; text: string; href: string; cta: string }[] = [];
  if (!user.profileCompletedAt)
    todo.push({
      icon: 'user',
      title: 'ثبت‌نام شما ناتمام مانده است',
      text: 'اطلاعات تحصیلی شما هنوز ثبت نشده است؛ تکمیل آن تنها چند ثانیه زمان می‌برد.',
      href: '/signup',
      cta: 'تکمیل پروفایل',
    });
  if (user.email && !user.emailVerifiedAt)
    todo.push({
      icon: 'mail',
      title: 'ایمیل شما هنوز تأیید نشده است',
      text: 'گواهی‌ها و اطلاعیه‌ها به ایمیل شما ارسال می‌شود؛ آن را با یک کد تأیید کنید.',
      href: '/account/profile#security',
      cta: 'تأیید ایمیل',
    });
  if (!user.membership || user.membership.status === 'rejected' || user.membership.status === 'cancelled')
    todo.push({
      icon: 'users',
      title: 'عضو IEEE دانشگاه تبریز شوید',
      text: `کارت عضویت، تخفیف دوره‌ها، ثبت‌نام زودتر در رویدادها${elections ? ' و حق رأی در انتخابات' : ''}.`,
      href: '/account/membership',
      cta: 'درخواست عضویت',
    });
  if (user.membership?.status === 'awaiting_payment')
    todo.push({
      icon: 'users',
      title: 'درخواست عضویت شما تأیید شد',
      text: 'با پرداخت یک‌بارهٔ حق عضویت، عضویت شما فعال می‌شود.',
      href: '/account/membership',
      cta: 'پرداخت حق عضویت',
    });
  if (!user.hasPassword)
    todo.push({
      icon: 'shield',
      title: 'رمز عبور تعیین نکرده‌اید',
      text: 'اختیاری است؛ با رمز عبور می‌توانید بدون پیامک نیز وارد شوید.',
      href: '/account/profile#security',
      cta: 'تعیین رمز',
    });

  return (
    <>
      <PageHead title={`${user.firstNameFa} گرامی، خوش آمدید`} />
      {user.membership?.status === 'pending' && (
        <div className={styles.note}>
          <Icon name="info" size={18} />
          درخواست عضویت شما ثبت شده و در حال بررسی است. نتیجه پیامک می‌شود.
        </div>
      )}
      {next && next.length > 0 && (
        <Panel>
          <div className={styles.upHead}>
            <h2>رویدادهای پیش‌روی من</h2>
            <Link href="/account/events">همهٔ بلیت‌ها</Link>
          </div>
          <ul className={styles.up}>
            {next.map((r) => (
              <li key={r.id}>
                <span className={styles.day} aria-hidden="true">
                  <b>{dayNum(r.event.startsAt)}</b>
                  <i>{monthName(r.event.startsAt)}</i>
                </span>
                <span className={styles.upText}>
                  {r.event.archivedAt ? r.event.titleFa : <Link href={eventHref(r.event.slug)}>{r.event.titleFa}</Link>}
                  <span>
                    {weekday(r.event.startsAt)} {time(r.event.startsAt)}، {r.event.isOnline ? 'آنلاین' : r.event.venueFa}
                  </span>
                </span>
                <span className={r.status === 'confirmed' ? styles.ok : styles.wait}>{REG_STATUS_LABEL[r.status]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {learning && learning.length > 0 && (
        <Panel>
          <div className={styles.upHead}>
            <h2>در حال یادگیری</h2>
            <Link href="/account/courses">همهٔ دوره‌ها</Link>
          </div>
          <ul className={styles.up}>
            {learning.map((c) => (
              <li key={c.id}>
                <ProgressRing value={c.progressPercent} size={48} />
                <span className={styles.upText}>
                  <Link href={learnHref(c.course.slug, c.nextLesson?.id)}>{c.course.titleFa}</Link>
                  <span>
                    {c.nextLesson ? `درس بعدی: ${c.nextLesson.titleFa}` : 'همهٔ درس‌ها دیده شد؛ نوبت آزمون است'}، {faDigits(c.lessonsDone)} از {faDigits(c.lessonsTotal)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {todo.length > 0 ? (
        <div className={styles.grid}>
          {todo.map((t) => (
            <Panel key={t.title}>
              <div className={styles.card}>
                <span className={styles.icon}>
                  <Icon name={t.icon} size={20} />
                </span>
                <h2>{t.title}</h2>
                <p>{t.text}</p>
                <ButtonLink href={t.href} variant="secondary">
                  {t.cta}
                </ButtonLink>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <p>
            همه‌چیز آماده است. <Link href="/events">رویدادهای این نیم‌سال</Link> و <Link href="/courses">دوره‌های ویدیویی</Link> را ببینید؛ گواهی‌های شما در بخش{' '}
            <Link href="/account/certificates">گواهی‌ها</Link> گردآوری می‌شوند.
          </p>
        </Panel>
      )}
    </>
  );
}
