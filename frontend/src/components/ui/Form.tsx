'use client';

import { useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { JALALI_MONTHS, faDigits, monthLength, toLatinDigits, type JDate } from '@/lib/fa';
import { Icon } from './Icon';
import styles from './Form.module.css';

interface FieldProps {
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  /** id of the control; generated when omitted and passed to children(id). */
  id?: string;
  className?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

/** Label + control + hint/error, wired with aria-describedby / aria-invalid. */
export function Field({ label, required, hint, error, id, className, children }: FieldProps) {
  const auto = useId();
  const cid = id ?? auto;
  const hintId = hint ? `${cid}-hint` : undefined;
  const errId = error ? `${cid}-err` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={cid} className={styles.label}>
        {label}
        {required && <span className={styles.req}> *</span>}
      </label>
      {children({ id: cid, describedBy, invalid: !!error })}
      {error && (
        <span id={errId} className={styles.error} role="alert">
          {error}
        </span>
      )}
      {hint && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
    </div>
  );
}

/** A group of controls (radio chips, date selects) labelled by a legend instead of <label for>. */
export function FieldSet({ label, required, hint, error, children, className }: Omit<FieldProps, 'children' | 'id'> & { children: ReactNode }) {
  const id = useId();
  return (
    <fieldset className={[styles.field, styles.fieldset, className].filter(Boolean).join(' ')} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}>
      <legend className={styles.label}>
        {label}
        {required && <span className={styles.req}> *</span>}
      </legend>
      {children}
      {error && (
        <span id={`${id}-err`} className={styles.error} role="alert">
          {error}
        </span>
      )}
      {hint && (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      )}
    </fieldset>
  );
}

type InputProps = ComponentProps<'input'> & { invalid?: boolean; ltr?: boolean };
export function Input({ invalid, ltr, className, ...rest }: InputProps) {
  return (
    <input
      className={[styles.input, ltr && styles.ltr, invalid && styles.invalid, className].filter(Boolean).join(' ')}
      dir={ltr ? 'ltr' : rest.dir}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}

export function Textarea({ invalid, className, ...rest }: ComponentProps<'textarea'> & { invalid?: boolean }) {
  return <textarea className={[styles.input, styles.textarea, invalid && styles.invalid, className].filter(Boolean).join(' ')} aria-invalid={invalid || undefined} {...rest} />;
}

export function Select({ invalid, className, children, ...rest }: ComponentProps<'select'> & { invalid?: boolean }) {
  return (
    <div className={styles.selectWrap}>
      <select className={[styles.input, styles.select, invalid && styles.invalid, className].filter(Boolean).join(' ')} aria-invalid={invalid || undefined} {...rest}>
        {children}
      </select>
      <Icon name="chevronDown" size={16} className={styles.chev} />
    </div>
  );
}

/** Radio buttons drawn as chips (دانشگاه، گرایش، وضعیت سکونت…). */
export function Choices<T extends string>({
  value,
  onChange,
  options,
  name,
  invalid,
}: {
  value: T | null;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  name: string;
  invalid?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = options.findIndex((o) => o.value === value);
  const move = (i: number) => {
    const n = (i + options.length) % options.length;
    onChange(options[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={name} aria-invalid={invalid || undefined} className={styles.choices}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (idx < 0 && i === 0) ? 0 : -1}
            className={`${styles.chip} ${on ? styles.chipOn : ''}`}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              // RTL: the visual "next" is to the left
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                move(i + 1);
              } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                move(i - 1);
              }
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A checkbox with its label; the label may hold links (a real <label>, so a link inside it stays a link). */
export function Checkbox({ checked, onChange, children, invalid }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; invalid?: boolean }) {
  return (
    <label className={styles.check}>
      <input type="checkbox" className={styles.checkInput} checked={checked} aria-invalid={invalid || undefined} onChange={(e) => onChange(e.target.checked)} />
      <span className={`${styles.box} ${checked ? styles.boxOn : ''} ${invalid ? styles.boxBad : ''}`} aria-hidden="true">
        {checked && <Icon name="check" size={14} strokeWidth={2.4} />}
      </span>
      <span>{children}</span>
    </label>
  );
}

/** An on/off switch with its label (a checkbox with role="switch", so screen readers say "on"/"off"). */
export function Switch({
  checked,
  onChange,
  children,
  disabled,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.switchRow}>
      <label className={styles.switch}>
        <input
          type="checkbox"
          role="switch"
          className={styles.switchInput}
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-h` : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className={`${styles.track} ${checked ? styles.trackOn : ''}`} aria-hidden="true" />
        <span>{children}</span>
      </label>
      {hint && (
        <span id={`${id}-h`} className={styles.hint}>
          {hint}
        </span>
      )}
    </div>
  );
}

export function OtpInput({
  value,
  onChange,
  length = 5,
  invalid,
  autoFocus,
  disabled,
  label = 'کد تأیید',
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  invalid?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');
  const set = (i: number, raw: string) => {
    const clean = toLatinDigits(raw).replace(/\D/g, '');
    if (!clean) {
      const next = value.slice(0, i) + value.slice(i + 1);
      onChange(next);
      return;
    }
    const merged = (value.slice(0, i) + clean).slice(0, length);
    onChange(merged);
    refs.current[Math.min(merged.length, length - 1)]?.focus();
  };
  return (
    <div className={styles.otp} dir="ltr" role="group" aria-label={label}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={`${styles.otpBox} ${d ? styles.otpFilled : ''} ${invalid ? styles.invalid : ''}`}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`رقم ${faDigits(i + 1)}`}
          maxLength={i === 0 ? length : 1}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !d && i > 0) {
              e.preventDefault();
              onChange(value.slice(0, i - 1));
              refs.current[i - 1]?.focus();
            } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
            else if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}

/** Jalali birth date as three selects (روز / ماه / سال), like the design. */
export function JalaliDateSelect({
  value,
  onChange,
  fromYear,
  toYear,
  invalid,
  idPrefix,
}: {
  value: Partial<JDate>;
  onChange: (v: Partial<JDate>) => void;
  fromYear: number;
  toYear: number;
  invalid?: boolean;
  idPrefix?: string;
}) {
  const days = value.y && value.m ? monthLength(value.y, value.m) : 31;
  const years = Array.from({ length: toYear - fromYear + 1 }, (_, i) => toYear - i);
  const num = (v: string) => (v ? Number(v) : undefined);
  return (
    <div className={styles.date}>
      <Select id={idPrefix ? `${idPrefix}-d` : undefined} aria-label="روز" invalid={invalid} value={value.d ?? ''} onChange={(e) => onChange({ ...value, d: num(e.target.value) })}>
        <option value="">روز</option>
        {Array.from({ length: days }, (_, i) => (
          <option key={i + 1} value={i + 1}>
            {faDigits(i + 1)}
          </option>
        ))}
      </Select>
      <Select aria-label="ماه" invalid={invalid} value={value.m ?? ''} onChange={(e) => onChange({ ...value, m: num(e.target.value) })}>
        <option value="">ماه</option>
        {JALALI_MONTHS.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </Select>
      <Select aria-label="سال" invalid={invalid} value={value.y ?? ''} onChange={(e) => onChange({ ...value, y: num(e.target.value) })}>
        <option value="">سال</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {faDigits(y)}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Red notice above a form (an error that isn't tied to one field). */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div className={styles.formError} role="alert">
      <Icon name="info" size={18} />
      <span>{children}</span>
    </div>
  );
}

export function FormNote({ children }: { children: ReactNode }) {
  return (
    <div className={styles.formNote}>
      <Icon name="info" size={18} />
      <span>{children}</span>
    </div>
  );
}
