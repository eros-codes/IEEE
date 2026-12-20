'use client';

import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import type { MyCourse, MyMembership, MyRegistration } from '@/lib/content-types';
import { courseHref, learnHref } from '@/lib/courses';
import { formatDateTime, formatJalali, toman } from '@/lib/fa';
import { safeNext } from '@/components/layout/nav';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import styles from './PaymentResult.module.css';
import { useQuery } from '@tanstack/react-query';

const REASON: Record<string, string> = {
  registration_full: 'مهلت نگه‌داشتن جا تمام شده بود و ظرفیت پر شد؛ پرداخت تأیید نشد.',
  event_closed: 'ثبت‌نام این رویداد بسته شده است؛ پرداخت تأیید نشد.',
  no_registration: 'ثبت‌نام مربوط به این پرداخت یافت نشد.',
};

/** What was paid for, read from the visitor's own registrations or course enrollments. */
interface Purchase {
  kind: 'event' | 'course' | 'membership';
  slug: string;
  title: string;
  what: React.ReactNode;
  href: string;
  amount: string;
  done: boolean; // the registration is confirmed / the course is open
  pending: boolean; // can still be paid again
  /** a course bought before it's published: its promised day (or null), nothing to watch yet */
  early?: { startsOn: string | null };
  refId: string | null;
  paidAt: string | null;
}

const fromRegistration = (r: MyRegistration): Purchase => ({
  kind: 'event',
  slug: r.event.slug,
  title: r.event.titleFa,
  what: r.team ? (
    <>
      ثبت‌نام تیم <bdi>{r.team.name}</bdi> — <bdi>{r.event.titleFa}</bdi>
    </>
  ) : (
    <bdi>{r.event.titleFa}</bdi>
  ),
  href: `/events/${encodeURIComponent(r.event.slug)}`,
  amount: r.amount,
  done: r.status === 'confirmed',
  pending: r.status === 'pending_payment',
  refId: r.payment?.refId ?? null,
  paidAt: r.payment?.paidAt ?? null,
});

const fromEnrollment = (e: MyCourse): Purchase => ({
  kind: 'course',
  slug: e.course.slug,
  title: e.course.titleFa,
  what: (
    <>
      دورهٔ <bdi>{e.course.titleFa}</bdi>
    </>
  ),
  href: courseHref(e.course.slug),
  amount: e.amount,
  done: e.status === 'active',
  pending: e.status === 'pending_payment',
  early: e.course.status === 'published' || e.course.status === 'archived' ? undefined : { startsOn: e.course.startsOn },
  refId: e.payment?.refId ?? null,
  paidAt: e.payment?.paidAt ?? null,
});

const fromMembership = (m: MyMembership): Purchase => ({
  kind: 'membership',
  slug: '',
  title: 'حق عضویت',
  what: 'حق عضویت IEEE دانشگاه تبریز (یک‌باره)',
  href: '/account/membership',
  amount: m.fee ?? '0',
  done: m.status === 'approved',
  pending: m.status === 'awaiting_payment',
  refId: m.payment?.refId ?? null,
  paidAt: m.paidAt,
});

/**
 * Where the bank sends the visitor back (the API's callback redirects here, or to the event or course page which
 * the proxy forwards here). The query only says success or failure; the details come from the visitor's own lists.
 */
