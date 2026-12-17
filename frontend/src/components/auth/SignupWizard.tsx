'use client';

import { useFeatures } from '@/contexts/FeaturesContext';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits, isEmail, maskMobile, normalizeMobile, toLatinDigits } from '@/lib/fa';
import { mmss, useCountdown } from '@/lib/hooks';
import { clearTicket, readTicket, saveTicket } from '@/lib/signup-ticket';
import { DEGREE_LABEL, LAST_DEGREE_LABEL, RESIDENCY_LABEL, STUDENT_STATUS_LABEL, type OtpShape, type Profile, type Session, type VerifyOtpResult } from '@/lib/types';
import { safeNext } from '@/components/layout/nav';
import {
  EducationFields,
  PersonalFields,
  ResidenceFields,
  eduDto,
  eduFrom,
  emptyEdu,
  emptyPersonal,
  emptyRes,
  focusFirstError,
  hasErrors,
  personalDto,
  personalFrom,
  resDto,
  resFrom,
  validateEdu,
  validatePersonal,
  validateRes,
  withSpecialization,
  type EduErrors,
  type PersonalErrors,
  type ResErrors,
} from '../account/ProfileFields';
import { Button } from '../ui/Button';
import { Checkbox, Field, FormError, Input } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import styles from './Signup.module.css';
import { useAdopt, useApi } from '@/lib/query';

const STEPS = ['۱. اطلاعات شخصی', '۲. اطلاعات تحصیلی', '۳. محل سکونت', '۴. بررسی و ثبت'];

/**
 * Sign-up in four steps. The account is created at the end of step 1 (the API needs a verified phone, names and e-mail);
 * steps 2–3 are saved to the profile as they are completed, so a visitor who leaves halfway can finish later from here
 * or from the profile page.
 */
