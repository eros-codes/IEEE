'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv, has } from '@/lib/admin';
import { ApiError, api, errorText } from '@/lib/api';
import { courseHref } from '@/lib/courses';
import { faDigits, formatDateTime, formatJalali, toLatinDigits, toman } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, type AdminCourse, type WaitlistEntry } from '@/lib/teaching';
import { CourseContent } from '../../teach/CourseEditor';
import { Button, ButtonLink } from '../../ui/Button';
import { Field, FormError, Input, Switch } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { DateField, dayToText, textToDay } from '../fields';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Courses.module.css';
import { ReviewButtons } from './Review';
import { useAll, useApi } from '@/lib/query';
import { useDebounced } from '@/lib/hooks';

export interface Stats {
  students: number;
  refunded: number;
  completed: number;
  passed: number;
  revenue: string;
}

/**
 * One course for the branch's admins: its content (the same editor instructors use), and the business side —
 * review and publishing, prices, who teaches it and what share of each sale they get, and how it's selling.
 */
export function CoursePage({ id }: { id: string }) {
  const why = (e: unknown) => (e instanceof ApiError && e.status === 404 ? 'این دوره پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این دوره دسترسی نداری.' : null);
  const courseQ = useApi<AdminCourse>(`/admin/courses/${id}`, { why });
  const statsQ = useApi<Stats>(`/admin/courses/${id}/stats`, { why });
  const { failed, reload: load } = useAll(courseQ, statsQ);
  const course = courseQ.data;
  const stats = statsQ.data;
  const setCourse = courseQ.set;

  // a video still being processed by the video service: look again every 10 seconds
  const processing = course?.courseSections.some((s) => s.courseLessons.some((l) => l.videoStatus === 'processing'));
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => void load(), 10_000);
    return () => clearInterval(t);
  }, [processing, load]);

  if (failed)
    return (
      <>
        <AdminHead title="دوره" crumbs={[{ href: '/admin/courses', label: 'دوره‌ها' }]} />
        <div className={a.page}>
          <Failed text={failed} retry={load} />
        </div>
      </>
    );
  if (!course || !stats) return <Loading />;
  return (
    <>
      <AdminHead title={course.titleFa} crumbs={[{ href: '/admin/courses', label: 'دوره‌ها' }, { label: course.titleFa }]}>
        <ButtonLink href={`/teach/exam?course=${course.id}`} variant="secondary" size="sm">
          <Icon name="file" size={15} />
          آزمون پایانی
        </ButtonLink>
        <ButtonLink href={`/teach/students?course=${course.id}`} variant="secondary" size="sm">
          <Icon name="users" size={15} />
          دانشجوها
        </ButtonLink>
        {(course.status === 'published' || (course.announcedAt && course.status !== 'archived')) && (
          <ButtonLink href={courseHref(course.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ دوره
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        <div className={styles.layout}>
          <div className={styles.main}>
            <CourseContent course={course} setCourse={setCourse} reload={load} editable />
          </div>
          <aside className={styles.side}>
            <StatusBox course={course} reload={load} />
            <PriceBox
              key={`${course.price}-${course.memberPrice}-${course.listPrice}-${course.isFeatured}-${course.delivery}-${course.tierDiscount}`}
              course={course}
              onSaved={setCourse}
            />
            {canPresale(course) && <PresaleBox key={`${course.presale}-${course.startsOn}`} course={course} onSaved={setCourse} />}
            {(course.announcedAt || !!course._count?.waitlist) && <Waitlist course={course} />}
            <Instructors key={course.courseInstructors.map((i) => `${i.speaker.id}:${i.revenueSharePercent}:${i.canEdit}`).join()} course={course} onSaved={setCourse} />
            <section className={a.box} aria-labelledby="st-t">
              <h2 id="st-t" className={styles.h2}>
                آمار دوره
              </h2>
              <dl className={a.dl}>
                <div>
                  <dt>دانشجوی فعال</dt>
                  <dd>{faDigits(stats.students)}</dd>
                </div>
                <div>
                  <dt>تمام‌کرده</dt>
                  <dd>{faDigits(stats.completed)}</dd>
                </div>
                <div>
                  <dt>قبولی در آزمون</dt>
                  <dd>{faDigits(stats.passed)} نفر</dd>
                </div>
                <div>
                  <dt>بازگشت وجه</dt>
                  <dd>{faDigits(stats.refunded)}</dd>
                </div>
                <div>
                  <dt>درآمد کل</dt>
                  <dd>
                    <strong>{BigInt(stats.revenue) ? toman(stats.revenue) : '—'}</strong>
                  </dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}

function StatusBox({ course, reload }: { course: AdminCourse; reload: () => Promise<void> }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const ready = course.courseSections.flatMap((s) => s.courseLessons).filter((l) => l.videoStatus === 'ready').length;
  const archive = async (on: boolean) => {
    setBusy(true);
    try {
      await api(`/admin/courses/${course.id}/${on ? 'archive' : 'unarchive'}`, { method: 'POST' });
      toast.ok(on ? 'دوره بایگانی شد؛ دانشجوهای فعلی هنوز بهش دسترسی دارن' : 'دوره دوباره منتشر شد');
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const canPublish = has(user, 'courses.publish');
  const announce = async (on: boolean) => {
    setBusy(true);
    try {
      await api(`/admin/courses/${course.id}/announce`, { method: 'POST', json: { on } });
      toast.ok(on ? 'دوره با برچسب «به‌زودی» توی سایت نشون داده می‌شه' : 'دوره از سایت برداشته شد');
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const canAnnounce = has(user, 'courses.manage') && (course.status === 'draft' || course.status === 'in_review' || course.status === 'changes_requested');
  return (
    <section className={a.box} aria-labelledby="cs-t">
      <div className={a.boxHead}>
        <h2 id="cs-t">وضعیت</h2>
        <Pill tone={STATUS_TONE[course.status]}>{STATUS_LABEL[course.status]}</Pill>
      </div>
      {course.reviewNote && (course.status === 'changes_requested' || course.status === 'in_review') && (
        <p className={styles.reviewNote}>
          <strong>یادداشت بررسی{course.reviewedBy2 ? ` (${course.reviewedBy2.firstNameFa} ${course.reviewedBy2.lastNameFa})` : ''}:</strong> {course.reviewNote}
        </p>
      )}
      <dl className={a.dl}>
        <div>
          <dt>درس با ویدیوی آماده</dt>
          <dd>{faDigits(ready)}</dd>
        </div>
        {course.submittedAt && (
          <div>
            <dt>ارسال برای بررسی</dt>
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
      {canPublish && course.status !== 'published' && (
        <div className={styles.actions}>
          <ReviewButtons
            course={course}
            onDone={reload}
            publishLabel={course.status === 'in_review' ? 'تأیید و انتشار' : course.status === 'archived' ? 'انتشار دوباره' : 'انتشار مستقیم'}
          />
        </div>
      )}
      {canPublish && course.status !== 'published' && !ready && (
        <p className={a.small}>
          {course.delivery === 'in_person' ? 'دورهٔ حضوری منتشر نمی‌شه؛ با «به‌زودی» صفحه و پیش‌ثبت‌نامش توی سایته.' : 'برای انتشار حداقل یه درس با ویدیوی آماده لازمه.'}
        </p>
      )}
      {canAnnounce && (
        <Switch
          checked={!!course.announcedAt}
          disabled={busy}
          onChange={(v) => void announce(v)}
          hint="صفحه و سرفصل‌ها توی سایت با «خبرم کن»؛ خرید از وقت انتشار. با انتشار به لیست انتظار پیامک می‌ره."
        >
          نمایش در سایت به‌عنوان «به‌زودی»
        </Switch>
      )}
      {course.status === 'published' && (
        <Button variant="secondary" full loading={busy} onClick={() => void archive(true)}>
          بایگانی (از فهرست سایت برداشته می‌شه)
        </Button>
      )}
      {course.status === 'archived' && !canPublish && (
        <Button variant="secondary" full loading={busy} onClick={() => void archive(false)}>
          برگرداندن از بایگانی
        </Button>
      )}
    </section>
  );
}

/**
 * «خبرم کن» on this course: who's waiting (for an in-person class, the pre-registration list), and whether the SMS
 * on publishing has gone to them. A CSV for calling round.
 */
function Waitlist({ course }: { course: AdminCourse }) {
  const q = useApi<WaitlistEntry[]>(`/admin/courses/${course.id}/waitlist`);
  const rows = q.data;
  const live = course.delivery === 'in_person';
  // contact details come only to admins; the course's instructor gets the names
  const contact = !!rows?.some((r) => r.user.phone);
  const csv = () =>
    downloadCsv(`waitlist-${course.slug}`, [
      ['نام', 'نام خانوادگی', ...(contact ? ['موبایل', 'ایمیل'] : []), 'زمان', 'پیامک انتشار'],
      ...(rows ?? []).map((r) => [
        r.user.firstNameFa,
        r.user.lastNameFa,
        ...(contact ? [r.user.phone ?? '', r.user.email ?? ''] : []),
        formatDateTime(r.createdAt),
        r.notifiedAt ? formatDateTime(r.notifiedAt) : '',
      ]),
    ]);
  return (
    <section className={a.box} aria-labelledby="wl-t">
      <div className={a.boxHead}>
        <h2 id="wl-t">{live ? 'پیش‌ثبت‌نام' : 'لیست «خبرم کن»'}</h2>
        {rows && (
          <Pill tone="muted" dot={false}>
            {faDigits(rows.length)} نفر
          </Pill>
        )}
      </div>
      {q.failed ? (
        <Failed text={q.failed} retry={q.reload} />
      ) : !rows ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className={a.small}>هنوز کسی نیست.</p>
      ) : (
        <>
          <ul className={styles.waitlist}>
            {rows.slice(0, 8).map((r) => (
              <li key={r.user.id}>
                <span>
                  {r.user.firstNameFa} {r.user.lastNameFa}
                </span>
                {r.user.phone && (
                  <span className="mono" dir="ltr">
                    {r.user.phone}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {rows.length > 8 && <p className={a.small}>و {faDigits(rows.length - 8)} نفر دیگه؛ همه توی فایل.</p>}
          <Button variant="secondary" full onClick={csv}>
            <Icon name="download" size={15} />
            دریافت فایل CSV
          </Button>
        </>
      )}
    </section>
  );
}

const BEFORE_PUBLISHING = ['draft', 'in_review', 'changes_requested'];
/** A «به‌زودی» video course not published yet can be pre-sold; one that has been keeps its box (buyers, requests). */
const canPresale = (c: AdminCourse) => !!c.presale || (!!c.announcedAt && c.delivery === 'video' && BEFORE_PUBLISHING.includes(c.status));

/**
 * Pre-sale (courses.manage): bought before it's published, with the day it's promised for. Buyers may ask for a
 * full refund until then; finance refunds them from the payments page. Moving the day later texts the buyers.
 */
function PresaleBox({ course, onSaved }: { course: AdminCourse; onSaved: (c: AdminCourse) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [on, setOn] = useState(!!course.presale);
  const [day, setDay] = useState(dayToText(course.startsOn));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const before = BEFORE_PUBLISHING.includes(course.status);
  const editable = has(user, 'courses.manage') && before;
  const buyers = course._count?.enrollments ?? 0;
  const requests = course.refundRequests ?? 0;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
  const late = before && !!course.presale && !!course.startsOn && course.startsOn.slice(0, 10) < today;
  const dirty = on !== !!course.presale || day !== dayToText(course.startsOn);

  const save = async () => {
    setErr(null);
    const iso = textToDay(day);
    if (iso === 'bad') return setErr('تاریخ رو به شکل ۱۴۰۵/۱۱/۰۱ بنویس');
    if (on && !iso) return setErr('برای پیش‌فروش تاریخ انتشار لازمه');
    setBusy(true);
    try {
      onSaved(await api<AdminCourse>(`/admin/courses/${course.id}/presale`, { method: 'POST', json: { on, ...(iso ? { startsOn: iso } : {}) } }));
      toast.ok(on ? 'پیش‌فروش ذخیره شد' : 'پیش‌فروش خاموش شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={a.box} aria-labelledby="ps-t">
      <div className={a.boxHead}>
        <h2 id="ps-t">پیش‌فروش</h2>
        {course.presale && before && (
          <Pill tone={late ? 'danger' : 'copper'} dot={false}>
            {late ? 'عقب افتاده' : 'در حال فروش'}
          </Pill>
        )}
      </div>
      {late && (
        <p className={a.small} role="alert">
          {`تاریخ انتشار (${formatJalali(course.startsOn)}) گذشته${course.delayNotifiedAt ? ' و به خریدارها پیامک تأخیر رفته' : ''}. دوره رو منتشر کن یا تاریخ رو جابه‌جا کن.`}
        </p>
      )}
      {editable ? (
        <>
          <Switch
            checked={on}
            onChange={setOn}
            hint="دوره قبل از انتشار خریدنی می‌شه؛ خریدار تا روز انتشار هر وقت خواست کل پولش رو پس می‌گیره و سهم مدرس تا انتشار نگه داشته می‌شه."
          >
            فروش قبل از انتشار
          </Switch>
          <DateField
            label="تاریخ انتشار"
            hint="روی صفحهٔ دوره نشون داده می‌شه. اگه عقب بندازیش، به خریدارها پیامک می‌ره."
            required={on}
            value={day}
            onChange={setDay}
            error={null}
          />
          <FormError>{err}</FormError>
          <Button full onClick={save} loading={busy} disabled={!dirty}>
            ذخیرهٔ پیش‌فروش
          </Button>
        </>
      ) : (
        course.startsOn && <p className={a.small}>{`تاریخ انتشار اعلام‌شده: ${formatJalali(course.startsOn)}`}</p>
      )}
      <p className={a.small}>
        {`${faDigits(buyers)} خریدار`}
        {requests > 0 && (
          <>
            {'، '}
            <Link href="/admin/payments?refundRequested=1">{`${faDigits(requests)} درخواست بازپرداخت`}</Link>
          </>
        )}
      </p>
    </section>
  );
}

const tomanOf = (rials: string | null) => (rials === null ? '' : (BigInt(rials) / 10n).toString());
const rialsOf = (text: string) => {
  const t = toLatinDigits(text.trim()).replace(/[,٬\s]/g, '');
  return !t ? null : /^\d{1,13}$/.test(t) ? (BigInt(t) * 10n).toString() : 'bad';
};

/** Price, members' price and the struck-through old price. The rest of the course goes back as it is (the API would clear what's left out). */
function PriceBox({ course, onSaved }: { course: AdminCourse; onSaved: (c: AdminCourse) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    price: tomanOf(course.price),
    memberPrice: tomanOf(course.memberPrice),
    listPrice: tomanOf(course.listPrice),
    isFeatured: !!course.isFeatured,
    inPerson: course.delivery === 'in_person',
    tierDiscount: course.tierDiscount ?? true,
  });
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => (setF((x) => ({ ...x, [k]: v })), setDirty(true), setErr(null));
  const save = async () => {
    const price = rialsOf(f.price || '0');
    const memberPrice = rialsOf(f.memberPrice);
    const listPrice = rialsOf(f.listPrice);
    if (price === 'bad' || memberPrice === 'bad' || listPrice === 'bad') return setErr('مبلغ‌ها رو به عدد (تومان) بنویس.');
    if (memberPrice !== null && BigInt(memberPrice) > BigInt(price!)) return setErr('قیمت اعضا از قیمت عادی بیشتره.');
    if (listPrice !== null && BigInt(listPrice) <= BigInt(price!)) return setErr('قیمت قبل از تخفیف باید از قیمت فعلی بیشتر باشه.');
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}`, {
        method: 'PUT',
        json: {
          titleFa: course.titleFa,
          titleEn: course.titleEn,
          summaryFa: course.summaryFa,
          summaryEn: course.summaryEn,
          descriptionFa: course.descriptionFa,
          descriptionEn: course.descriptionEn,
          prerequisitesFa: course.prerequisitesFa,
          prerequisitesEn: course.prerequisitesEn,
          outcomesFa: course.outcomesFa,
          outcomesEn: course.outcomesEn,
          coverUrl: course.coverUrl,
          level: course.level,
          contentLang: course.contentLang,
          hasCertificate: course.hasCertificate,
          price,
          memberPrice,
          listPrice,
          tierDiscount: f.tierDiscount,
          isFeatured: f.isFeatured,
          delivery: f.inPerson ? 'in_person' : 'video',
        },
      });
      onSaved(c);
      setDirty(false);
      toast.ok('قیمت دوره ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const p = rialsOf(f.price || '0');
  return (
    <section className={a.box} aria-labelledby="pr-t">
      <h2 id="pr-t" className={styles.h2}>
        قیمت و نمایش
      </h2>
      <div className={styles.grid2}>
        <Field label="قیمت (تومان)" required hint={p && p !== 'bad' ? (BigInt(p) === 0n ? 'رایگان' : toman(p)) : undefined}>
          {({ id, describedBy }) => (
            <Input id={id} ltr inputMode="numeric" value={f.price} maxLength={14} aria-describedby={describedBy} onChange={(e) => set('price', e.target.value)} />
          )}
        </Field>
        <Field label="قیمت اعضا" hint="خالی = همون قیمت">
          {({ id, describedBy }) => (
            <Input id={id} ltr inputMode="numeric" value={f.memberPrice} maxLength={14} aria-describedby={describedBy} onChange={(e) => set('memberPrice', e.target.value)} />
          )}
        </Field>
      </div>
      <Field label="قیمت قبل از تخفیف" hint="اختیاری؛ خط‌خورده کنار قیمت نشون داده می‌شه و باید بیشتر از قیمت باشه">
        {({ id, describedBy }) => (
          <Input id={id} ltr inputMode="numeric" value={f.listPrice} maxLength={14} aria-describedby={describedBy} onChange={(e) => set('listPrice', e.target.value)} />
        )}
      </Field>
      <Switch
        checked={f.tierDiscount}
        onChange={(v) => set('tierDiscount', v)}
        hint="اعضا علاوه بر قیمت اعضا، درصد تخفیف سطحشون (آبی، نقره‌ای، طلایی، تحصیلات تکمیلی) رو هم می‌گیرن"
      >
        تخفیف سطح اعضا
      </Switch>
      <Switch checked={f.isFeatured} onChange={(v) => set('isFeatured', v)} hint="کارت دوره توی صفحهٔ اول سایت">
        نمایش در صفحهٔ اول
      </Switch>
      <Switch checked={f.inPerson} onChange={(v) => set('inPerson', v)} hint="کلاس توی کلاس درس برگزار می‌شه، نه ویدیویی؛ لیست انتظارش همون پیش‌ثبت‌نامه">
        کلاس حضوری
      </Switch>
      <FormError>{err}</FormError>
      <Button full onClick={() => void save()} loading={busy} disabled={!dirty}>
        <Icon name="check" size={16} />
        ذخیرهٔ قیمت
      </Button>
      <p className={a.small}>قیمت تازه فقط برای خریدهای بعدیه؛ سهم مدرس از مبلغ نهایی هر خرید (بعد از تخفیف) حساب می‌شه.</p>
    </section>
  );
}

interface SpeakerHit {
  id: string;
  fullNameFa: string;
  headlineFa: string | null;
  userId: string | null;
}
interface Row {
  speakerId: string;
  name: string;
  userId: string | null;
  canEdit: boolean;
  share: string;
}

/** Who teaches the course: who may edit its content, and each one's percent of every sale. */
function Instructors({ course, onSaved }: { course: AdminCourse; onSaved: (c: AdminCourse) => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>(() =>
    course.courseInstructors.map((i) => ({
      speakerId: i.speaker.id,
      name: i.speaker.fullNameFa,
      userId: i.speaker.userId,
      canEdit: i.canEdit,
      share: i.revenueSharePercent === null ? '' : String(i.revenueSharePercent),
    })),
  );
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  // search as you type (after a pause); the last results stay while the next ones load, none on failure
  const dq = useDebounced(q.trim());
  const search = useApi<{ items: SpeakerHit[] }>(open ? `/admin/speakers?active=true&pageSize=12${dq ? `&q=${encodeURIComponent(dq)}` : ''}` : null, { keep: true });
  const hits = search.failed ? [] : (search.data?.items ?? null);
  const update = (id: string, p: Partial<Row>) => (setRows((l) => l.map((r) => (r.speakerId === id ? { ...r, ...p } : r))), setDirty(true), setErr(null));
  const shares = rows.map((r) => Number(toLatinDigits(r.share.trim()) || '0'));
  const total = shares.reduce((x, y) => x + (Number.isFinite(y) ? y : 0), 0);
  const save = async () => {
    if (rows.some((r) => r.share.trim() && !/^\d{1,3}$/.test(toLatinDigits(r.share.trim())))) return setErr('سهم‌ها عدد صحیح بین ۰ تا ۱۰۰ باشن.');
    if (total > 100) return setErr('جمع سهم مدرس‌ها بیشتر از ۱۰۰٪ شده.');
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}/instructors`, {
        method: 'PUT',
        json: { items: rows.map((r) => ({ speakerId: r.speakerId, canEdit: r.canEdit, revenueSharePercent: r.share.trim() ? Number(toLatinDigits(r.share.trim())) : null })) },
      });
      onSaved(c);
      setDirty(false);
      toast.ok('مدرس‌های دوره ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={a.box} aria-labelledby="in-t">
      <h2 id="in-t" className={styles.h2}>
        مدرس‌ها و سهم فروش
      </h2>
      {rows.length === 0 ? (
        <p className={a.small}>هنوز مدرسی نداره.</p>
      ) : (
        <ul className={styles.people}>
          {rows.map((r) => (
            <li key={r.speakerId}>
              <div className={styles.personTop}>
                <span>
                  {r.name}
                  {!r.userId && <small className={a.small}>، حساب کاربری نداره</small>}
                </span>
                <button
                  type="button"
                  className={`${a.iconBtn} ${a.bad}`}
                  aria-label={`برداشتن ${r.name}`}
                  onClick={() => (setRows((l) => l.filter((x) => x.speakerId !== r.speakerId)), setDirty(true))}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
              <div className={styles.personRow}>
                <Input
                  aria-label={`سهم ${r.name} (درصد)`}
                  ltr
                  inputMode="numeric"
                  placeholder="۰"
                  value={r.share}
                  maxLength={3}
                  onChange={(e) => update(r.speakerId, { share: e.target.value })}
                />
                <span>٪ از هر فروش</span>
              </div>
              <Switch checked={r.canEdit} onChange={(v) => update(r.speakerId, { canEdit: v })}>
                ویرایش محتوا و آپلود ویدیو
              </Switch>
            </li>
          ))}
        </ul>
      )}
      <p className={`${styles.sum} ${total > 100 ? styles.bad : ''}`}>
        جمع سهم مدرس‌ها: {faDigits(total)}٪، سهم انجمن: {faDigits(Math.max(0, 100 - total))}٪
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" size="sm" onClick={() => (setQ(''), setOpen(true))}>
          <Icon name="plus" size={15} />
          افزودن مدرس
        </Button>
        <Button size="sm" onClick={() => void save()} loading={busy} disabled={!dirty}>
          ذخیره
        </Button>
      </div>
      <FormError>{err}</FormError>
      <p className={a.small}>
        مدرس تازه هنوز حساب نداره؟ از <Link href="/admin/users/invites">دعوت‌نامه‌ها</Link> دعوتش کن.
      </p>
      <Modal open={open} onClose={() => setOpen(false)} title="افزودن مدرس">
        <div className={a.search} style={{ maxWidth: 'none' }}>
          <Icon name="search" size={16} />
          <Input type="search" aria-label="جستجوی نام" placeholder="جستجوی نام" value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
        </div>
        {!hits ? (
          <Loading />
        ) : hits.length === 0 ? (
          <p className={a.small}>کسی پیدا نشد.</p>
        ) : (
          <ul className={styles.hits}>
            {hits.map((h) => (
              <li key={h.id}>
                <span>
                  <strong>{h.fullNameFa}</strong>
                  {h.headlineFa && <small>{h.headlineFa}</small>}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={rows.some((r) => r.speakerId === h.id)}
                  onClick={() => {
                    setRows((l) => [...l, { speakerId: h.id, name: h.fullNameFa, userId: h.userId, canEdit: true, share: '' }]);
                    setDirty(true);
                    setOpen(false);
                  }}
                >
                  انتخاب
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </section>
  );
}
