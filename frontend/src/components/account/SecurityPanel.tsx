'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import { describeAgent, faDigits, isEmail, maskMobile, normalizeMobile, timeAgo, toLatinDigits } from '@/lib/fa';
import { mmss, useCountdown } from '@/lib/hooks';
import type { AuthSessionRow, Me, OtpShape } from '@/lib/types';
import { PasswordEye } from '../auth/LoginForm';
import { Button } from '../ui/Button';
import { Field, FormError, Input } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Panel } from './AccountShell';
import styles from './SecurityPanel.module.css';

export function SecurityPanel({ user, onUser }: { user: Me; onUser: (u: Me) => void }) {
  return (
    <Panel title="ورود و امنیت" id="security">
      <EmailRow user={user} onUser={onUser} />
      <PhoneRow user={user} onUser={onUser} />
      <PasswordRow user={user} onUser={onUser} />
      <Sessions />
    </Panel>
  );
}

/* ------------------------------------------------------------------ code-confirmed change (email / phone) */

interface ChangeProps {
  kind: 'email' | 'phone';
  initial: string;
  onDone: (u: Me) => void;
  onCancel: () => void;
}

function CodeChange({ kind, initial, onDone, onCancel }: ChangeProps) {
  const toast = useToast();
  const [value, setValue] = useState(initial);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const left = useCountdown(resendAt);

  const normalized = () => (kind === 'email' ? (isEmail(value) ? value.trim().toLowerCase() : null) : normalizeMobile(value));

  async function send() {
    const v = normalized();
    if (!v) {
      setError(kind === 'email' ? 'ایمیل معتبر نیست' : 'شمارهٔ موبایل معتبر نیست');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<OtpShape>(`/auth/${kind}/request`, { json: kind === 'email' ? { email: v } : { phone: v } });
      setSentTo(v);
      setCode('');
      setResendAt(Date.now() + r.resendIn * 1000);
    } catch (e) {
      if (e instanceof ApiError && e.retryAfter) setResendAt(Date.now() + e.retryAfter * 1000);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    const c = toLatinDigits(code).trim();
    if (!/^\d{5}$/.test(c) || !sentTo) {
      setError('کد ۵ رقمی را وارد کنید');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ user: Me }>(`/auth/${kind}/confirm`, { json: kind === 'email' ? { email: sentTo, code: c } : { phone: sentTo, code: c } });
      onDone(r.user);
      toast.ok(kind === 'email' ? 'ایمیل تأیید شد' : 'شمارهٔ موبایل تغییر کرد');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.change}>
      <div className={styles.changeRow}>
        <Field label={kind === 'email' ? 'ایمیل' : 'شمارهٔ موبایل جدید'}>
          {({ id }) => (
            <Input
              id={id}
              ltr
              type={kind === 'email' ? 'email' : 'tel'}
              inputMode={kind === 'email' ? 'email' : 'tel'}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setSentTo(null);
              }}
              placeholder={kind === 'email' ? 'name@example.com' : '09xx xxx xxxx'}
              autoFocus
            />
          )}
        </Field>
        <Button variant="secondary" onClick={() => void send()} disabled={busy || left > 0}>
          {left > 0 ? <span className="mono ltr">{mmss(left)}</span> : sentTo ? 'ارسال دوباره' : 'ارسال کد'}
        </Button>
      </div>
      {sentTo && (
        <div className={styles.changeRow}>
          <Field label="کد تأیید" hint={`کد به ${kind === 'phone' ? faDigits(maskMobile(sentTo)) : sentTo} فرستاده شد`}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                ltr
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={5}
                placeholder="_ _ _ _ _"
                value={code}
                onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, ''))}
                aria-describedby={describedBy}
                autoFocus
              />
            )}
          </Field>
          <Button onClick={() => void confirm()} loading={busy}>
            تأیید
          </Button>
        </div>
      )}
      <FormError>{error}</FormError>
      <button type="button" className={styles.cancel} onClick={onCancel}>
        انصراف
      </button>
    </div>
  );
}

