'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits, isEmail, normalizeMobile } from '@/lib/fa';
import { useErrors } from '@/lib/hooks';
import { Button } from '@/components/ui/Button';
import { Choices, Field, FieldSet, FormError, Input, Select, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import styles from './ContactForm.module.css';
import { type Body } from '@/lib/api-contract';

const SUBJECTS = ['سؤال عمومی', 'گواهی و استعلام', 'ثبت‌نام و بلیت رویداد', 'دوره‌های ویدیویی', 'پرداخت و بازگشت وجه', 'عضویت', 'پیشنهاد یا انتقاد', 'سایر'];
export const PACKAGES = [
  { value: 'bronze', label: 'برنزی' },
  { value: 'silver', label: 'نقره‌ای' },
  { value: 'gold', label: 'طلایی' },
  { value: 'partner', label: 'شریک دائمی' },
  { value: 'custom', label: 'هنوز نمی‌دونم' },
] as const;
type Pkg = (typeof PACKAGES)[number]['value'];
type K = 'fullName' | 'organization' | 'email' | 'phone' | 'message' | 'pkg';

/**
 * The contact form, and the same form for companies (kind="partnership": organization, package).
 * Works signed in or not; at least an email or a phone is needed so someone can answer.
 */
export function ContactForm({ kind = 'contact', title, initialPackage }: { kind?: 'contact' | 'partnership'; title?: string; initialPackage?: Pkg }) {
  const { user } = useAuth();
  const partner = kind === 'partnership';
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [pkg, setPkg] = useState<Pkg | null>(initialPackage ?? null);
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const { errors, setErrors, clear } = useErrors<K>();

  // a signed-in visitor doesn't type their own name and number again (empty fields only, once per person)
  const [filledFor, setFilledFor] = useState<string | null>(null);
  if (user && filledFor !== user.id) {
    setFilledFor(user.id);
    setFullName((v) => v || `${user.firstNameFa} ${user.lastNameFa}`);
    setEmail((v) => v || user.email || '');
    setPhone((v) => v || user.phone || '');
  }
  // a package chosen on the partnership page (?package=) after this form was shown
  const [pkgProp, setPkgProp] = useState(initialPackage);
  if (pkgProp !== initialPackage) {
    setPkgProp(initialPackage);
    if (initialPackage) setPkg(initialPackage);
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailed(null);
    const errs: Partial<Record<K, string>> = {};
    const mobile = phone.trim() ? normalizeMobile(phone) : null;
    if (fullName.trim().length < 3) errs.fullName = partner ? 'اسم رابط رو بنویس' : 'اسمت رو بنویس';
    if (partner && organization.trim().length < 2) errs.organization = 'اسم سازمان یا شرکت رو بنویس';
    if (email.trim() && !isEmail(email)) errs.email = 'ایمیل درست نیست';
    if (phone.trim() && !mobile) errs.phone = 'شمارهٔ موبایل درست نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)';
    if (!email.trim() && !phone.trim()) errs[partner ? 'phone' : 'email'] = 'ایمیل یا شمارهٔ موبایل لازمه تا جوابت رو بدیم';
    if (partner && !pkg) errs.pkg = 'یکی رو انتخاب کن';
    if (message.trim().length < 10) errs.message = 'حداقل ۱۰ حرف بنویس';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api<{ ok: true; id?: string }>('/contact', {
        json: {
          messageType: kind,
          fullName: fullName.trim(),
          organization: partner ? organization.trim() : null,
          email: email.trim() || null,
          phone: mobile,
          subject: partner ? `بستهٔ ${PACKAGES.find((p) => p.value === pkg)?.label}` : subject,
          message: message.trim(),
          website,
        } satisfies Body<'ContactDto'>,
      });
      setSent(r.id ?? '');
      setMessage('');
    } catch (err) {
      setFailed(err instanceof ApiError && err.status === 429 ? 'چند پیام پشت‌سرهم فرستادی؛ چند دقیقه دیگه دوباره امتحان کن.' : errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent !== null)
    return (
      <div className={styles.sent} role="status">
        <span className={styles.sentIcon} aria-hidden="true">
          <Icon name="check" size={22} strokeWidth={2.4} />
        </span>
        <div>
          <h3>{partner ? 'درخواستت رسید' : 'پیامت رسید'}</h3>
          <p>
            {sent && (
              <>
                شمارهٔ پیگیری: <span className="mono ltr">MSG-{faDigits(sent)}</span>،{' '}
              </>
            )}
            {partner ? 'دبیر مالی انجمن تا چند روز کاری باهات تماس می‌گیره.' : email.trim() ? 'جواب رو به ایمیلت می‌فرستیم.' : 'برای جواب باهات تماس می‌گیریم.'}
          </p>
          <button type="button" className={styles.again} onClick={() => setSent(null)}>
            {partner ? 'فرستادن یه درخواست دیگه' : 'فرستادن یه پیام دیگه'}
          </button>
        </div>
      </div>
    );

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {title && <h2 className={styles.title}>{title}</h2>}
      {!partner && <p className={styles.lead}>جوابمون به ایمیلت میاد. اگه دربارهٔ ثبت‌نام یا گواهی می‌پرسی، کد بلیت یا کد گواهی رو هم بنویس.</p>}
      <div className={styles.grid}>
        {partner && (
          <Field label="نام سازمان یا شرکت" required error={errors.organization}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                value={organization}
                maxLength={200}
                autoComplete="organization"
                onChange={(e) => (setOrganization(e.target.value), clear('organization'))}
              />
            )}
          </Field>
        )}
        <Field label={partner ? 'نام رابط' : 'نام و نام خانوادگی'} required error={errors.fullName}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              value={fullName}
              maxLength={200}
              autoComplete="name"
              placeholder={partner ? '' : 'مثلاً آروین ثقفی'}
              onChange={(e) => (setFullName(e.target.value), clear('fullName'))}
            />
          )}
        </Field>
        <Field label="ایمیل" error={errors.email} hint={partner ? undefined : 'ایمیل یا موبایل؛ حداقل یکی'}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="email"
              ltr
              aria-describedby={describedBy}
              invalid={invalid}
              value={email}
              maxLength={255}
              autoComplete="email"
              placeholder="name@example.com"
              onChange={(e) => (setEmail(e.target.value), clear('email'), clear('phone'))}
            />
          )}
        </Field>
        <Field label={partner ? 'تلفن همراه' : 'شمارهٔ موبایل'} error={errors.phone}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="tel"
              ltr
              inputMode="tel"
              aria-describedby={describedBy}
              invalid={invalid}
              value={phone}
              maxLength={20}
              autoComplete="tel"
              placeholder="09xx xxx xxxx"
              onChange={(e) => (setPhone(e.target.value), clear('phone'), clear('email'))}
            />
          )}
        </Field>
        {!partner && (
          <Field label="موضوع" required>
            {({ id }) => (
              <Select id={id} value={subject} onChange={(e) => setSubject(e.target.value)}>
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>
      {partner && (
        <FieldSet label="بستهٔ مورد نظر" required error={errors.pkg}>
          <Choices name="بستهٔ مورد نظر" value={pkg} onChange={(v) => (setPkg(v), clear('pkg'))} options={[...PACKAGES]} invalid={!!errors.pkg} />
        </FieldSet>
      )}
      <Field label={partner ? 'توضیحات' : 'پیام'} required error={errors.message} hint={partner ? 'رویداد خاصی مد نظرته؟ چه چیزی برای برندتون مهمه؟' : undefined}>
        {({ id, describedBy, invalid }) => (
          <Textarea
            id={id}
            rows={6}
            aria-describedby={describedBy}
            invalid={invalid}
            value={message}
            maxLength={5000}
            placeholder={partner ? '' : 'پیامت رو این‌جا بنویس…'}
            onChange={(e) => (setMessage(e.target.value), clear('message'))}
          />
        )}
      </Field>
      {/* bots fill every field; people never see this one */}
      <div className={styles.trap} aria-hidden="true">
        <label>
          وب‌سایت
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
        </label>
      </div>
      <p className={styles.note}>
        نام و راه تماسی که می‌نویسی فقط برای جواب دادن به همین پیام نگه داشته می‌شه (<Link href="/privacy">حریم خصوصی</Link>).
      </p>
      <FormError>{failed}</FormError>
      <div className={styles.foot}>
        <span className={styles.note}>{partner ? 'معمولاً تا سه روز کاری تماس می‌گیریم.' : 'معمولاً تا دو روز کاری جواب می‌دیم.'}</span>
        <Button type="submit" loading={busy}>
          <Icon name="send" size={17} />
          {partner ? 'ارسال درخواست' : 'ارسال پیام'}
        </Button>
      </div>
    </form>
  );
}
