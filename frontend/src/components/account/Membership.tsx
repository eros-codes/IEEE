'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import type { Profile } from '@/lib/types';
import type { MembershipTerms, MyMembership } from '@/lib/content-types';
import { faDigits, formatDateTime, toLatinDigits, toman } from '@/lib/fa';
import { useFeatures } from '@/contexts/FeaturesContext';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { TierBadge } from '@/components/ui/TierBadge';
import { TIER_KINDS, TIER_LABEL, type TierDiscounts } from '@/lib/tiers';
import { PageHead, Panel } from './AccountShell';
import { MyCard } from './MyCard';
import styles from './Membership.module.css';
import {
  PersonalFields,
  ResidenceFields,
  emptyPersonal,
  emptyRes,
  focusFirstError,
  hasErrors,
  personalDto,
  personalFrom,
  resDto,
  resFrom,
  validatePersonal,
  validateRes,
  type PersonalErrors,
  type ResErrors,
} from './ProfileFields';
import { useApi } from '@/lib/query';

const INTERESTS = [
  'رباتیک',
  'قدرت',
  'الکترونیک',
  'مخابرات',
  'کنترل',
  'هوش مصنوعی',
  'برنامه‌نویسی',
  'سخت‌افزار و FPGA',
  'انرژی‌های تجدیدپذیر',
  'رسانه و نشریه',
  'برگزاری رویداد',
  'آموزش',
];
const PERKS = ['کارت عضویت RFID', 'تخفیف ویژهٔ دوره‌ها و رویدادها', 'حق رأی در انتخابات شورا', 'اولویت در رویدادهای ظرفیت‌محدود', 'امکان همکاری در کمیته‌ها'];

/** The fee and where it goes, in one sentence ('' when membership is free). */
export function feeText(fee: string | null | undefined, percent: number | null | undefined, charity?: string | null) {
  if (!fee || BigInt(fee) === 0n) return '';
  const share = percent
    ? ` ${faDigits(percent)}٪ از این مبلغ به ${charity ? `خیریهٔ ${charity}` : 'یک مؤسسهٔ خیریه'} اهدا می‌شود و باقی آن صرف تهیهٔ کارت عضویت RFID می‌شود.`
    : ' این مبلغ صرف تهیهٔ کارت عضویت RFID می‌شود.';
  return `حق عضویت یک‌باره و ${toman(fee)} است.${share}`;
}

/**
 * «عضویت»: the request form, then where the request is: pending, approved and waiting for the one-time fee, member
 * (with the RFID card), rejected with the reason, or cancelled after a refund.
 */
export function Membership() {
  const { user, reload: reloadMe } = useAuth();

  const { data: m, failed, reload: load } = useApi<MyMembership | null>('/me/membership');

  if (!user) return null;
  return (
    <>
      <PageHead title="عضویت" />
      {failed ? (
        <Panel>
          <p>{failed}</p>
          <Button variant="secondary" onClick={load}>
            تلاش دوباره
          </Button>
        </Panel>
      ) : m === undefined ? (
        <Loading />
      ) : m?.status === 'approved' ? (
        <Approved m={m} />
      ) : m?.status === 'awaiting_payment' ? (
        <Pay m={m} />
      ) : m?.status === 'pending' ? (
        <Pending m={m} />
      ) : !user.profileCompletedAt ? (
        <Panel title="ابتدا پروفایل خود را کامل کنید">
          <p className={styles.lead}>برای بررسی درخواست عضویت، اطلاعات تحصیلی شما لازم است. تکمیل آن تنها چند دقیقه زمان می‌برد.</p>
          <div>
            <ButtonLink href="/signup?next=/account/membership">تکمیل پروفایل</ButtonLink>
          </div>
        </Panel>
      ) : (
        <ApplyForm
          rejected={m?.status === 'rejected' || m?.status === 'cancelled' ? m : null}
          onDone={async () => {
            await load();
            await reloadMe();
          }}
        />
      )}
    </>
  );
}

function Perks() {
  const { elections } = useFeatures();
  return (
    <ul className={styles.perks}>
      {PERKS.filter((p) => elections || !p.includes('انتخابات')).map((p) => (
        <li key={p}>
          <Icon name="check" size={16} />
          {p}
        </li>
      ))}
    </ul>
  );
}