function EmailRow({ user, onUser }: { user: Me; onUser: (u: Me) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.row}>
      <div className={styles.rowHead}>
        <div>
          <span className={styles.label}>ایمیل</span>
          <span className={`${styles.value} ltr`}>{user.email ?? '—'}</span>
          {user.email &&
            (user.emailVerifiedAt ? (
              <span className={styles.ok}>
                <Icon name="check" size={13} strokeWidth={2.2} /> تأییدشده
              </span>
            ) : (
              <span className={styles.warn}>تأیید نشده</span>
            ))}
        </div>
        {!open && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {user.email && !user.emailVerifiedAt ? 'تأیید ایمیل' : 'تغییر ایمیل'}
          </Button>
        )}
      </div>
      {open && (
        <CodeChange
          kind="email"
          initial={user.email ?? ''}
          onDone={(u) => {
            onUser({ ...user, ...u });
            setOpen(false);
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function PhoneRow({ user, onUser }: { user: Me; onUser: (u: Me) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.row}>
      <div className={styles.rowHead}>
        <div>
          <span className={styles.label}>شماره موبایل</span>
          <span className={`${styles.value} ltr`}>{faDigits(maskMobile(user.phone))}</span>
          <span className={styles.ok}>
            <Icon name="check" size={13} strokeWidth={2.2} /> تأییدشده
          </span>
        </div>
        {!open && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            تغییر شماره
          </Button>
        )}
      </div>
      {open && (
        <CodeChange
          kind="phone"
          initial=""
          onDone={(u) => {
            onUser({ ...user, ...u });
            setOpen(false);
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function PasswordRow({ user, onUser }: { user: Me; onUser: (u: Me) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) {
      setError('رمز عبور حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/auth/password', { json: user.hasPassword ? { currentPassword: current, newPassword: next } : { newPassword: next } });
      onUser({ ...user, hasPassword: true });
      toast.ok(user.hasPassword ? 'رمز عبور تغییر کرد؛ از دستگاه‌های دیگر خارج شدید' : 'رمز عبور ذخیره شد');
      setOpen(false);
      setCurrent('');
      setNext('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.row}>
      <div className={styles.rowHead}>
        <div>
          <span className={styles.label}>رمز عبور</span>
          <span className={styles.value}>{user.hasPassword ? 'تعیین شده است' : 'تعیین نشده؛ ورود تنها با کد پیامکی'}</span>
        </div>
        {!open && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {user.hasPassword ? 'تغییر رمز' : 'تعیین رمز'}
          </Button>
        )}
      </div>
      {open && (
        <form className={styles.change} onSubmit={save} noValidate>
          {/* lets password managers attach the new password to the right account */}
          <input type="text" autoComplete="username" value={user.phone} readOnly hidden />
          <div className={styles.changeRow}>
            {user.hasPassword && (
              <Field label="رمز فعلی">
                {({ id }) => (
                  <div style={{ position: 'relative' }}>
                    <Input
                      id={id}
                      ltr
                      type={show ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={current}
                      onChange={(e) => setCurrent(e.target.value)}
                      style={{ paddingLeft: 48 }}
                      autoFocus
                    />
                    <PasswordEye shown={show} onToggle={() => setShow((v) => !v)} />
                  </div>
                )}
              </Field>
            )}
            <Field label="رمز جدید" hint="دست‌کم ۸ کاراکتر، شامل حرف انگلیسی و عدد">
              {({ id, describedBy }) => (
                <div style={{ position: 'relative' }}>
                  <Input
                    id={id}
                    ltr
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                    aria-describedby={describedBy}
                    style={{ paddingLeft: 48 }}
                    autoFocus={!user.hasPassword}
                  />
                  <PasswordEye shown={show} onToggle={() => setShow((v) => !v)} />
                </div>
              )}
            </Field>
          </div>
          <FormError>{error}</FormError>
          <div className={styles.actions}>
            <Button type="submit" loading={busy}>
              ذخیرهٔ رمز
            </Button>
            <button type="button" className={styles.cancel} onClick={() => setOpen(false)}>
              انصراف
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ sessions */

function Sessions() {
  const toast = useToast();
  const [rows, setRows] = useState<AuthSessionRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () =>
    api<AuthSessionRow[]>('/auth/sessions')
      .then(setRows)
      .catch(() => setRows([]));
  useEffect(() => {
    void load();
  }, []);

  async function revoke(id: string) {
    setBusy(id);
    try {
      await api(`/auth/sessions/${id}`, { method: 'DELETE' });
      setRows((r) => r?.filter((s) => s.id !== id) ?? null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function revokeOthers() {
    setBusy('others');
    try {
      const r = await api<{ revoked: number }>('/auth/sessions/revoke-others', { method: 'POST' });
      toast.ok(`از ${faDigits(r.revoked)} دستگاه دیگر خارج شدید`);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  if (!rows) return null;
  const others = rows.filter((s) => !s.current).length;
  return (
    <div className={styles.sessions}>
      <div className={styles.sessHead}>
        <span className={styles.label}>دستگاه‌هایی که با آن‌ها وارد شده‌اید</span>
        {others > 0 && (
          <button type="button" className={styles.cancel} onClick={() => void revokeOthers()} disabled={busy === 'others'}>
            خروج از همهٔ دستگاه‌های دیگر
          </button>
        )}
      </div>
      {rows.map((s) => (
        <div key={s.id} className={styles.session}>
          <div>
            <span className={styles.value}>{describeAgent(s.userAgent)}</span>
            <span className={styles.meta}>{s.current ? 'همین دستگاه' : `ورود ${timeAgo(s.createdAt)}`}</span>
          </div>
          {s.current ? (
            <span className={styles.current}>
              <span className={styles.dot} /> فعلی
            </span>
          ) : (
            <Button variant="secondary" onClick={() => void revoke(s.id)} loading={busy === s.id}>
              خروج
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
