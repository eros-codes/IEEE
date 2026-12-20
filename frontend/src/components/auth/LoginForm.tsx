'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits, maskMobile, normalizeMobile, toLatinDigits } from '@/lib/fa';
import { mmss, useCountdown } from '@/lib/hooks';
import { saveTicket } from '@/lib/signup-ticket';
import type { OtpShape, Session, VerifyOtpResult } from '@/lib/types';
import { safeNext } from '@/components/layout/nav';
import { Button } from '../ui/Button';
import { Field, FormError, Input, OtpInput } from '../ui/Form';
import { Icon } from '../ui/Icon';
import styles from '@/app/(auth)/auth.module.css';

/** A moment `s` seconds from now (called from event handlers, never while rendering). */
const secondsFromNow = (s: number) => Date.now() + s * 1000;

type Mode = 'phone' | 'code' | 'password' | 'reset' | 'resetCode';

const TITLE: Record<Mode, string> = {
  phone: 'ورود به حساب',
  code: 'ورود به حساب',
  password: 'ورود با رمز عبور',
  reset: 'بازیابی رمز عبور',
  resetCode: 'رمز عبور جدید',
};

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { status, signIn } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>('phone');
  const [phoneRaw, setPhoneRaw] = useState('');
  const [phone, setPhone] = useState(''); // normalized, once a code was sent
  const [code, setCode] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const resendIn = useCountdown(resendAt);
  const submittedCode = useRef('');

  // already signed in (or just signed in): leave the page
  useEffect(() => {
    if (status === 'user') router.replace(next);
  }, [status, next, router]);

  const go = (m: Mode) => {
    setMode(m);
    setError(null);
    setFieldError(null);
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'otp_wait' && e.retryAfter) setResendAt(secondsFromNow(e.retryAfter));
    setError(errorText(e));
  };

  async function sendCode(purpose: 'login' | 'reset', target = phoneRaw) {
    const p = normalizeMobile(target);
    if (!p) {
      setFieldError('شمارهٔ موبایل معتبر نیست؛ مانند ۰۹۱۲۱۲۳۴۵۶۷');
      return;
    }
    setBusy(true);
    setError(null);
    setFieldError(null);
    try {
      const r = await api<OtpShape>(purpose === 'login' ? '/auth/otp/request' : '/auth/password/reset/request', { json: { phone: p } });
      setPhone(p);
      setCode('');
      submittedCode.current = '';
      setResendAt(secondsFromNow(r.resendIn));
      setMode(purpose === 'login' ? 'code' : 'resetCode');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function verify(c = code) {
    if (c.length !== 5 || busy) return;
    submittedCode.current = c;
    setBusy(true);
    setError(null);
    try {
      const r = await api<VerifyOtpResult>('/auth/otp/verify', { json: { phone, code: c } });
      if (r.isNew) {
        saveTicket(phone, r.signupToken);
        router.push(`/signup${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`);
        return;
      }
      signIn(r);
      toast.ok(`${r.user.firstNameFa} گرامی، خوش آمدید`);
    } catch (e) {
      fail(e);
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  // submit by itself when the 5th digit lands (also after a paste or SMS autofill)
  useEffect(() => {
    if (mode === 'code' && code.length === 5 && code !== submittedCode.current) void verify(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, mode]);

  async function passwordLogin(e: React.FormEvent) {
    e.preventDefault();
    const id = toLatinDigits(login.trim());
    if (!id || !password) {
      setError('شمارهٔ موبایل (یا ایمیل) و رمز عبور را وارد کنید');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<Session>('/auth/login', { json: { login: normalizeMobile(id) ?? id, password } });
      signIn(r);
      toast.ok(`${r.user.firstNameFa} گرامی، خوش آمدید`);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 5) {
      setError('کد ۵ رقمی پیامک‌شده را وارد کنید');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setFieldError('رمز عبور حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد');
      return;
    }
    setBusy(true);
    setError(null);
    setFieldError(null);
    try {
      await api('/auth/password/reset', { json: { phone, code, newPassword } });
      toast.ok('رمز عبور تغییر کرد؛ اکنون با رمز جدید وارد شوید');
      setLogin(phone);
      setPassword('');
      setCode('');
      go('password');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const resend = (purpose: 'login' | 'reset') => (
    <div className={styles.row}>
      <button type="button" className={styles.linkBtn} onClick={() => go(purpose === 'login' ? 'phone' : 'reset')}>
        ویرایش شماره
      </button>
      {resendIn > 0 ? (
        <span className={styles.timer}>
          ارسال دوباره تا <span className="mono ltr">{mmss(resendIn)}</span>
        </span>
      ) : (
        <button type="button" className={styles.linkBtn} disabled={busy} onClick={() => void sendCode(purpose, phone)}>
          ارسال دوبارهٔ کد
        </button>
      )}
    </div>
  );

  return (
    <div className={styles.center}>
      <div className={styles.card}>
        <h1>{TITLE[mode]}</h1>

        {mode === 'phone' && (
          <form
            className={styles.stack}
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode('login');
            }}
            noValidate
          >
            <Field label="شماره موبایل" required hint={!fieldError && 'کد تأیید ۵ رقمی برای شما پیامک می‌شود'} error={fieldError}>
              {({ id, describedBy, invalid }) => (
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
                    setFieldError(null);
                  }}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoFocus
                />
              )}
            </Field>
            <FormError>{error}</FormError>
            <Button type="submit" size="lg" full loading={busy}>
              دریافت کد
            </Button>
            <div className={styles.alt}>یا</div>
            <Button variant="secondary" full onClick={() => go('password')}>
              ورود با رمز عبور
            </Button>
          </form>
        )}

        {mode === 'code' && (
          <form
            className={styles.stack}
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <p className={styles.lead}>
              کد ارسال‌شده به <span className="ltr">{faDigits(maskMobile(phone))}</span> را وارد کنید.
            </p>
            <OtpInput value={code} onChange={setCode} invalid={!!error} autoFocus disabled={busy} />
            {resend('login')}
            <FormError>{error}</FormError>
            <Button type="submit" size="lg" full loading={busy} disabled={code.length !== 5}>
              ورود
            </Button>
          </form>
        )}

        {mode === 'password' && (
          <form className={styles.stack} onSubmit={passwordLogin} noValidate>
            <Field label="شماره موبایل یا ایمیل" required>
              {({ id }) => <Input id={id} ltr autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} autoFocus />}
            </Field>
            <Field label="رمز عبور" required>
              {({ id }) => (
                <div style={{ position: 'relative' }}>
                  <Input
                    id={id}
                    ltr
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ paddingLeft: 48 }}
                  />
                  <PasswordEye shown={showPw} onToggle={() => setShowPw((v) => !v)} />
                </div>
              )}
            </Field>
            <FormError>{error}</FormError>
            <Button type="submit" size="lg" full loading={busy}>
              ورود
            </Button>
            <div className={styles.row}>
              <button type="button" className={styles.linkBtn} onClick={() => go('phone')}>
                ورود با کد پیامکی
              </button>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  if (normalizeMobile(login)) setPhoneRaw(login);
                  go('reset');
                }}
              >
                رمز را فراموش کرده‌ام
              </button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form
            className={styles.stack}
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode('reset');
            }}
            noValidate
          >
            <p className={styles.lead}>شمارهٔ موبایل حساب خود را وارد کنید تا کدی برای شما ارسال شود. با آن کد می‌توانید رمز جدید تعیین کنید.</p>
            <Field label="شماره موبایل" required error={fieldError}>
              {({ id, invalid }) => (
                <Input
                  id={id}
                  ltr
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09xx xxx xxxx"
                  value={phoneRaw}
                  onChange={(e) => setPhoneRaw(e.target.value)}
                  invalid={invalid}
                  autoFocus
                />
              )}
            </Field>
            <FormError>{error}</FormError>
            <Button type="submit" size="lg" full loading={busy}>
              دریافت کد
            </Button>
            <button type="button" className={styles.linkBtn} onClick={() => go('password')}>
              بازگشت به ورود
            </button>
          </form>
        )}

        {mode === 'resetCode' && (
          <form className={styles.stack} onSubmit={resetPassword} noValidate>
            <p className={styles.lead}>
              اگر این شماره حساب کاربری داشته باشد، کدی به <span className="ltr">{faDigits(maskMobile(phone))}</span> ارسال شد.
            </p>
            <OtpInput value={code} onChange={setCode} autoFocus />
            {resend('reset')}
            <Field label="رمز عبور جدید" required hint="دست‌کم ۸ کاراکتر، شامل حرف انگلیسی و عدد. پس از تغییر، از همهٔ دستگاه‌ها خارج می‌شوید." error={fieldError}>
              {({ id, describedBy, invalid }) => (
                <div style={{ position: 'relative' }}>
                  <Input
                    id={id}
                    ltr
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    style={{ paddingLeft: 48 }}
                  />
                  <PasswordEye shown={showPw} onToggle={() => setShowPw((v) => !v)} />
                </div>
              )}
            </Field>
            <FormError>{error}</FormError>
            <Button type="submit" size="lg" full loading={busy}>
              ذخیرهٔ رمز جدید
            </Button>
          </form>
        )}

        <span className={styles.foot}>
          حساب کاربری ندارید؟ <Link href="/signup">ثبت‌نام کنید</Link>
        </span>
      </div>
    </div>
  );
}

export function PasswordEye({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? 'پنهان کردن رمز' : 'نمایش رمز'}
      aria-pressed={shown}
      style={{
        position: 'absolute',
        left: 4,
        top: 2,
        width: 44,
        height: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: 0,
        background: 'transparent',
        color: 'var(--muted)',
        cursor: 'pointer',
      }}
    >
      <Icon name={shown ? 'eyeOff' : 'eye'} size={18} />
    </button>
  );
}