export function SignupWizard() {
  const { elections } = useFeatures();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { status, user, signIn, reload } = useAuth();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // step 1
  const [personal, setPersonal] = useState(emptyPersonal);
  const [pErr, setPErr] = useState<PersonalErrors>({});
  const [email, setEmail] = useState('');
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [ticket, setTicket] = useState<{ phone: string; signupToken: string } | null>(null);
  const [phoneRaw, setPhoneRaw] = useState('');
  const [codePhone, setCodePhone] = useState<string | null>(null); // number a code was sent to
  const [code, setCode] = useState('');
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const resendIn = useCountdown(resendAt);

  // steps 2–3
  const [edu, setEdu] = useState(emptyEdu);
  const [eErr, setEErr] = useState<EduErrors>({});
  const [specsExist, setSpecsExist] = useState(false);
  const [res, setRes] = useState(emptyRes);
  const [rErr, setRErr] = useState<ResErrors>({});

  // step 4
  const [profile, setProfile] = useState<Profile | null>(null);
  const [terms, setTerms] = useState(false);
  const [termsErr, setTermsErr] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const signedIn = status === 'user' && !!user;

  // where to start, decided once when the session is known (signing up later makes this visitor a user; that doesn't
  // restart the wizard): a new visitor may bring a verified phone from /login, a signed-in one resumes at the first
  // missing step once the profile has loaded
  const [startedAs, setStartedAs] = useState<'guest' | 'user' | null>(null);
  if (startedAs === null && status !== 'loading') {
    setStartedAs(status);
    if (status === 'guest') {
      const t = readTicket();
      if (t) setTicket({ phone: t.phone, signupToken: t.signupToken });
    }
  }
  // a signed-in visitor: the form starts from the saved profile (a form copy, fetched once)
  const stored = useApi<Profile>(startedAs === 'user' ? '/me/profile' : null, { manual: true });
  const complete = !!stored.data?.user.profileCompletedAt;
  useAdopt(stored.data, (pr) => {
    if (pr.user.profileCompletedAt) return; // nothing to fill in: on to where they were going (below)
    setPersonal(personalFrom(pr));
    setEmail(pr.user.email ?? '');
    setEdu(eduFrom(pr.education));
    setRes(resFrom(pr.residence));
    const s = !pr.user.birthDate ? 0 : !pr.education ? 1 : 2;
    setStep(s);
    setReached(s);
  });
  useEffect(() => {
    if (complete) router.replace(next);
  }, [complete, router, next]);
  const ready = startedAs === 'guest' || (startedAs === 'user' && ((!!stored.data && !complete) || !!stored.failed));
  const shownError = error ?? stored.failed;

  const goTo = (s: number) => {
    setStep(s);
    setReached((r) => Math.max(r, s));
    setError(null);
    requestAnimationFrame(() => {
      heading.current?.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  /* ---------------- step 1 helpers ---------------- */

  async function sendCode() {
    const p = normalizeMobile(phoneRaw);
    if (!p) {
      setPhoneErr('شمارهٔ موبایل معتبر نیست؛ مثل ۰۹۱۲۱۲۳۴۵۶۷');
      return;
    }
    setPhoneErr(null);
    setBusy(true);
    try {
      const r = await api<OtpShape>('/auth/otp/request', { json: { phone: p } });
      setCodePhone(p);
      setCode('');
      setResendAt(Date.now() + r.resendIn * 1000);
      toast.show(`کد تأیید به ${faDigits(maskMobile(p))} پیامک شد`);
    } catch (e) {
      if (e instanceof ApiError && e.retryAfter) setResendAt(Date.now() + e.retryAfter * 1000);
      setPhoneErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  /** Verified phone → signupToken, or an existing account (then we just sign in). */
  async function verifyPhone(): Promise<{ phone: string; signupToken: string } | 'existing' | null> {
    if (ticket) return ticket;
    if (!codePhone) {
      setPhoneErr(normalizeMobile(phoneRaw) ? 'اول «ارسال کد» را بزن' : 'شمارهٔ موبایل را وارد کن');
      return null;
    }
    const c = toLatinDigits(code).trim();
    if (!/^\d{5}$/.test(c)) {
      setCodeErr('کد ۵ رقمی پیامک‌شده را وارد کن');
      return null;
    }
    try {
      const r = await api<VerifyOtpResult>('/auth/otp/verify', { json: { phone: codePhone, code: c } });
      if (!r.isNew) {
        signIn(r);
        return 'existing';
      }
      const t = { phone: codePhone, signupToken: r.signupToken };
      saveTicket(t.phone, t.signupToken);
      setTicket(t);
      return t;
    } catch (e) {
      setCodeErr(errorText(e));
      return null;
    }
  }

  async function submitPersonal() {
    const pe = validatePersonal(personal);
    const ee = isEmail(email) ? null : 'ایمیل معتبر نیست';
    setPErr(pe);
    setEmailErr(ee);
    if (hasErrors(pe) || ee) {
      focusFirstError();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!signedIn) {
        const t = await verifyPhone();
        if (!t) return;
        if (t === 'existing') {
          toast.show('این شماره قبلاً حساب داشت؛ وارد حسابت شدی');
          const me = await reload();
          if (me?.profileCompletedAt) router.replace(next);
          else router.replace('/account/profile');
          return;
        }
        try {
          const s = await api<Session>('/auth/register', {
            json: { signupToken: t.signupToken, firstNameFa: personal.firstNameFa.trim(), lastNameFa: personal.lastNameFa.trim(), email: email.trim().toLowerCase() },
          });
          signIn(s);
          clearTicket();
        } catch (e) {
          if (e instanceof ApiError && e.code === 'email_taken') {
            setEmailErr(e.message);
            focusFirstError();
            return;
          }
          if (e instanceof ApiError && e.code === 'signup_expired') {
            clearTicket();
            setTicket(null);
            setCodePhone(null);
            setCode('');
            setCodeErr(e.message);
            return;
          }
          throw e;
        }
      }
      // identity + birth date (the account exists now)
      try {
        await api('/me/profile', { method: 'PATCH', json: personalDto(personal, { identity: true }) });
      } catch (e) {
        if (e instanceof ApiError && (e.code === 'id_taken' || e.code === 'one_id_only')) {
          setPErr(personal.foreign ? { foreignId: e.message } : { nationalCode: e.message });
          focusFirstError();
          return;
        }
        if (e instanceof ApiError && e.code === 'bad_birth_date') {
          setPErr({ birth: e.message });
          return;
        }
        throw e;
      }
      goTo(1);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitEducation() {
    const ee = validateEdu(edu, specsExist);
    setEErr(ee);
    if (hasErrors(ee)) {
      focusFirstError();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/me/education', { method: 'PUT', json: eduDto(edu) });
      goTo(2);
    } catch (e) {
      if (e instanceof ApiError && e.field) setEErr({ [e.field]: e.message });
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitResidence() {
    const re = validateRes(res, edu.studentStatus);
    setRErr(re);
    if (hasErrors(re)) {
      focusFirstError();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const pr = await api<Profile>('/me/residence', { method: 'PUT', json: resDto(res, edu.studentStatus) });
      setProfile(pr);
      goTo(3);
    } catch (e) {
      if (e instanceof ApiError && e.field) setRErr({ [e.field === 'poBox' ? 'postOrBox' : e.field]: e.message });
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!terms) {
      setTermsErr(true);
      return;
    }
    setBusy(true);
    try {
      await reload();
      toast.ok('ثبت‌نامت کامل شد؛ خوش اومدی!');
      router.replace(next);
    } finally {
      setBusy(false);
    }
  }

  const onNext = () => {
    if (step === 0) void submitPersonal();
    else if (step === 1) void submitEducation();
    else if (step === 2) void submitResidence();
    else void finish();
  };

  if (!ready) return <Loading />;

  return (
    <div className={styles.page}>
      <section className={styles.formCol}>
        <div className={styles.form}>
          <h1>ساخت حساب کاربری</h1>
          <ol className={styles.steps} aria-label="مراحل ثبت‌نام">
            {STEPS.map((label, i) => {
              const canGo = i <= reached && i !== step && (signedIn || i === 0);
              return (
                <li key={label}>
                  <button
                    type="button"
                    className={`${styles.step} ${i <= step ? styles.stepOn : ''}`}
                    aria-current={i === step ? 'step' : undefined}
                    disabled={!canGo}
                    onClick={() => goTo(i)}
                  >
                    <span className={styles.bar} />
                    <span className={styles.stepLabel}>{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <h2 ref={heading} tabIndex={-1} className={styles.stepTitle}>
            {STEPS[step]}
          </h2>

          <form
            className={styles.body}
            onSubmit={(e) => {
              e.preventDefault();
              onNext();
            }}
            noValidate
          >
            {step === 0 && (
              <>
                <PersonalFields
                  value={personal}
                  onChange={(p) => {
                    setPersonal(p);
                    setPErr({});
                  }}
                  errors={pErr}
                />
                <Field label="ایمیل" required error={emailErr} hint="اجباریه؛ گواهی‌ها و اطلاعیه‌ها به این آدرس میاد و بعد از ثبت‌نام با یه کد تأییدش می‌کنی">
                  {({ id, invalid, describedBy }) => (
                    <Input
                      id={id}
                      ltr
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailErr(null);
                      }}
                      invalid={invalid}
                      aria-describedby={describedBy}
                      readOnly={signedIn}
                    />
                  )}
                </Field>
                {signedIn ? (
                  <PhoneDone phone={user!.phone} />
                ) : ticket ? (
                  <PhoneDone phone={ticket.phone} />
                ) : (
                  <div className={styles.phoneRow}>
                    <Field label="شماره موبایل" required error={phoneErr} hint={!phoneErr && 'با همین شماره وارد سایت می‌شی'}>
                      {({ id, invalid, describedBy }) => (
                        <div className={styles.sendRow}>
                          <Input
                            id={id}
                            ltr
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="09xx xxx xxxx"
                            value={phoneRaw}
                            onChange={(e) => {
                              setPhoneRaw(e.target.value);
                              setPhoneErr(null);
                              if (codePhone) setCodePhone(null);
                            }}
                            invalid={invalid}
                            aria-describedby={describedBy}
                          />
                          <Button variant="secondary" onClick={() => void sendCode()} disabled={busy || resendIn > 0}>
                            {resendIn > 0 ? <span className="mono ltr">{mmss(resendIn)}</span> : codePhone ? 'ارسال دوباره' : 'ارسال کد'}
                          </Button>
                        </div>
                      )}
                    </Field>
                    <Field label="کد تأیید" required error={codeErr}>
                      {({ id, invalid }) => (
                        <Input
                          id={id}
                          ltr
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={5}
                          placeholder="_ _ _ _ _"
                          value={code}
                          disabled={!codePhone}
                          onChange={(e) => {
                            setCode(toLatinDigits(e.target.value).replace(/\D/g, ''));
                            setCodeErr(null);
                          }}
                          invalid={invalid}
                        />
                      )}
                    </Field>
                  </div>
                )}
              </>
            )}

            {step === 1 && (
              <EducationFields
                value={edu}
                onChange={(e) => {
                  setEdu(e);
                  setEErr({});
                }}
                errors={eErr}
                onSpecsKnown={setSpecsExist}
              />
            )}

            {step === 2 && (
              <ResidenceFields
                value={res}
                onChange={(r) => {
                  setRes(r);
                  setRErr({});
                }}
                errors={rErr}
                status={edu.studentStatus}
              />
            )}

            {step === 3 && profile && (
              <div className={styles.review}>
                <p>اطلاعاتت رو یه بار دیگه چک کن. بعد از ثبت، از پنل کاربری هم می‌تونی ویرایششون کنی.</p>
                <dl className={styles.summary}>
                  <Row k="نام" v={`${profile.user.firstNameFa} ${profile.user.lastNameFa}`} />
                  <Row k="موبایل" v={<span className="ltr">{faDigits(profile.user.phone)}</span>} />
                  <Row k="ایمیل" v={<span className="ltr">{profile.user.email}</span>} />
                  {profile.education && (
                    <>
                      <Row
                        k="دانشگاه"
                        v={profile.education.studentStatus === 'other_university' ? profile.education.universityName : STUDENT_STATUS_LABEL[profile.education.studentStatus]}
                      />
                      {profile.education.studentStatus !== 'not_student' ? (
                        <>
                          <Row k="دانشکده" v={profile.education.faculty?.nameFa ?? profile.education.facultyName} />
                          <Row k="رشته" v={profile.education.major?.nameFa} />
                          <Row k="مقطع" v={profile.education.degreeLevel ? DEGREE_LABEL[profile.education.degreeLevel] : '—'} />
                          {withSpecialization(profile.education.degreeLevel) && <Row k="گرایش" v={profile.education.specialization?.nameFa ?? '—'} />}
                        </>
                      ) : (
                        <Row k="آخرین مدرک" v={profile.education.lastDegree ? LAST_DEGREE_LABEL[profile.education.lastDegree] : '—'} />
                      )}
                    </>
                  )}
                  {profile.residence && (
                    <>
                      <Row k="استان و شهر" v={`${profile.residence.province.nameFa}، ${profile.residence.city.nameFa}`} />
                      <Row k="سکونت" v={profile.residence.residency ? RESIDENCY_LABEL[profile.residence.residency] : '—'} />
                      {profile.residence.residency === 'non_native' && <Row k="خوابگاه" v={profile.residence.dormitory?.nameFa ?? profile.residence.dormitoryOther} />}
                    </>
                  )}
                </dl>
                <Checkbox
                  checked={terms}
                  onChange={(v) => {
                    setTerms(v);
                    setTermsErr(false);
                  }}
                  invalid={termsErr}
                >
                  <span>
                    <Link href="/terms" target="_blank" className={styles.inlineLink}>
                      قوانین و حریم خصوصی
                    </Link>{' '}
                    رو خوندم و قبول دارم
                  </span>
                </Checkbox>
                {termsErr && <span className={styles.err}>برای ادامه باید قوانین را بپذیری</span>}
              </div>
            )}

            <FormError>{shownError}</FormError>

            <div className={styles.nav}>
              {step > 0 && signedIn ? (
                <Button variant="secondary" onClick={() => goTo(step - 1)} disabled={busy}>
                  قبلی
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" loading={busy}>
                {step === 3 ? 'ثبت‌نام' : 'مرحلهٔ بعد'}
              </Button>
            </div>
          </form>

          {!signedIn && (
            <span className={styles.foot}>
              قبلاً ثبت‌نام کردی؟ <Link href={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>وارد شو</Link>
            </span>
          )}
        </div>
      </section>

      <aside className={styles.aside} aria-label="معرفی">
        <h2>
          به جریان
          <br />
          <span>بپیوند</span>
        </h2>
        <ul>
          {['ثبت‌نام سریع در رویدادها با یه کلیک', 'تخفیف دوره‌ها برای اعضا', 'گواهی‌ها و بلیت‌هات یه جا', elections ? 'رأی در انتخابات شورای مرکزی' : 'کارت عضویت برای اعضا'].map(
            (t) => (
              <li key={t}>
                <Icon name="check" size={16} />
                {t}
              </li>
            ),
          )}
        </ul>
      </aside>
    </div>
  );
}

function PhoneDone({ phone }: { phone: string }) {
  return (
    <div className={styles.phoneDone}>
      <span>شماره موبایل</span>
      <strong className="ltr">{faDigits(phone)}</strong>
      <span className={styles.ok}>
        <Icon name="check" size={14} strokeWidth={2.2} />
        تأییدشده
      </span>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className={styles.sumRow}>
      <dt>{k}</dt>
      <dd>{v || '—'}</dd>
    </div>
  );
}
