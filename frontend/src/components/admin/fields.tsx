'use client';

import { useRef, useState } from 'react';
import { errorText, upload } from '@/lib/api';
import { faDigits, isoToJalali, jalaliText, jalaliToIso, parseJalali, tehranParts, tehranToIso } from '@/lib/fa';
import { Button } from '../ui/Button';
import { Cover } from '../ui/Cover';
import { Field, FieldSet, Input } from '../ui/Form';
import { Icon } from '../ui/Icon';
import styles from './fields.module.css';

/* ───────────── dates (Jalali, Tehran time) ───────────── */

export interface DateTime {
  date: string;
  time: string;
}
/** ISO timestamp → the two inputs' text (Tehran time, Persian digits). */
export const toDateTime = (iso: string | null | undefined): DateTime => {
  const p = tehranParts(iso);
  return p ? { date: jalaliText(p.date), time: faDigits(p.time) } : { date: '', time: '' };
};
/** The two inputs → ISO (null when the date is empty; 'bad' when it can't be read). */
export const fromDateTime = (v: DateTime, defaultTime = '00:00'): string | null | 'bad' => {
  if (!v.date.trim()) return null;
  const j = parseJalali(v.date);
  return (j && tehranToIso(j, v.time.trim() || defaultTime)) || 'bad';
};
/** A date column ("1405-09-14" stored as a calendar day) ⇄ Jalali text. */
export const dayToText = (iso: string | null | undefined) => jalaliText(isoToJalali(iso));
export const textToDay = (text: string): string | null | 'bad' => {
  if (!text.trim()) return null;
  const j = parseJalali(text);
  return (j && jalaliToIso(j)) || 'bad';
};

/** A Jalali date and a clock time, read as Tehran time. */
export function DateTimeField({
  label,
  hint,
  value,
  error,
  required,
  onChange,
}: {
  label: string;
  hint?: string;
  value: DateTime;
  error?: string | null;
  required?: boolean;
  onChange: (v: DateTime) => void;
}) {
  return (
    <FieldSet label={label} hint={hint} error={error} required={required}>
      <div className={styles.dateTime}>
        <Input
          aria-label={`${label} — تاریخ`}
          ltr
          placeholder="۱۴۰۵/۰۹/۱۴"
          value={value.date}
          maxLength={12}
          invalid={!!error}
          onChange={(e) => onChange({ ...value, date: e.target.value })}
          onBlur={() => {
            const j = parseJalali(value.date);
            if (j) onChange({ ...value, date: jalaliText(j) });
          }}
        />
        <Input
          aria-label={`${label} — ساعت`}
          ltr
          placeholder="۱۰:۰۰"
          inputMode="numeric"
          value={value.time}
          maxLength={5}
          invalid={!!error}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
          className={styles.time}
        />
      </div>
    </FieldSet>
  );
}

/** A Jalali calendar day. */
export function DateField({
  label,
  hint,
  value,
  error,
  required,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  error?: string | null;
  required?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label} hint={hint} error={error} required={required}>
      {({ id, describedBy, invalid }) => (
        <Input
          id={id}
          ltr
          placeholder="۱۴۰۵/۰۹/۱۴"
          value={value}
          maxLength={12}
          aria-describedby={describedBy}
          invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const j = parseJalali(value);
            if (j) onChange(jalaliText(j));
          }}
        />
      )}
    </Field>
  );
}

/* ───────────── uploads ───────────── */

export type UploadKind = 'image' | 'pdf' | 'audio' | 'clip';
const RULES: Record<UploadKind, { accept: string; types: RegExp; max: number; label: string }> = {
  image: { accept: 'image/jpeg,image/png,image/webp', types: /^image\/(jpeg|png|webp)$/, max: 10 * 1024 ** 2, label: 'عکس JPG، PNG یا WebP تا ۱۰ مگابایت' },
  pdf: { accept: 'application/pdf', types: /^application\/pdf$/, max: 80 * 1024 ** 2, label: 'PDF تا ۸۰ مگابایت' },
  audio: { accept: 'audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a', types: /^audio\/(mpeg|mp4|x-m4a|mp3)$/, max: 300 * 1024 ** 2, label: 'MP3 یا M4A تا ۳۰۰ مگابایت' },
  clip: { accept: 'video/mp4,.mp4', types: /^video\/mp4$/, max: 300 * 1024 ** 2, label: 'ویدیوی MP4 (کدک H.264) تا ۳۰۰ مگابایت' },
};