export function PaymentResult() {
  const sp = useSearchParams();
  const ok = sp.get('payment') === 'success';
  const id = sp.get('id');
  const reason = sp.get('reason');
  const back = safeNext(sp.get('back'), '/');
  const course = back.startsWith('/courses/');
  const membership = back === '/account/membership';
  const { status } = useAuth();
  // the details come from my own lists: where the bank's return path points first, then the other one.
  // A failure just shows the generic result (null).
  const found = useQuery({
    queryKey: ['purchase', id, course, membership],
    enabled: status === 'user' && !!id,
    retry: false,
    queryFn: async (): Promise<Purchase | null> => {
      const events = () =>
        api<MyRegistration[]>('/me/registrations')
          .then((l) => l.find((r) => r.payment?.id === id))
          .then((r) => (r ? fromRegistration(r) : null));
      const courses = () =>
        api<MyCourse[]>('/me/courses')
          .then((l) => l.find((e) => e.payment?.id === id))
          .then((e) => (e ? fromEnrollment(e) : null));
      if (membership)
        return api<MyMembership | null>('/me/membership')
          .then((m) => (m && m.payment?.id === id ? fromMembership(m) : null))
          .catch(() => null);
      const [first, second] = course ? [courses, events] : [events, courses];
      return first()
        .then((x) => x ?? second())
        .catch(() => null);
    },
  });
  const item: Purchase | null | undefined = status === 'loading' ? undefined : status === 'guest' || !id ? null : found.isPending ? undefined : (found.data ?? null);

  if (item === undefined) return <Loading />;
  const isCourse = item ? item.kind === 'course' : course;
  const target = item?.href ?? back;
  const backLabel = membership ? 'صفحهٔ عضویت' : isCourse ? 'بازگشت به دوره' : 'بازگشت به رویداد';
  const mine = membership ? '/account/membership' : isCourse ? '/account/courses' : '/account/events';

  return (
    <div className={styles.center}>
      <section className={`${styles.card} ${ok ? styles.ok : styles.bad}`} aria-labelledby="pay-title">
        <span className={styles.icon} aria-hidden="true">
          <Icon name={ok ? 'check' : 'close'} size={34} strokeWidth={2.2} />
        </span>
        <h1 id="pay-title">{ok ? 'پرداخت موفق بود' : 'پرداخت انجام نشد'}</h1>
        <p className={styles.lead} role="status">
          {ok
            ? item
              ? item.done
                ? item.kind === 'membership'
                  ? 'عضویت شما فعال شد! کارت عضویت خود را می‌توانید از دفتر انجمن تحویل بگیرید.'
                  : item.kind === 'course'
                    ? item.early
                      ? `پیش‌خرید «${item.title}» انجام شد. دوره ${item.early.startsOn ? `در ${formatJalali(item.early.startsOn)} ` : ''}منتشر می‌شود و در همان روز پیامک دریافت می‌کنید.`
                      : `دورهٔ «${item.title}» برای شما باز شد؛ از هم‌اکنون می‌توانید درس‌ها را ببینید.`
                    : `ثبت‌نام شما در «${item.title}» قطعی شد. بلیت و جزئیات در پنل کاربری شما موجود است و پیامک آن نیز برایتان ارسال شد.`
                : `پرداخت شما برای «${item.title}» ثبت شد.`
              : 'پرداخت شما ثبت شد. جزئیات آن در پنل کاربری شما موجود است.'
            : (reason && REASON[reason]) || 'پرداخت لغو شد یا بانک آن را تأیید نکرد. اگر مبلغی از حساب شما کسر شده است، حداکثر تا ۷۲ ساعت بازگردانده می‌شود.'}
        </p>

        {item && (
          <dl className={styles.rows}>
            <div>
              <dt>بابت</dt>
              <dd>{item.what}</dd>
            </div>
            <div>
              <dt>مبلغ</dt>
              <dd>{toman(item.amount)}</dd>
            </div>
            {ok && item.refId && (
              <div>
                <dt>کد پیگیری</dt>
                <dd className="mono ltr">{item.refId}</dd>
              </div>
            )}
            {ok && item.paidAt && (
              <div>
                <dt>زمان</dt>
                <dd>{formatDateTime(item.paidAt)}</dd>
              </div>
            )}
            {!ok && item.pending && (
              <div>
                <dt>وضعیت</dt>
                <dd>
                  {item.kind === 'membership'
                    ? 'درخواست شما تأیید شده و در انتظار پرداخت است؛ می‌توانید دوباره پرداخت کنید.'
                    : item.kind === 'course'
                      ? 'ثبت‌نام شما در انتظار پرداخت است؛ می‌توانید دوباره پرداخت کنید.'
                      : 'جای شما هنوز نگه داشته شده است؛ می‌توانید دوباره پرداخت کنید.'}
                </dd>
              </div>
            )}
          </dl>
        )}

        {status === 'guest' && <p className={styles.hint}>{isCourse ? 'برای دیدن دوره وارد حساب خود شوید.' : 'برای دیدن جزئیات و بلیت وارد حساب خود شوید.'}</p>}

        <div className={styles.actions}>
          {ok && membership ? null : ok ? (
            item?.kind === 'course' && item.done && !item.early ? (
              <ButtonLink href={learnHref(item.slug)} size="lg">
                <Icon name="play" size={18} />
                شروع دوره
              </ButtonLink>
            ) : (
              <ButtonLink href={status === 'guest' ? `/login?next=${mine}` : mine} size="lg">
                <Icon name={isCourse ? 'book' : 'ticket'} size={18} />
                {isCourse ? 'دوره‌های من' : 'مشاهدهٔ بلیت'}
              </ButtonLink>
            )
          ) : (
            <ButtonLink href={target} size="lg">
              {item?.pending ? 'تلاش دوباره' : backLabel}
            </ButtonLink>
          )}
          <ButtonLink href={ok ? target : '/'} variant="secondary" size="lg">
            {ok ? backLabel : 'بازگشت به سایت'}
          </ButtonLink>
        </div>
        {id && (
          <p className={styles.ref}>
            شمارهٔ پرداخت: <span className="mono ltr">{id}</span>
          </p>
        )}
      </section>
    </div>
  );
}
