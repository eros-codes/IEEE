'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { CourseDetail } from '@/lib/content-types';
import { coursePrice, learnHref, videoTime } from '@/lib/courses';
import { faDigits, formatJalali } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { VideoPlayer } from './VideoPlayer';
import styles from './CourseBuyBox.module.css';
import { useApi } from '@/lib/query';

type BoxCourse = Pick<
  CourseDetail,
  | 'id'
  | 'slug'
  | 'titleFa'
  | 'price'
  | 'listPrice'
  | 'memberPrice'
  | 'lessons'
  | 'seconds'
  | 'hasCertificate'
  | 'exam'
  | 'coverUrl'
  | 'comingSoon'
  | 'delivery'
  | 'presale'
  | 'startsOn'
> & {
  sections: number;
};

/**
 * Price and the next step for this visitor. The page is cached for everyone, so whether this person is already
 * enrolled is read here after the session check.
 */
export function CourseBuyBox({ course: c, preview }: { course: BoxCourse; preview: { id: string; titleFa: string } | null }) {
  // a pre-sale is bought like any course; otherwise a course still to come has «خبرم کن»
  if (c.comingSoon && !c.presale) return <SoonBox c={c} />;
  return <BuyBox c={c} preview={preview} />;
}

function BuyBox({ c, preview }: { c: BoxCourse; preview: { id: string; titleFa: string } | null }) {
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

  const presale = c.comingSoon && c.presale;
  const [asking, setAsking] = useState(false);
  const [refundBusy, setRefundBusy] = useState(false);
  const refund = async (want: boolean) => {
    setRefundBusy(true);
    try {
      await api(`/me/courses/${encodeURIComponent(c.slug)}/refund-request`, want ? { method: 'POST', json: {} } : { method: 'DELETE' });
      toast.ok(want ? 'درخواستت ثبت شد؛ واحد مالی پولت رو برمی‌گردونه.' : 'درخواست بازپرداخت لغو شد؛ دوره مال خودته.');
      setAsking(false);
      await detail.reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setRefundBusy(false);
    }
  };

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
  else if (mine?.status === 'active' && presale)
    // bought before it's published: nothing to watch yet; a full refund until then
    action = mine.refundRequestedAt ? (
      <>
        <p className={styles.soonNote} role="status">
          <Icon name="info" size={16} />
          درخواست بازپرداختت ثبت شده؛ واحد مالی کل مبلغ رو به کارتت برمی‌گردونه.
        </p>
        <button type="button" className={styles.undo} onClick={() => refund(false)} disabled={refundBusy}>
          منصرف شدم، دوره رو نگه می‌دارم
        </button>
      </>
    ) : asking ? (
      <div className={styles.confirm} role="group" aria-label="تأیید درخواست بازپرداخت">
        <p>کل مبلغ برمی‌گرده و پیش‌خریدت لغو می‌شه. مطمئنی؟</p>
        <Button full variant="danger" onClick={() => refund(true)} loading={refundBusy}>
          بله، پولم رو برگردونید
        </Button>
        <button type="button" className={styles.undo} onClick={() => setAsking(false)}>
          نه، منتظر می‌مونم
        </button>
      </div>
    ) : (
      <button type="button" className={styles.undo} onClick={() => setAsking(true)}>
        درخواست بازپرداخت کامل
      </button>
    );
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
        {presale ? 'پیش‌خرید دوره' : p.free ? 'ثبت‌نام رایگان و شروع' : 'خرید و شروع دوره'}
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
          {presale
            ? `پیش‌خرید کردی؛ دوره ${c.startsOn ? `${formatJalali(c.startsOn)} ` : ''}منتشر می‌شه و پیامک می‌گیری.`
            : mine.completedAt
              ? 'این دوره رو تموم کردی.'
              : 'توی این دوره ثبت‌نام کردی.'}
        </p>
      )}
      {presale && mine?.status !== 'active' && (
        <p className={styles.soonNote}>
          <Icon name="calendar" size={16} />
          {`انتشار دوره: ${c.startsOn ? formatJalali(c.startsOn) : 'به‌زودی'}. تا قبل از انتشار هر وقت خواستی می‌تونی کل پولت رو پس بگیری.`}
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
          اعضای IEEE دانشگاه تبریز تخفیف دارن. <Link href="/account/membership">درخواست عضویت</Link>
        </p>
      )}
    </div>
  );
}