/**
 * Upload one file to /admin/uploads/<kind> and keep its URL. Shows the picture (images) or a link (PDF, audio),
 * a progress bar for big files, and a remove button. onFile hands the chosen file to the form (e.g. to read an audio's length).
 */
export function UploadField({
  kind,
  label,
  value,
  onChange,
  required,
  hint,
  error,
  onFile,
  onResult,
  wide,
}: {
  kind: UploadKind;
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  required?: boolean;
  hint?: string;
  error?: string | null;
  onFile?: (f: File) => void;
  /** what the upload answered besides the URL (a clip's length) */
  onResult?: (r: { url: string; durationSeconds?: number | null }) => void;
  wide?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const r = RULES[kind];
  const send = async (f: File) => {
    setErr(null);
    if (!r.types.test(f.type) && !(kind === 'audio' && /\.(mp3|m4a)$/i.test(f.name))) return setErr(`فقط ${r.label}`);
    if (f.size > r.max) return setErr(`حجم بیشتر از حده: ${r.label}`);
    onFile?.(f);
    abort.current = new AbortController();
    setProgress(0);
    try {
      const up = await upload<{ url: string; durationSeconds?: number | null }>(`/admin/uploads/${kind}`, f, { onProgress: setProgress, signal: abort.current.signal });
      onChange(up.url);
      onResult?.(up);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr(errorText(e));
    } finally {
      setProgress(null);
      abort.current = null;
      if (input.current) input.current.value = '';
    }
  };
  const shown = error ?? err;
  return (
    <FieldSet label={label} required={required} hint={hint ?? r.label} error={shown} className={wide ? styles.wide : undefined}>
      <div className={styles.upload}>
        {kind === 'image' ? (
          <Cover src={value} className={styles.preview} label="" />
        ) : value ? (
          <a href={value} target="_blank" rel="noopener noreferrer" className={styles.fileLink}>
            <Icon name={kind === 'pdf' ? 'file' : kind === 'clip' ? 'play' : 'mic'} size={18} />
            <span className="ltr">{decodeURIComponent(value.split('/').pop() ?? '')}</span>
          </a>
        ) : (
          <span className={styles.none}>هنوز فایلی نیست</span>
        )}
        <div className={styles.uploadBtns}>
          {progress !== null ? (
            <>
              <span className={styles.bar} role="progressbar" aria-label="پیشرفت آپلود" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </span>
              <span className={styles.pct}>{faDigits(Math.round(progress * 100))}٪</span>
              <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
                لغو
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => input.current?.click()}>
                <Icon name="upload" size={15} />
                {value ? 'تغییر' : 'آپلود'}
              </Button>
              {value && (
                <Button size="sm" variant="ghost" onClick={() => onChange(null)} aria-label={`حذف ${label}`}>
                  حذف
                </Button>
              )}
            </>
          )}
        </div>
        <input ref={input} type="file" accept={r.accept} hidden onChange={(e) => e.target.files?.[0] && void send(e.target.files[0])} aria-label={label} />
      </div>
    </FieldSet>
  );
}

/** An audio file's length in seconds, read by the browser (null when it can't tell). */
export function audioSeconds(f: File): Promise<number | null> {
  return new Promise((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(f);
    const done = (v: number | null) => (URL.revokeObjectURL(url), resolve(v));
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration) : null);
    a.onerror = () => done(null);
    a.src = url;
    setTimeout(() => done(null), 8000);
  });
}
