'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import type { FormFieldRow, MyRegistration, Quote } from '@/lib/content-types';
import { TIER_LABEL } from '@/lib/tiers';
import { TYPE_LABEL } from '@/lib/events';
import { faDigits, isFree, toLatinDigits, toman } from '@/lib/fa';
import { copyText } from '@/lib/hooks';
import { Button } from '@/components/ui/Button';
import { Checkbox, Choices, Field, FieldSet, FormError, FormNote, Input, Select, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import type { BoxEvent } from './RegisterBox';
import styles from './RegisterModal.module.css';
import { type Body } from '@/lib/api-contract';

export interface Registered {
  registration: MyRegistration;
  team: { id: string; name: string; inviteCode?: string } | null;
  payUrl?: string;
}

type Answer = string | string[] | boolean;
const FILE_MAX = 10 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/**
 * Registration for one event: team (create or join), the event's own questions, then the price with an optional
 * discount code. Free → confirmed here; paid → straight to the bank; full → waitlist.
 */
export function RegisterModal({ event: e, onClose, onDone }: { event: BoxEvent; onClose: () => void; onDone: (r: Registered | null) => void }) {
  const toast = useToast();
  const waitlist = e.registration.state === 'waitlist';
  const [teamMode, setTeamMode] = useState<'create' | 'join'>('create');
  const [teamName, setTeamName] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [done, setDone] = useState<Registered | null>(null);
  const firstBad = useRef<string | null>(null);

  useEffect(() => {
    let off = false;
    api<Quote>(`/events/${encodeURIComponent(e.slug)}/quote`, { json: {} })
      .then((q) => !off && setQuote(q))
      .catch(() => !off && setQuoteFailed(true));
    return () => {
      off = true;
    };
  }, [e.slug]);

  const set = (id: string, v: Answer) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((x) => (x[id] ? { ...x, [id]: '' } : x));
  };

  const applyCode = async () => {
    const c = toLatinDigits(code).trim().toUpperCase();
    if (!c) return setCodeErr('کد تخفیف را وارد کنید');
    setApplying(true);
    setCodeErr(null);
    try {
      setQuote(await api<Quote>(`/events/${encodeURIComponent(e.slug)}/quote`, { json: { discountCode: c } }));
      setCode(c);
    } catch (err) {
      setCodeErr(errorText(err));
    } finally {
      setApplying(false);
    }
  };
  const removeCode = async () => {
    setCode('');
    setCodeErr(null);
    setQuote(await api<Quote>(`/events/${encodeURIComponent(e.slug)}/quote`, { json: {} }).catch(() => quote));
  };

  const validate = () => {
    const bad: Record<string, string> = {};
    if (e.isTeamBased) {
      if (teamMode === 'create' && teamName.trim().length < 2) bad.teamName = 'نام تیم باید دست‌کم ۲ حرف باشد';
      if (teamMode === 'join' && toLatinDigits(teamCode).trim().length < 4) bad.teamCode = 'کد دعوتی را که سرگروه ارسال کرده است وارد کنید';
    }
    for (const f of e.formFields) {
      const v = answers[f.id];
      const empty = v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length);
      if (f.isRequired && empty) bad[f.id] = f.fieldType === 'checkbox' ? 'تأیید این مورد الزامی است' : f.fieldType === 'file' ? 'فایل را ارسال کنید' : 'این مورد الزامی است';
      else if (!empty && f.fieldType === 'number' && !Number.isFinite(Number(toLatinDigits(String(v))))) bad[f.id] = 'عدد وارد کنید';
      else if (!empty && f.fieldType === 'text' && String(v).trim().length > 300) bad[f.id] = 'حداکثر ۳۰۰ کاراکتر';
      else if (!empty && f.fieldType === 'textarea' && String(v).trim().length > 3000) bad[f.id] = 'حداکثر ۳۰۰۰ کاراکتر';
    }
    setErrors(bad);
    firstBad.current = Object.keys(bad)[0] ?? null;
    return !firstBad.current;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormErr(null);
    if (!validate()) {
      document.getElementById(`rf-${firstBad.current}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await api<Registered>(`/events/${encodeURIComponent(e.slug)}/register`, {
        json: {
          answers: e.formFields
            .filter((f) => answers[f.id] !== undefined && answers[f.id] !== '')
            .map((f) => ({
              fieldId: f.id,
              value: f.fieldType === 'number' ? toLatinDigits(String(answers[f.id])) : f.fieldType === 'checkbox' ? (answers[f.id] ? 'true' : 'false') : answers[f.id],
            })),
          discountCode: !waitlist && quote?.discount ? quote.discount.code : undefined,
          team: e.isTeamBased
            ? teamMode === 'create'
              ? { mode: 'create', name: teamName.trim() }
              : { mode: 'join', code: toLatinDigits(teamCode).trim().toUpperCase() }
            : undefined,
        } satisfies Body<'RegisterDto'>,
      });
      onDone(r);
      if (r.payUrl) {
        window.location.assign(r.payUrl);
        return; // stay busy while the browser leaves
      }
      setDone(r);
      setBusy(false);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) {
        const fid = (err.details as { fieldId?: string } | undefined)?.fieldId;
        if (fid) {
          setErrors((x) => ({ ...x, [fid]: err.message.replace(/^«[^»]*»:\s*/, '') }));
          document.getElementById(`rf-${fid}`)?.focus();
          return;
        }
        if (err.code === 'team_name_taken') return setErrors((x) => ({ ...x, teamName: err.message }));
        if (err.code === 'team_code' || err.code === 'team_full') return setErrors((x) => ({ ...x, teamCode: err.message }));
        if (err.code === 'already_registered' || err.code.startsWith('registration_')) {
          toast.error(err.message);
          onDone(null);
          onClose();
          return;
        }
      }
      setFormErr(errorText(err));
    }
  };

  const title = done ? (done.registration.status === 'waitlisted' ? 'به فهرست انتظار افزوده شدید' : 'ثبت‌نام شما قطعی شد') : `ثبت‌نام در ${e.titleFa}`;
  const paid = quote ? !isFree(quote.amount) : !isFree(e.price);

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={title}
      wide
      footer={
        done ? (
          <>
            <span />
            <Button onClick={onClose}>بستن</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              انصراف
            </Button>
            <Button type="submit" form="reg-form" loading={busy} size="lg">
              {waitlist ? 'ورود به فهرست انتظار' : paid ? 'ادامه و پرداخت' : 'ثبت‌نام قطعی'}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <Done r={done} e={e} />
      ) : (
        <form id="reg-form" onSubmit={submit} noValidate className={styles.form}>
          {waitlist && (
            <FormNote>
              ظرفیت تکمیل شده است؛ با این فرم وارد فهرست انتظار می‌شوید. در صورت خالی شدن ظرفیت پیامک دریافت می‌کنید{paid ? ' و ۲۴ ساعت برای پرداخت فرصت دارید' : ''}.
            </FormNote>
          )}

          {e.isTeamBased && (
            <section className={styles.section} aria-labelledby="rs-team">
              <h3 id="rs-team">تیم خود را بسازید یا به تیمی بپیوندید</h3>
              <Choices
                name="تیم"
                value={teamMode}
                onChange={(v) => {
                  setTeamMode(v);
                  setErrors((x) => ({ ...x, teamName: '', teamCode: '' }));
                }}
                options={[
                  { value: 'create', label: 'ساخت تیم جدید' },
                  { value: 'join', label: 'پیوستن با کد دعوت' },
                ]}
              />
              {teamMode === 'create' ? (
                <>
                  <Field
                    label="نام تیم"
                    required
                    error={errors.teamName}
                    id="rf-teamName"
                    hint={e.minTeamSize && e.maxTeamSize ? `هر تیم ${faDigits(e.minTeamSize)} تا ${faDigits(e.maxTeamSize)} نفر` : undefined}
                  >
                    {(p) => (
                      <Input
                        id={p.id}
                        aria-describedby={p.describedBy}
                        invalid={p.invalid}
                        value={teamName}
                        maxLength={150}
                        placeholder="برای نمونه Volt Riders"
                        onChange={(x) => {
                          setTeamName(x.target.value);
                          setErrors((o) => ({ ...o, teamName: '' }));
                        }}
                      />
                    )}
                  </Field>
                  <div className={styles.teamHint}>
                    <Icon name="users" size={20} />
                    <span>
                      پس از ساخت تیم، کد دعوتی دریافت می‌کنید که آن را برای هم‌تیمی‌ها می‌فرستید؛ هر یک از آنان با همان کد ثبت‌نام می‌کنند{paid ? ' و سهم خود را می‌پردازند' : ''}.
                    </span>
                  </div>
                </>
              ) : (
                <Field label="کد دعوت تیم" required error={errors.teamCode} id="rf-teamCode" hint="کد را از سرگروه تیم خود دریافت کنید.">
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      invalid={p.invalid}
                      ltr
                      value={teamCode}
                      maxLength={20}
                      placeholder="RT7K2Q"
                      autoCapitalize="characters"
                      onChange={(x) => {
                        setTeamCode(x.target.value);
                        setErrors((o) => ({ ...o, teamCode: '' }));
                      }}
                    />
                  )}
                </Field>
              )}
            </section>
          )}

          {e.formFields.length > 0 && (
            <section className={styles.section} aria-labelledby="rs-form">
              <h3 id="rs-form">فرم اختصاصی {TYPE_LABEL[e.eventType]}</h3>
              <div className={styles.fields}>
                {e.formFields.map((f) => (
                  <Question key={f.id} f={f} value={answers[f.id]} error={errors[f.id]} onChange={(v) => set(f.id, v)} />
                ))}
              </div>
            </section>
          )}

          {!waitlist && (
            <section className={styles.summary} aria-labelledby="rs-pay" aria-busy={!quote && !quoteFailed}>
              <h3 id="rs-pay">خلاصهٔ پرداخت</h3>
              {!quote ? (
                quoteFailed ? (
                  <p className={styles.muted}>مبلغ نهایی هنگام پرداخت نمایش داده می‌شود.</p>
                ) : (
                  <Spinner size={18} />
                )
              ) : (
                <>
                  <dl className={styles.rows}>
                    <div>
                      <dt>{e.isTeamBased ? 'ورودی هر نفر' : 'هزینهٔ شرکت'}</dt>
                      <dd>{isFree(quote.price) ? 'رایگان' : toman(quote.price)}</dd>
                    </div>
                    {quote.isMember && quote.memberPrice !== null && BigInt(quote.memberPrice) < BigInt(quote.price) && (
                      <div className={styles.off}>
                        <dt>تخفیف اعضای انجمن</dt>
                        <dd>−{toman(BigInt(quote.price) - BigInt(quote.memberPrice))}</dd>
                      </div>
                    )}
                    {quote.tier && (
                      <div className={styles.off}>
                        <dt>تخفیف سطح {TIER_LABEL[quote.tier.kind]}</dt>
                        <dd>−{toman(quote.tier.off)}</dd>
                      </div>
                    )}
                    {quote.discount && (
                      <div className={styles.off}>
                        <dt>
                          کد <span className="mono ltr">{quote.discount.code}</span>
                          <button type="button" className={styles.linkBtn} onClick={removeCode}>
                            حذف
                          </button>
                        </dt>
                        <dd>−{toman(quote.discount.off)}</dd>
                      </div>
                    )}
                  </dl>
                  <div className={styles.total}>
                    <span>مبلغ نهایی</span>
                    <strong>{isFree(quote.amount) ? 'رایگان' : toman(quote.amount)}</strong>
                  </div>
                  {!quote.isMember && quote.memberPrice !== null && BigInt(quote.memberPrice) < BigInt(quote.price) && (
                    <p className={styles.muted}>
                      اعضا {isFree(quote.memberPrice) ? 'رایگان' : toman(quote.memberPrice)} می‌پردازند.{' '}
                      <Link href="/account/membership" className={styles.link}>
                        درخواست عضویت
                      </Link>
                    </p>
                  )}
                  {!isFree(quote.base) && !quote.discount && (
                    <div className={styles.discount}>
                      <label htmlFor="rf-code" className="sr-only">
                        کد تخفیف
                      </label>
                      <Input
                        id="rf-code"
                        ltr
                        value={code}
                        placeholder="کد تخفیف"
                        maxLength={40}
                        invalid={!!codeErr}
                        aria-describedby={codeErr ? 'rf-code-err' : undefined}
                        onChange={(x) => {
                          setCode(x.target.value);
                          setCodeErr(null);
                        }}
                        onKeyDown={(x) => {
                          if (x.key === 'Enter') {
                            x.preventDefault();
                            void applyCode();
                          }
                        }}
                      />
                      <Button variant="secondary" onClick={applyCode} loading={applying}>
                        اعمال
                      </Button>
                    </div>
                  )}
                  {codeErr && (
                    <span id="rf-code-err" className={styles.err} role="alert">
                      {codeErr}
                    </span>
                  )}
                  {!isFree(quote.amount) && <p className={styles.muted}>با زدن دکمه به درگاه زرین‌پال منتقل می‌شوید؛ جای شما تا پایان پرداخت رزرو می‌شود.</p>}
                </>
              )}
            </section>
          )}

          <FormError>{formErr}</FormError>
        </form>
      )}
    </Modal>
  );
}

function Question({ f, value, error, onChange }: { f: FormFieldRow; value: Answer | undefined; error?: string; onChange: (v: Answer) => void }) {
  const id = `rf-${f.id}`;
  const opts = f.options ?? [];
  const wide = f.fieldType === 'textarea' || f.fieldType === 'file' || f.fieldType === 'checkbox' || f.fieldType === 'multiselect';
  if (f.fieldType === 'checkbox')
    return (
      <div className={styles.wide}>
        <Checkbox checked={value === true} onChange={onChange} invalid={!!error}>
          {f.labelFa}
          {f.isRequired && <span className={styles.req}> *</span>}
        </Checkbox>
        {error && (
          <span className={styles.err} role="alert">
            {error}
          </span>
        )}
      </div>
    );
  if (f.fieldType === 'multiselect') {
    const list = Array.isArray(value) ? value : [];
    return (
      <FieldSet label={f.labelFa} required={f.isRequired} error={error} className={styles.wide} hint="هر تعداد گزینه که لازم است انتخاب کنید">
        <div className={styles.multi} id={id} tabIndex={-1}>
          {opts.map((o) => (
            <Checkbox key={o} checked={list.includes(o)} onChange={(on) => onChange(on ? [...list, o] : list.filter((x) => x !== o))}>
              {o}
            </Checkbox>
          ))}
        </div>
      </FieldSet>
    );
  }
  if (f.fieldType === 'file') return <FileQuestion f={f} value={typeof value === 'string' ? value : ''} error={error} onChange={onChange} />;
  return (
    <Field label={f.labelFa} required={f.isRequired} error={error} id={id} className={wide ? styles.wide : undefined}>
      {(p) =>
        f.fieldType === 'textarea' ? (
          <Textarea
            id={p.id}
            aria-describedby={p.describedBy}
            invalid={p.invalid}
            rows={4}
            maxLength={3000}
            value={typeof value === 'string' ? value : ''}
            onChange={(x) => onChange(x.target.value)}
          />
        ) : f.fieldType === 'select' ? (
          <Select id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} value={typeof value === 'string' ? value : ''} onChange={(x) => onChange(x.target.value)}>
            <option value="" disabled>
              انتخاب کنید
            </option>
            {opts.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            id={p.id}
            aria-describedby={p.describedBy}
            invalid={p.invalid}
            ltr={f.fieldType === 'number' || /لینک|link|url|ایمیل|email/i.test(f.labelFa)}
            inputMode={f.fieldType === 'number' ? 'decimal' : undefined}
            maxLength={300}
            value={typeof value === 'string' ? value : ''}
            placeholder={/لینک|link|url/i.test(f.labelFa) ? 'https://' : undefined}
            onChange={(x) => onChange(x.target.value)}
          />
        )
      }
    </Field>
  );
}

function FileQuestion({ f, value, error, onChange }: { f: FormFieldRow; value: string; error?: string; onChange: (v: Answer) => void }) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    if (!FILE_TYPES.includes(file.type)) return setErr('تنها فایل PDF، JPG یا PNG');
    if (file.size > FILE_MAX) return setErr('حداکثر حجم ۱۰ مگابایت');
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const r = await api<{ url: string }>('/me/uploads/form', { method: 'POST', body });
      setName(file.name);
      onChange(r.url);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const shown = err || error;
  return (
    <FieldSet label={f.labelFa} required={f.isRequired} error={shown} hint="PDF، JPG یا PNG تا ۱۰ مگابایت" className={styles.wide}>
      <div className={styles.file}>
        {value ? (
          <span className={styles.fileName}>
            <Icon name="file" size={18} />
            <bdi>{name || 'فایل بارگذاری شد'}</bdi>
            <button type="button" className={styles.linkBtn} onClick={() => onChange('')}>
              حذف
            </button>
          </span>
        ) : (
          <Button variant="secondary" onClick={() => input.current?.click()} loading={busy} id={`rf-${f.id}`}>
            <Icon name="upload" size={17} />
            انتخاب فایل
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          hidden
          aria-label="انتخاب فایل"
          onChange={(x) => void pick(x.target.files?.[0])}
        />
      </div>
    </FieldSet>
  );
}

function Done({ r, e }: { r: Registered; e: BoxEvent }) {
  const toast = useToast();
  const waitlisted = r.registration.status === 'waitlisted';
  const invite = r.team?.inviteCode;
  return (
    <div className={styles.done}>
      <span className={waitlisted ? styles.doneIconWait : styles.doneIcon} aria-hidden="true">
        <Icon name={waitlisted ? 'clock' : 'check'} size={30} strokeWidth={2.2} />
      </span>
      <p>
        {waitlisted
          ? `در فهرست انتظار «${e.titleFa}» هستید. در صورت خالی شدن ظرفیت پیامک دریافت می‌کنید.`
          : `ثبت‌نام شما در «${e.titleFa}» قطعی شد. بلیت و جزئیات در پنل کاربری شما قرار دارد و پیامک آن نیز ارسال شده است.`}
      </p>
      {r.team && (
        <div className={styles.invite}>
          <span>
            تیم <bdi>{r.team.name}</bdi>
          </span>
          {invite && (
            <>
              <strong className="mono ltr">{invite}</strong>
              <Button variant="secondary" onClick={async () => ((await copyText(invite)) ? toast.ok('کد دعوت کپی شد') : toast.error('کپی نشد'))}>
                <Icon name="copy" size={16} />
                کپی کد دعوت
              </Button>
              <small>این کد را برای هم‌تیمی‌های خود بفرستید تا هنگام ثبت‌نام گزینهٔ «پیوستن با کد دعوت» را انتخاب کنند.</small>
            </>
          )}
        </div>
      )}
      {!waitlisted && (
        <Link href="/account/events" className={styles.ticketLink}>
          <Icon name="ticket" size={18} />
          رفتن به رویدادهای من
        </Link>
      )}
    </div>
  );
}