/**
 * A course still to come: nothing to buy. «خبرم کن» puts this person on the list for one SMS when it's published;
 * for an in-person class the list is the pre-registration the organizers call from.
 */
function SoonBox({ c }: { c: BoxCourse }) {
  const { status } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const p = coursePrice(c);
  const live = c.delivery === 'in_person';
  const path = `/me/courses/${encodeURIComponent(c.slug)}/waitlist`;
  const q = useApi<{ waitlisted: boolean }>(status === 'user' ? path : null);
  const on = status === 'guest' || q.failed ? false : q.data?.waitlisted;

  const toggle = async (join: boolean) => {
    setBusy(true);
    try {
      q.set(await api<{ waitlisted: boolean }>(path, { method: join ? 'POST' : 'DELETE' }));
      if (join) toast.ok(live ? 'پیش‌ثبت‌نامت ثبت شد.' : 'با انتشار دوره بهت پیامک می‌دیم.');
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const label = live ? 'پیش‌ثبت‌نام (بدون پرداخت)' : 'خبرم کن';
  let action: React.ReactNode;
  if (status === 'guest')
    action = (
      <ButtonLink href={`/login?next=${encodeURIComponent(`/courses/${encodeURIComponent(c.slug)}`)}`} full size="lg">
        <Icon name="bell" size={17} />
        {label}
      </ButtonLink>
    );
  else if (on === undefined) action = <Button full size="lg" loading />;
  else if (on)
    action = (
      <>
        <p className={styles.enrolled}>
          <Icon name="check" size={16} />
          {live ? 'پیش‌ثبت‌نام کردی؛ وقتی کلاس به حد نصاب برسه باهات تماس می‌گیریم.' : 'تو لیست انتظاری؛ با انتشار دوره پیامک می‌گیری.'}
        </p>
        <button type="button" className={styles.undo} onClick={() => toggle(false)} disabled={busy}>
          {live ? 'لغو پیش‌ثبت‌نام' : 'دیگه خبرم نکن'}
        </button>
      </>
    );
  else
    action = (
      <Button full size="lg" onClick={() => toggle(true)} loading={busy}>
        <Icon name="bell" size={17} />
        {label}
      </Button>
    );

  return (
    <div className={styles.box}>
      <div className={styles.media}>
        <Cover src={c.coverUrl} label="" className={styles.cover} />
      </div>
      <div className={styles.price}>
        {p.old && <s>{p.old}</s>}
        <strong className={p.tbd ? styles.tbd : undefined}>{p.main}</strong>
        {p.member && <span className={styles.member}>{`قیمت ویژهٔ ${p.member}`}</span>}
      </div>
      <p className={styles.soonNote}>
        <Icon name="info" size={16} />
        {live ? 'کلاس حضوریه و بعد از رسیدن به حد نصاب برگزار می‌شه. پیش‌ثبت‌نام پرداختی نداره.' : 'این دوره به‌زودی منتشر می‌شه؛ ثبت‌نام و خریدش از همون موقع باز می‌شه.'}
      </p>
      {action}
      <ul className={styles.facts}>
        {c.lessons > 0 && (
          <li>
            <Icon name="layers" size={17} />
            {faDigits(c.lessons)} سرفصل در {faDigits(c.sections)} بخش
          </li>
        )}
        {c.hasCertificate && (
          <li>
            <Icon name="award" size={17} />
            گواهی پایان دوره
          </li>
        )}
        <li>
          <Icon name={live ? 'pin' : 'online'} size={17} />
          {live ? 'کلاس حضوری' : 'ویدیویی، روی موبایل، تبلت و لپ‌تاپ'}
        </li>
      </ul>
    </div>
  );
}