function ApplyForm({ rejected, onDone }: { rejected: MyMembership | null; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [interests, setInterests] = useState<string[]>(rejected?.interests ?? []);
  const [note, setNote] = useState(rejected?.applicantNote ?? '');
  const [ieee, setIeee] = useState(rejected?.ieeeMemberNumber ?? '');
  const [terms, setTerms] = useState(false);
  const [errs, setErrs] = useState<{ interests?: string; ieee?: string; terms?: string }>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { data: t } = useApi<MembershipTerms>('/membership/terms');
  // what only membership asks for (sign-up doesn't): the identity number, birth date and residence, if not given yet
  const { data: profile } = useApi<Profile>('/me/profile');
  const [personal, setPersonal] = useState(emptyPersonal);
  const [pErr, setPErr] = useState<PersonalErrors>({});
  const [res, setRes] = useState(emptyRes);
  const [rErr, setRErr] = useState<ResErrors>({});
  const [filledFrom, setFilledFrom] = useState<Profile | null>(null);
  if (profile && filledFrom !== profile) {
    setFilledFrom(profile);
    setPersonal(personalFrom(profile));
    setRes(resFrom(profile.residence));
  }
  const hasIdentity = !!(profile?.user.nationalCode || profile?.user.foreignId);
  const needIdentity = !!profile && (!hasIdentity || !profile.user.birthDate);
  const needResidence = !!profile && !profile.residence;
  const status = profile?.education?.studentStatus ?? null;
  const fee = feeText(t?.fee, t?.charityPercent, t?.charityName);

  const toggle = (v: string) => {
    setInterests((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]));
    setErrs((e) => ({ ...e, interests: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = toLatinDigits(ieee).trim();
    const next = {
      interests: interests.length ? undefined : 'دست‌کم یکی را انتخاب کنید',
      ieee: num && !/^\d{4,30}$/.test(num) ? 'شمارهٔ عضویت IEEE تنها شامل عدد است' : undefined,
      terms: terms ? undefined : 'برای ارسال درخواست، پذیرش اساسنامه الزامی است',
    };
    setErrs(next);
    const pe = needIdentity ? validatePersonal(personal, { names: false }) : {};
    const re = needResidence ? validateRes(res, status) : {};
    setPErr(pe);
    setRErr(re);
    if (next.interests || next.ieee || next.terms || hasErrors(pe) || hasErrors(re)) {
      focusFirstError();
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      if (needIdentity)
        try {
          await api('/me/profile', { method: 'PATCH', json: personalDto(personal, { identity: !hasIdentity, names: false }) });
        } catch (x) {
          if (x instanceof ApiError && (x.code === 'id_taken' || x.code === 'one_id_only')) setPErr(personal.foreign ? { foreignId: x.message } : { nationalCode: x.message });
          if (x instanceof ApiError && x.code === 'bad_birth_date') setPErr({ birth: x.message });
          throw x;
        }
      if (needResidence)
        try {
          await api('/me/residence', { method: 'PUT', json: resDto(res, status) });
        } catch (x) {
          if (x instanceof ApiError && x.field) setRErr({ [x.field === 'poBox' ? 'postOrBox' : x.field]: x.message });
          throw x;
        }
      await api('/me/membership', { json: { interests, applicantNote: note.trim() || undefined, ieeeMemberNumber: num || undefined, acceptTerms: true } });
      toast.ok('درخواست عضویت شما ثبت شد');
      await onDone();
    } catch (x) {
      setFailed(errorText(x));
      setBusy(false);
    }
  };

  return (
    <Panel title="درخواست عضویت در IEEE دانشگاه تبریز">
      {rejected && (
        <div className={styles.rejected} role="status">
          <Icon name="alert" size={18} />
          <div>
            <strong>{rejected.status === 'cancelled' ? 'عضویت پیشین شما لغو شد' : 'درخواست پیشین شما تأیید نشد'}</strong>
            {rejected.adminNote && <p>{rejected.status === 'cancelled' ? rejected.adminNote : `دلیل: ${rejected.adminNote}`}</p>}
            <p>می‌توانید پس از اصلاح، دوباره درخواست دهید.</p>
          </div>
        </div>
      )}
      <p className={styles.lead}>
        ثبت‌نام در سایت رایگان است؛ عضویت پس از بررسی مدیر سایت{fee ? ' و پرداخت حق عضویت' : ''} فعال می‌شود. اطلاعات تحصیلی و تماس از پروفایل شما خوانده می‌شود.
      </p>
      {fee && (
        <p className={styles.fee} data-testid="membership-fee">
          <Icon name="info" size={16} /> {fee} پرداخت تنها پس از تأیید درخواست لازم است.
        </p>
      )}
      <Perks />
      <form className={styles.form} onSubmit={submit} noValidate>
        {(needIdentity || needResidence) && (
          <fieldset className={styles.extra}>
            <legend>اطلاعاتی که تنها برای عضویت لازم است</legend>
            <p className={styles.small}>
              کد ملی هر فرد را به‌طور یکتا شناسایی می‌کند و این اطلاعات تنها در پروندهٔ عضویت شما برای کادر انجمن نمایش داده می‌شود (
              <Link href="/privacy#why" target="_blank">
                حریم خصوصی
              </Link>
              ).
            </p>
            {needIdentity && <PersonalFields value={personal} onChange={(p) => (setPersonal(p), setPErr({}))} errors={pErr} names={false} identityLocked={hasIdentity} />}
            {needResidence && status && <ResidenceFields value={res} onChange={(r) => (setRes(r), setRErr({}))} errors={rErr} status={status} />}
          </fieldset>
        )}
        <FieldSet label="به چه حوزه‌هایی علاقه دارید؟" required error={errs.interests} hint="دست‌کم یکی؛ به هر تعداد که بخواهید">
          <div className={styles.chips} role="group" aria-label="حوزه‌های علاقه">
            {INTERESTS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={interests.includes(v)}
                className={`${styles.chip} ${interests.includes(v) ? styles.chipOn : ''}`}
                onClick={() => toggle(v)}
              >
                {interests.includes(v) && <Icon name="check" size={14} strokeWidth={2.4} />}
                {v}
              </button>
            ))}
          </div>
        </FieldSet>
        <Field label="انگیزهٔ شما از عضویت چیست؟" hint="اختیاری">
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              rows={4}
              maxLength={2000}
              aria-describedby={describedBy}
              value={note}
              placeholder="برای نمونه: مایلم در کمیتهٔ فنی فعالیت کنم…"
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        <Field label="شمارهٔ عضویت IEEE جهانی" hint="اختیاری؛ در صورت عضویت در IEEE.org" error={errs.ieee}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              inputMode="numeric"
              maxLength={30}
              aria-describedby={describedBy}
              invalid={invalid}
              value={ieee}
              placeholder="در صورت داشتن"
              onChange={(e) => (setIeee(e.target.value), setErrs((x) => ({ ...x, ieee: undefined })))}
            />
          )}
        </Field>
        <div>
          <Checkbox checked={terms} onChange={(v) => (setTerms(v), setErrs((x) => ({ ...x, terms: undefined })))} invalid={!!errs.terms}>
            <Link href="/terms#membership" target="_blank">
              اساسنامه و قوانین انجمن
            </Link>{' '}
            را خوانده‌ام و می‌پذیرم
          </Checkbox>
          {errs.terms && (
            <span className={styles.err} role="alert">
              {errs.terms}
            </span>
          )}
        </div>
        <FormError>{failed}</FormError>
        <div>
          <Button type="submit" loading={busy} size="lg">
            ارسال درخواست
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Pending({ m }: { m: MyMembership }) {
  return (
    <Panel title="درخواست شما ثبت شد" actions={<Pill tone="copper">در انتظار بررسی</Pill>}>
      <p className={styles.lead}>تا فعال شدن عضویت، می‌توانید مانند سایر کاربران در رویدادها ثبت‌نام کنید؛ مزایای اعضا پس از فعال شدن عضویت آغاز می‌شود.</p>
      <ol className={styles.steps}>
        <li className={styles.done}>
          <span>
            <Icon name="check" size={16} />
          </span>
          <div>
            <strong>ارسال درخواست</strong>
            <small>{formatDateTime(m.createdAt)}</small>
          </div>
        </li>
        <li className={styles.now}>
          <span>
            <Icon name="clock" size={16} />
          </span>
          <div>
            <strong>بررسی توسط مدیر سایت</strong>
            <small>معمولاً کمتر از ۴۸ ساعت</small>
          </div>
        </li>
        <li>
          <span>
            <Icon name="users" size={16} />
          </span>
          <div>
            <strong>فعال شدن عضویت</strong>
            <small>به شما پیامک می‌دهیم</small>
          </div>
        </li>
      </ol>
      {m.interests.length > 0 && <p className={styles.small}>حوزه‌های علاقه: {m.interests.join('، ')}</p>}
    </Panel>
  );
}

/** Approved by an admin: pay the one-time fee (fixed at approval) to become a member. */
function Pay({ m }: { m: MyMembership }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pay = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const r = await api<{ payUrl: string }>('/me/membership/pay', { method: 'POST' });
      window.location.assign(r.payUrl);
    } catch (x) {
      setFailed(errorText(x));
      setBusy(false);
    }
  };
  return (
    <Panel title="درخواست شما تأیید شد" actions={<Pill tone="copper">در انتظار پرداخت</Pill>}>
      <p className={styles.lead}>یک گام باقی مانده است: با پرداخت حق عضویت، عضویت شما فعال و کارت عضویت شما آماده می‌شود.</p>
      <p className={styles.fee} data-testid="membership-fee">
        <Icon name="info" size={16} /> {feeText(m.fee, m.charityPercent)}
      </p>
      {m.payment?.status === 'failed' && <p className={styles.small}>پرداخت قبلی ناموفق بود؛ اگر مبلغی کسر شده است، تا ۷۲ ساعت به حساب شما بازمی‌گردد.</p>}
      <FormError>{failed}</FormError>
      <div>
        <Button size="lg" loading={busy} onClick={pay}>
          پرداخت {toman(m.fee)}
        </Button>
      </div>
    </Panel>
  );
}

