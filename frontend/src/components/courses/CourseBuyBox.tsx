'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { CourseDetail } from '@/lib/content-types';
import { coursePrice, learnHref, videoTime } from '@/lib/courses';
import { faDigits } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { VideoPlayer } from './VideoPlayer';
import styles from './CourseBuyBox.module.css';
import { useApi } from '@/lib/query';

type BoxCourse = Pick<CourseDetail, 'id' | 'slug' | 'titleFa' | 'price' | 'listPrice' | 'memberPrice' | 'lessons' | 'seconds' | 'hasCertificate' | 'exam' | 'coverUrl'> & {
  sections: number;
};

/**
 * Price and the next step for this visitor. The page is cached for everyone, so whether this person is already
 * enrolled is read here after the session check.
 */
export function CourseBuyBox({ course: c, preview }: { course: BoxCourse; preview: { id: string; titleFa: string } | null }) {
  const { status } = useAuth();
  const toast = useToast();
  const [playing, setPlaying] = useState(false);
  const [paying, setPaying] = useState(false);
  const p = coursePrice(c);
  const checkout = `/courses/${encodeURIComponent(c.slug)}/checkout`;

  // the page itself is cached HTML for everyone; my enrollment is asked for in the browser.
  // undefined = not known yet, null = none (or a guest, or the lookup failed)
  const detail = useApi<CourseDetail>(status === 'user' ? `/courses/${encodeURIComponent(c.slug)}` : null);
  const mine: CourseDetail['myEnrollment'] | undefined = status === 'guest' || detail.failed ? null : detail.data?.myEnrollment;

  const pay = async () => {
    if (!mine) return;
    setPaying(true);
    try {
      const r = await api<{ payUrl: string }>(`/me/enrollments/${mine.id}/pay`, { method: 'POST' });
      window.location.assign(r.payUrl);
    } catch (e) {
      toast.error(errorText(e));
      setPaying(false);
    }
  };

  let action: React.ReactNode;
  if (mine === undefined) action = <Button full size="lg" loading />;
  else if (mine?.status === 'active')
    action = (
      <ButtonLink href={learnHref(c.slug)} full size="lg">
        <Icon name="play" size={17} />
        {mine.completedAt ? 'مرور دوره' : 'ادامهٔ یادگیری'}
      </ButtonLink>
    );
  else if (mine?.status === 'pending_payment')
    action = (
      <Button full size="lg" onClick={pay} loading={paying}>
        تکمیل پرداخت
      </Button>
    );
  else
    action = (
      <ButtonLink href={status === 'guest' ? `/login?next=${encodeURIComponent(checkout)}` : checkout} full size="lg">
        {p.free ? 'ثبت‌نام رایگان و شروع' : 'خرید و شروع دوره'}
      </ButtonLink>
    );

  return (
    <div className={styles.box}>
      <div className={styles.media}>
        {playing && preview ? (
          <VideoPlayer lessonId={preview.id} title={preview.titleFa} autoPlay />
        ) : preview ? (
          <button type="button" className={styles.previewBtn} onClick={() => setPlaying(true)} aria-label={`پخش ویدیوی معرفی: ${preview.titleFa}`}>
            <Cover src={c.coverUrl} label="" className={styles.cover} />
            <span className={styles.play} aria-hidden="true">
              <Icon name="play" size={22} />
            </span>
            <span className={styles.previewLabel}>ویدیوی معرفی دوره</span>
          </button>
        ) : (
          <Cover src={c.coverUrl} label="" className={styles.cover} />
        )}
      </div>

      <div className={styles.price}>
        {p.old && <s>{p.old}</s>}
        <strong className={p.free || p.memberFree ? styles.free : undefined}>{p.main}</strong>
        {p.member && <span className={styles.member}>{p.memberFree ? p.member : `قیمت ویژهٔ ${p.member}`}</span>}
      </div>

      {mine?.status === 'active' && (
        <p className={styles.enrolled}>
          <Icon name="check" size={16} />
          {mine.completedAt ? 'این دوره رو تموم کردی.' : 'توی این دوره ثبت‌نام کردی.'}
        </p>
      )}
      {action}
      {mine?.status === 'pending_payment' && <p className={styles.note}>ثبت‌نامت منتظر پرداخته؛ اگه منصرف شدی کاری لازم نیست.</p>}

      <ul className={styles.facts}>
        {c.lessons > 0 && (
          <li>
            <Icon name="layers" size={17} />
            {faDigits(c.lessons)} درس در {faDigits(c.sections)} بخش
          </li>
        )}
        {c.seconds > 0 && (
          <li>
            <Icon name="clock" size={17} />
            {videoTime(c.seconds)} ویدیو، دسترسی دائمی
          </li>
        )}
        {c.hasCertificate && (
          <li>
            <Icon name="award" size={17} />
            {c.exam ? `گواهی بعد از قبولی در آزمون (حداقل ${faDigits(c.exam.passingScore)}٪)` : 'گواهی پایان دوره'}
          </li>
        )}
        <li>
          <Icon name="online" size={17} />
          روی موبایل، تبلت و لپ‌تاپ
        </li>
      </ul>
      {!p.free && status === 'guest' && (
        <p className={styles.note}>
          اعضای شاخه تخفیف دارن. <Link href="/account/membership">عضویت رایگان</Link>
        </p>
      )}
    </div>
  );
}
