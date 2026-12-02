'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv } from '@/lib/admin';
import { REG_TONE, type AdminEvent, type AdminRegistration } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import type { RegStatus } from '@/lib/content-types';
import { REG_STATUS_LABEL } from '@/lib/events';
import { faDigits, formatDateTime, formatJalali, isFree, timeAgo, toLatinDigits, toman } from '@/lib/fa';
import { Avatar } from '../../layout/Avatar';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { EventFrame } from './EventFrame';

interface Page {
  items: AdminRegistration[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<RegStatus, number>>;
}
const STATUSES: RegStatus[] = ['confirmed', 'pending_payment', 'waitlisted', 'cancelled'];
const SHORT: Record<RegStatus, string> = { confirmed: 'قطعی', pending_payment: 'منتظر پرداخت', waitlisted: 'لیست انتظار', cancelled: 'لغوشده' };
const name = (u: { firstNameFa: string; lastNameFa: string }) => `${u.firstNameFa} ${u.lastNameFa}`;

/** A form answer as text: multi-select answers are stored as a JSON list. */
function answerText(v: string | null | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  if (v === 'true') return 'بله';
  if (v === 'false') return 'خیر';
  if (v.startsWith('[')) {
    try {
      const list = JSON.parse(v);
      if (Array.isArray(list)) return list.join('، ');
    } catch {
      /* not JSON: show as is */
    }
  }
  return v;
}

export function Registrations({ id }: { id: string }) {
  return (
    <EventFrame id={id} tab="registrations" title="ثبت‌نام‌ها">
      {(e, reloadEvent) => <List event={e} reloadEvent={reloadEvent} />}
    </EventFrame>
  );
}

function List({ event, reloadEvent }: { event: AdminEvent; reloadEvent: () => Promise<void> }) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const status = (STATUSES.includes(params.get('status') as RegStatus) ? params.get('status') : '') as RegStatus | '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const selected = params.get('r');
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const setQuery = useCallback(
    (next: Record<string, string | null>) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      router.replace(s.size ? `${path}?${s}` : path, { scroll: false });
    },
    [params, path, router],
  );
  const query = useCallback((p: number, size: number) => `/admin/events/${event.id}/registrations?page=${p}&pageSize=${size}${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, [event.id, status, q]);
  const load = useCallback(async () => {
    try {
      setFailed(null);
      setData(await api<Page>(query(page, 25)));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [query, page]);
  useEffect(() => void load(), [load]);
  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => setQuery({ q: text.trim() || null, page: null, r: null }), 400);
    return () => clearTimeout(t);
  }, [text, q, setQuery]);

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('r');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `${path}?${s}`;
  };
  const all = data ? Object.values(data.counts).reduce((x, y) => x + (y ?? 0), 0) : 0;
  const current = data?.items.find((r) => r.id === selected) ?? null;
  const fields = event.eventFormFields;

  return (
    <>
      <div className={a.toolbar}>
        <div className={a.tabs} role="group" aria-label="وضعیت ثبت‌نام">
          <button type="button" aria-pressed={!status} onClick={() => setQuery({ status: null, page: null, r: null })}>
            همه
            {all ? <b>{faDigits(all)}</b> : null}
          </button>
          {STATUSES.map((s) => (
            <button key={s} type="button" aria-pressed={status === s} onClick={() => setQuery({ status: s, page: null, r: null })}>
              {SHORT[s]}
              {data?.counts[s] ? <b>{faDigits(data.counts[s]!)}</b> : null}
            </button>
          ))}
        </div>
        <span className={a.grow} />
        <div className={a.search}>
          <Icon name="search" size={16} />
          <Input type="search" aria-label="جستجوی نام، موبایل یا ایمیل" placeholder="نام، موبایل یا ایمیل" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
        </div>
        <ExportButton event={event} query={query} disabled={!data?.total} />
      </div>
      <p className={a.small}>
        ظرفیت: {event.capacity ? `${faDigits(event.capacity - (event.registration.seatsLeft ?? 0))} از ${faDigits(event.capacity)}` : 'نامحدود'}
        {event.isTeamBased ? ' · رویداد تیمی' : ''} · مبلغ‌ها به تومان
      </p>
      {failed ? (
        <Failed text={failed} retry={load} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <div className={a.empty}>
          <Icon name="users" size={28} />
          <p>{q ? `ثبت‌نامی با «${q}» پیدا نشد.` : status ? 'موردی با این وضعیت نیست.' : 'هنوز کسی ثبت‌نام نکرده.'}</p>
        </div>
      ) : (
        <div className={a.split}>
          <div>
            <div className={a.tableWrap}>
              <table className={a.table}>
                <caption className="sr-only">ثبت‌نام‌های {event.titleFa}</caption>
                <thead>
                  <tr>
                    <th scope="col">شرکت‌کننده</th>
                    {event.isTeamBased && <th scope="col">تیم</th>}
                    <th scope="col">مبلغ</th>
                    <th scope="col">حضور</th>
                    <th scope="col">تاریخ</th>
                    <th scope="col">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={r.id} className={a.pick} aria-selected={current?.id === r.id} onClick={() => setQuery({ r: r.id })}>
                      <td>
                        <button type="button" className={a.rowBtn} onClick={(ev) => (ev.stopPropagation(), setQuery({ r: r.id }))} aria-label={`جزئیات ثبت‌نام ${name(r.user)}`}>
                          <span className={a.person}>
                            <Avatar user={r.user} size={32} />
                            <span>
                              <strong>{name(r.user)}</strong>
                              <small className="ltr">{r.user.phone}</small>
                            </span>
                          </span>
                        </button>
                      </td>
                      {event.isTeamBased && <td className={a.nowrap}>{r.team?.name ?? '—'}</td>}
                      <td className={a.num}>
                        {isFree(r.amount) ? 'رایگان' : toman(r.amount, false)}
                        {r.discountCode && <small className={a.small}> · {r.discountCode.code}</small>}
                      </td>
                      <td className={a.num}>{faDigits(r._count.sessionAttendances)}</td>
                      <td className={a.num} title={formatDateTime(r.createdAt)}>
                        {timeAgo(r.createdAt)}
                      </td>
                      <td>
                        <Pill tone={REG_TONE[r.status]}>{SHORT[r.status]}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={a.foot} style={{ paddingTop: 12 }}>
              <span>{faDigits(data.total)} ثبت‌نام</span>
              <Pagination page={data.page} pages={data.pages} href={href} />
            </div>
          </div>
          {current && (
            <Detail
              key={current.id}
              reg={current}
              event={event}
              fields={fields}
              onDone={async () => {
                await Promise.all([load(), reloadEvent()]);
              }}
              onClose={() => setQuery({ r: null })}
            />
          )}
        </div>
      )}
    </>
  );
}

function Detail({ reg, event, fields, onDone, onClose }: { reg: AdminRegistration; event: AdminEvent; fields: AdminEvent['eventFormFields']; onDone: () => Promise<void>; onClose: () => void }) {
  const toast = useToast();
  const [what, setWhat] = useState<'confirmed' | 'cancelled' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paid = reg.payment?.status === 'paid';
  const run = async () => {
    if (!what) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/registrations/${reg.id}`, { method: 'PATCH', json: { status: what, note: note.trim() || null } });
      toast.ok(what === 'confirmed' ? `ثبت‌نام ${name(reg.user)} قطعی شد` : `ثبت‌نام ${name(reg.user)} لغو شد`);
      setWhat(null);
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={`ثبت‌نام ${name(reg.user)}`}>
      <div className={a.boxHead}>
        <span className={a.person}>
          <Avatar user={reg.user} size={44} />
          <span>
            <strong style={{ fontSize: 16 }}>{name(reg.user)}</strong>
            <small>{reg.user.userEducation?.major?.nameFa ?? '—'}</small>
          </span>
        </span>
        <button type="button" className={a.iconBtn} aria-label="بستن" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <dl className={a.dl}>
        <div>
          <dt>وضعیت</dt>
          <dd>
            <Pill tone={REG_TONE[reg.status]}>{REG_STATUS_LABEL[reg.status]}</Pill>
          </dd>
        </div>
        <div>
          <dt>موبایل</dt>
          <dd className="ltr">{reg.user.phone}</dd>
        </div>
        {reg.user.email && (
          <div>
            <dt>ایمیل</dt>
            <dd className="ltr">{reg.user.email}</dd>
          </div>
        )}
        {reg.user.userEducation?.studentId && (
          <div>
            <dt>کد دانشجویی</dt>
            <dd className="mono">{faDigits(reg.user.userEducation.studentId)}</dd>
          </div>
        )}
        {reg.team && (
          <div>
            <dt>تیم</dt>
            <dd>{reg.team.name}</dd>
          </div>
        )}
        <div>
          <dt>مبلغ</dt>
          <dd>
            {isFree(reg.amount) ? 'رایگان' : toman(reg.amount)}
            {reg.discountCode ? ` · کد ${reg.discountCode.code}` : ''}
          </dd>
        </div>
        {reg.payment && (
          <div>
            <dt>پرداخت</dt>
            <dd>
              {reg.payment.status === 'paid' ? 'پرداخت‌شده' : reg.payment.status === 'refunded' ? 'برگشت‌خورده' : 'ناتمام'}
              {reg.payment.refId ? <span className="mono"> · {reg.payment.refId}</span> : null}
            </dd>
          </div>
        )}
        {reg.status === 'pending_payment' && reg.holdExpiresAt && (
          <div>
            <dt>مهلت پرداخت</dt>
            <dd>{formatDateTime(reg.holdExpiresAt)}</dd>
          </div>
        )}
        {reg.checkinCode && reg.status === 'confirmed' && (
          <div>
            <dt>کد بلیت</dt>
            <dd className="mono">{reg.checkinCode}</dd>
          </div>
        )}
        <div>
          <dt>جلسه‌های حاضر</dt>
          <dd>
            {faDigits(reg._count.sessionAttendances)} از {faDigits(event.eventSessions.length)}
          </dd>
        </div>
        <div>
          <dt>تاریخ ثبت‌نام</dt>
          <dd>{formatDateTime(reg.createdAt)}</dd>
        </div>
      </dl>
      {fields.length > 0 && (
        <>
          <h3 style={{ fontSize: 14.5 }}>پاسخ‌های فرم</h3>
          <dl className={a.dl}>
            {fields.map((f) => {
              const v = reg.registrationAnswers.find((x) => x.fieldId === f.id)?.value;
              return (
                <div key={f.id}>
                  <dt>{f.labelFa}</dt>
                  <dd>
                    {!v ? (
                      '—'
                    ) : f.fieldType === 'file' && /^https?:\/\//.test(v) ? (
                      <a href={v} target="_blank" rel="noopener noreferrer">
                        دیدن فایل
                      </a>
                    ) : (
                      answerText(v)
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
      <div className={a.toolbar}>
        {(reg.status === 'pending_payment' || reg.status === 'waitlisted') && (
          <Button size="sm" onClick={() => (setNote(''), setErr(null), setWhat('confirmed'))} className={a.grow}>
            <Icon name="check" size={15} />
            قطعی کردن
          </Button>
        )}
        {reg.status !== 'cancelled' && (
          <Button size="sm" variant="danger" onClick={() => (setNote(''), setErr(null), setWhat('cancelled'))} className={a.grow} disabled={paid} title={paid ? 'پرداخت‌شده؛ از بخش پرداخت‌ها بازگشت وجه بزن تا جا آزاد بشه' : undefined}>
            <Icon name="x" size={15} />
            لغو ثبت‌نام
          </Button>
        )}
      </div>
      {paid && reg.status !== 'cancelled' && <p className={a.small}>این ثبت‌نام پرداخت شده؛ لغوش با بازگشت وجه از بخش پرداخت‌ها انجام می‌شه.</p>}
      <Modal
        open={what !== null}
        onClose={() => setWhat(null)}
        busy={busy}
        title={what === 'confirmed' ? 'قطعی کردن ثبت‌نام' : 'لغو ثبت‌نام'}
        footer={
          <>
            <Button variant={what === 'cancelled' ? 'danger' : 'primary'} onClick={() => void run()} loading={busy}>
              {what === 'confirmed' ? 'قطعی شود' : 'لغو شود'}
            </Button>
            <Button variant="secondary" onClick={() => setWhat(null)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p className={a.small}>
          {what === 'confirmed'
            ? `ثبت‌نام ${name(reg.user)} بدون پرداخت آنلاین قطعی می‌شه (مثلاً پول نقد گرفتی) و بلیتش صادر می‌شه. ظرفیت چک نمی‌شه.`
            : `جای ${name(reg.user)} آزاد می‌شه و اگه لیست انتظار باشه، نفر بعدی جاش رو می‌گیره.`}
        </p>
        <Field label="یادداشت (اختیاری)" hint="فقط توی گزارش فعالیت ثبت می‌شه">
          {({ id, describedBy }) => <Textarea id={id} rows={2} maxLength={300} aria-describedby={describedBy} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <FormError>{err}</FormError>
      </Modal>
    </aside>
  );
}

/** Every registration of the current tab as a CSV, one column per form question. */
function ExportButton({ event, query, disabled }: { event: AdminEvent; query: (p: number, size: number) => string; disabled: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const all: AdminRegistration[] = [];
      for (let p = 1; ; p++) {
        const r = await api<Page>(query(p, 100));
        all.push(...r.items);
        if (p >= r.pages) break;
      }
      const f = event.eventFormFields;
      downloadCsv(`registrations-${event.slug}`, [
        ['نام', 'نام خانوادگی', 'موبایل', 'ایمیل', 'کد دانشجویی', 'رشته', 'وضعیت', 'مبلغ (تومان)', 'کد تخفیف', 'کد پیگیری', 'تیم', 'جلسات حاضر', 'تاریخ ثبت‌نام', ...f.map((x) => x.labelFa)],
        ...all.map((r) => [
          r.user.firstNameFa,
          r.user.lastNameFa,
          r.user.phone,
          r.user.email,
          r.user.userEducation?.studentId,
          r.user.userEducation?.major?.nameFa,
          REG_STATUS_LABEL[r.status],
          (BigInt(r.amount) / 10n).toString(),
          r.discountCode?.code,
          r.payment?.refId,
          r.team?.name,
          r._count.sessionAttendances,
          toLatinDigits(formatJalali(r.createdAt)),
          ...f.map((x) => answerText(r.registrationAnswers.find((y) => y.fieldId === x.id)?.value)),
        ]),
      ]);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={() => void run()} loading={busy} disabled={disabled}>
      <Icon name="download" size={15} />
      خروجی Excel
    </Button>
  );
}
