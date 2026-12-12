'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { MyMembership } from '@/lib/content-types';
import { formatDateTime, toLatinDigits } from '@/lib/fa';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { PageHead, Panel } from './AccountShell';
import styles from './Membership.module.css';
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
const PERKS = ['تخفیف ویژهٔ دوره‌ها و رویدادها', 'حق رأی در انتخابات شورا', 'اولویت در رویدادهای ظرفیت‌محدود', 'امکان همکاری در کمیته‌ها'];

/** «عضویت»: the request form, then where the request is (pending / approved / rejected with the reason). */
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
      ) : m?.status === 'pending' ? (
        <Pending m={m} />
      ) : !user.profileCompletedAt ? (
        <Panel title="اول پروفایلت رو کامل کن">
          <p className={styles.lead}>برای بررسی درخواست عضویت، اطلاعات تحصیلی و محل سکونتت لازمه. چند دقیقه بیشتر طول نمی‌کشه.</p>
          <div>
            <ButtonLink href="/signup?next=/account/membership">تکمیل پروفایل</ButtonLink>
          </div>
        </Panel>
      ) : (
        <ApplyForm
          rejected={m?.status === 'rejected' ? m : null}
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
  return (
    <ul className={styles.perks}>
      {PERKS.map((p) => (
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

  const toggle = (v: string) => {
    setInterests((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]));
    setErrs((e) => ({ ...e, interests: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = toLatinDigits(ieee).trim();
    const next = {
      interests: interests.length ? undefined : 'حداقل یکی رو انتخاب کن',
      ieee: num && !/^\d{4,30}$/.test(num) ? 'شمارهٔ عضویت IEEE فقط عدده' : undefined,
      terms: terms ? undefined : 'برای ارسال درخواست باید اساسنامه رو بپذیری',
    };
    setErrs(next);
    if (next.interests || next.ieee || next.terms) return;
    setBusy(true);
    setFailed(null);
    try {
      await api('/me/membership', { json: { interests, applicantNote: note.trim() || undefined, ieeeMemberNumber: num || undefined, acceptTerms: true } });
      toast.ok('درخواست عضویتت ثبت شد');
      await onDone();
    } catch (x) {
      setFailed(errorText(x));
      setBusy(false);
    }
  };

  return (
    <Panel title="درخواست عضویت در شاخهٔ دانشجویی">
      {rejected && (
        <div className={styles.rejected} role="status">
          <Icon name="alert" size={18} />
          <div>
            <strong>درخواست قبلیت تأیید نشد</strong>
            {rejected.adminNote && <p>دلیل: {rejected.adminNote}</p>}
            <p>می‌تونی با اصلاح، دوباره درخواست بدی.</p>
          </div>
        </div>
      )}
      <p className={styles.lead}>عضویت رایگانه و بعد از بررسی ادمین فعال می‌شه. اطلاعات تحصیلی و تماس از پروفایلت خونده می‌شه.</p>
      <Perks />
      <form className={styles.form} onSubmit={submit} noValidate>
        <FieldSet label="به چه حوزه‌هایی علاقه داری؟" required error={errs.interests} hint="حداقل یکی؛ هرچندتا خواستی">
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
        <Field label="چرا می‌خوای عضو بشی؟" hint="اختیاری">
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              rows={4}
              maxLength={2000}
              aria-describedby={describedBy}
              value={note}
              placeholder="مثلاً: می‌خوام توی کمیتهٔ فنی فعالیت کنم…"
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        <Field label="شمارهٔ عضویت IEEE جهانی" hint="اختیاری؛ اگه عضو IEEE.org هستی" error={errs.ieee}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              inputMode="numeric"
              maxLength={30}
              aria-describedby={describedBy}
              invalid={invalid}
              value={ieee}
              placeholder="اگه داری"
              onChange={(e) => (setIeee(e.target.value), setErrs((x) => ({ ...x, ieee: undefined })))}
            />
          )}
        </Field>
        <div>
          <Checkbox checked={terms} onChange={(v) => (setTerms(v), setErrs((x) => ({ ...x, terms: undefined })))} invalid={!!errs.terms}>
            <Link href="/terms#membership" target="_blank">
              اساسنامه و قوانین شاخه
            </Link>{' '}
            رو خوندم و قبول دارم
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
    <Panel title="درخواستت ثبت شد" actions={<Pill tone="copper">در انتظار بررسی</Pill>}>
      <p className={styles.lead}>تا تأیید عضویت می‌تونی مثل بقیه توی رویدادها ثبت‌نام کنی؛ تخفیف اعضا و حق رأی بعد از تأیید فعال می‌شه.</p>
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
            <strong>بررسی توسط ادمین</strong>
            <small>معمولاً کمتر از ۴۸ ساعت</small>
          </div>
        </li>
        <li>
          <span>
            <Icon name="users" size={16} />
          </span>
          <div>
            <strong>فعال شدن عضویت</strong>
            <small>بهت پیامک می‌دیم</small>
          </div>
        </li>
      </ol>
      {m.interests.length > 0 && <p className={styles.small}>حوزه‌های علاقه: {m.interests.join('، ')}</p>}
    </Panel>
  );
}

function Approved({ m }: { m: MyMembership }) {
  return (
    <Panel title="عضو شاخه هستی" actions={<Pill tone="ok">عضو تأییدشده</Pill>}>
      <p className={styles.lead}>{m.reviewedAt ? `عضویتت از ${formatDateTime(m.reviewedAt)} فعاله.` : 'عضویتت فعاله.'} این‌ها حالا برات فعاله:</p>
      <Perks />
      <div className={styles.links}>
        <ButtonLink href="/events" variant="secondary">
          رویدادها
        </ButtonLink>
        <ButtonLink href="/courses" variant="secondary">
          دوره‌ها با تخفیف اعضا
        </ButtonLink>
        <ButtonLink href="/elections" variant="secondary">
          انتخابات
        </ButtonLink>
      </div>
      {m.ieeeMemberNumber && (
        <p className={styles.small}>
          شمارهٔ عضویت IEEE: <span className="mono ltr">{m.ieeeMemberNumber}</span>
        </p>
      )}
    </Panel>
  );
}