/** The member's tier, the discount they get, and what each tier gets (so the next one is visible). */
function TierInfo({ m }: { m: MyMembership }) {
  const { data: d } = useApi<TierDiscounts>('/membership/tier-discounts');
  if (!m.tier) return null;
  const any = d && TIER_KINDS.some((k) => d[k] > 0);
  return (
    <section className={styles.tier} aria-labelledby="my-tier-h" data-testid="my-tier">
      <h3 id="my-tier-h" className={styles.tierHead}>
        <TierBadge tier={m.tier} />
        {m.graduate && <TierBadge tier="graduate" prefix="" />}
      </h3>
      <p className={styles.small}>
        {m.discount
          ? `روی دوره‌ها و رویدادها ${faDigits(m.discount.percent)}٪ تخفیف ${m.discount.kind === 'graduate' ? 'تحصیلات تکمیلی' : `سطح ${TIER_LABEL[m.discount.kind]}`} دریافت می‌کنید (افزون بر تخفیف اعضا و به‌طور خودکار هنگام پرداخت).`
          : 'در حال حاضر تخفیف سطحی تعریف نشده است؛ تخفیف ویژهٔ اعضا به‌طور خودکار برای شما اعمال می‌شود.'}
      </p>
      {any && (
        <ul className={styles.tierList} aria-label="تخفیف هر سطح">
          {TIER_KINDS.map((k) => (
            <li key={k} aria-current={k === m.discount?.kind || undefined}>
              <TierBadge tier={k} prefix="" />
              <span>{faDigits(d[k])}٪</span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.small}>سطح اعضا را انجمن بر اساس فعالیت آنان تعیین می‌کند؛ هر عضو جدید از سطح آبی آغاز می‌کند.</p>
    </section>
  );
}

function Approved({ m }: { m: MyMembership }) {
  const { elections } = useFeatures();
  const since = m.paidAt ?? m.reviewedAt;
  return (
    <Panel title="شما عضو IEEE دانشگاه تبریز هستید" actions={<Pill tone="ok">عضو تأییدشده</Pill>}>
      <p className={styles.lead}>{since ? `عضویت شما از ${formatDateTime(since)} فعال است.` : 'عضویت شما فعال است.'} مزایای زیر اکنون برای شما فعال است:</p>
      <Perks />
      <TierInfo m={m} />
      <MyCard />
      <div className={styles.links}>
        <ButtonLink href="/events" variant="secondary">
          رویدادها
        </ButtonLink>
        <ButtonLink href="/courses" variant="secondary">
          دوره‌ها با تخفیف اعضا
        </ButtonLink>
        {elections && (
          <ButtonLink href="/elections" variant="secondary">
            انتخابات
          </ButtonLink>
        )}
      </div>
      <p className={styles.small} data-testid="membership-chip">
        {m.cardIssuedAt ? `تراشهٔ RFID کارت شما در ${formatDateTime(m.cardIssuedAt)} ثبت شد (برای ورود به دفتر انجمن).` : 'تراشهٔ RFID کارت شما هنگام تحویل کارت ثبت می‌شود.'}
      </p>
      {m.ieeeMemberNumber && (
        <p className={styles.small}>
          شمارهٔ عضویت IEEE: <span className="mono ltr">{m.ieeeMemberNumber}</span>
        </p>
      )}
    </Panel>
  );
}
