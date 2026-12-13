'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv, has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, formatJalali, jalaliToIso, parseJalali, toLatinDigits } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { Button, ButtonLink } from '../../ui/Button';
import { Field, FormError, Input, Select, Textarea } from '../../ui/Form';
import { Icon, type IconName } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill, type Tone } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { DateField, UploadField, textToDay } from '../fields';
import styles from './Certificates.module.css';
import { useSetQuery, useSearchBox } from '@/lib/hooks';
import { useAll, useApi } from '@/lib/query';

type CertType = 'attendance' | 'completion' | 'legacy';
interface Cert {
  id: string;
  code: string;
  certType: CertType;
  userId: string | null;
  recipientNameFa: string | null;
  recipientNameEn: string | null;
  titleFa: string | null;
  titleEn: string | null;
  scorePercent: number | null;
  pdfUrl: string | null;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  event: { id: string; titleFa: string } | null;
  course: { id: string; titleFa: string } | null;
}
export interface Page {
  items: Cert[];
  total: number;
  page: number;
  pages: number;
}
export interface Stats {
  valid: number;
  attendance: number;
  completion: number;
  legacy: number;
  revoked: number;
  last30Days: number;
  prefix: string;
  nextCode: string;
}
const TYPE: Record<CertType, [string, Tone]> = { attendance: ['حضور', 'brand'], completion: ['پایان دوره', 'ok'], legacy: ['قدیمی', 'copper'] };
const TABS = [
  ['', 'همه'],
  ['attendance', 'حضور'],
  ['completion', 'پایان دوره'],
  ['legacy', 'قدیمی'],
  ['revoked', 'باطل‌شده'],
] as const;
const CODE_RE = /^[A-Z]{2,10}_\d{4,10}$/;

/** «گواهی‌ها»: every certificate the branch has issued or imported; revoke, re-make, issue by hand, import old ones. */
export function Certificates() {
  const { user } = useAuth();
  const canIssue = has(user, 'certificates.issue');
  const canRevoke = has(user, 'certificates.revoke');
  const toast = useToast();
  const params = useSearchParams();
  const path = usePathname();
  const tab = (TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : '') as (typeof TABS)[number][0];
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const [revoking, setRevoking] = useState<Cert | null>(null);

  const setQuery = useSetQuery();
  const s = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (tab === 'revoked') s.set('status', 'revoked');
  else if (tab) s.set('type', tab);
  if (q) s.set('q', q);
  const listQ = useApi<Page>(`/admin/certificates?${s}`, { keep: true });
  const statsQ = useApi<Stats>('/admin/certificates/stats');
  const { failed, reload: load } = useAll(listQ, statsQ);
  const data = listQ.data;
  const stats = statsQ.data;
  const commitSearch = useCallback((v: string) => setQuery({ q: v || null, page: null }), [setQuery]);
  const [text, setText] = useSearchBox(q, commitSearch);
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  const rerender = async (c: Cert) => {
    try {
      await api(`/admin/certificates/${c.id}/render`, { method: 'POST' });
      toast.ok(`PDF گواهی ${c.code} دوباره ساخته شد`);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const pct = (n: number) => (stats?.valid ? `${faDigits(Math.round((n * 100) / stats.valid))}٪ کل` : '');
  const tiles: { label: string; value: number; note: string; icon: IconName }[] = stats
    ? [
        { label: 'گواهی معتبر', value: stats.valid, note: `${faDigits(stats.last30Days)} در ۳۰ روز گذشته`, icon: 'award' },
        { label: 'حضور در رویداد', value: stats.attendance, note: pct(stats.attendance), icon: 'ticket' },
        { label: 'پایان دوره', value: stats.completion, note: pct(stats.completion), icon: 'book' },
        { label: 'گواهی قدیمی واردشده', value: stats.legacy, note: stats.revoked ? `${faDigits(stats.revoked)} گواهی باطل شده` : 'از قبل از سایت', icon: 'upload' },
      ]
    : [];

  return (
    <>
      <AdminHead title="گواهی‌ها" crumbs={[{ label: 'گواهی‌ها' }]}>
        {canIssue && has(user, 'settings.manage') && (
          <ButtonLink href="/admin/certificates/template" variant="secondary" size="sm">
            <Icon name="file" size={15} />
            قالب گواهی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        {stats && (
          <ul className={a.stats}>
            {tiles.map((x) => (
              <li key={x.label} className={a.stat}>
                <span className={a.statHead}>
                  {x.label}
                  <Icon name={x.icon} size={18} />
                </span>
                <strong>{faDigits(x.value.toLocaleString('en-US'))}</strong>
                <small className={a.muted}>{x.note}</small>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.layout}>
          <div className={styles.main}>
            <div className={a.toolbar}>
              <div className={a.tabs} role="group" aria-label="نوع گواهی">
                {TABS.map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={tab === k} onClick={() => setQuery({ tab: k || null, page: null })}>
                    {l}
                  </button>
                ))}
              </div>
              <span className={a.grow} />
              <div className={a.search}>
                <Icon name="search" size={16} />
                <Input type="search" aria-label="جستجوی کد یا نام دارنده" placeholder="کد یا نام دارنده" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
              </div>
            </div>
            {failed ? (
              <Failed text={failed} retry={load} />
            ) : !data ? (
              <Loading />
            ) : data.items.length === 0 ? (
              <div className={a.empty}>
                <Icon name="award" size={28} />
                <p>{q || tab ? 'گواهی‌ای با این فیلتر نیست.' : 'هنوز گواهی‌ای صادر نشده.'}</p>
              </div>
            ) : (
              <>
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">گواهی‌ها</caption>
                    <thead>
                      <tr>
                        <th scope="col">کد</th>
                        <th scope="col">دارنده</th>
                        <th scope="col">نوع</th>
                        <th scope="col">رویداد یا دوره</th>
                        <th scope="col">صدور</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">
                          <span className="sr-only">کارها</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((c) => {
                        const [tl, tt] = TYPE[c.certType] ?? [c.certType, 'muted'];
                        const title = c.event?.titleFa ?? c.course?.titleFa ?? c.titleFa ?? c.titleEn ?? '—';
                        return (
                          <tr key={c.id}>
                            <td dir="ltr" className={styles.code}>
                              {c.code}
                            </td>
                            <th scope="row" className={a.nowrap}>
                              {c.recipientNameFa ?? c.recipientNameEn ?? '—'}
                            </th>
                            <td>
                              <Pill tone={tt}>{tl}</Pill>
                            </td>
                            <td className={styles.title}>
                              {title}
                              {c.scorePercent !== null ? `، ${faDigits(c.scorePercent)}٪` : ''}
                            </td>
                            <td className={a.nowrap}>{formatJalali(c.issuedAt)}</td>
                            <td>
                              {c.revokedAt ? (
                                <span title={c.revokeReason ?? undefined}>
                                  <Pill tone="danger">باطل‌شده</Pill>
                                </span>
                              ) : (
                                <Pill tone="ok">معتبر</Pill>
                              )}
                            </td>
                            <td>
                              <span className={a.actions}>
                                <a className={a.iconBtn} href={`/certificates/${c.code}`} target="_blank" rel="noopener" aria-label={`صفحهٔ استعلام ${c.code}`} title="صفحهٔ استعلام">
                                  <Icon name="eye" size={15} />
                                </a>
                                {c.pdfUrl && !c.revokedAt ? (
                                  <a className={a.iconBtn} href={c.pdfUrl} target="_blank" rel="noopener" aria-label={`دانلود PDF ${c.code}`} title="دانلود PDF">
                                    <Icon name="download" size={15} />
                                  </a>
                                ) : canIssue && !c.revokedAt && c.certType !== 'legacy' ? (
                                  <button
                                    type="button"
                                    className={a.iconBtn}
                                    aria-label={`ساخت دوبارهٔ PDF ${c.code}`}
                                    title="PDF هنوز ساخته نشده؛ ساخت دوباره"
                                    onClick={() => void rerender(c)}
                                  >
                                    <Icon name="refresh" size={15} />
                                  </button>
                                ) : null}
                                {canRevoke && !c.revokedAt && (
                                  <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`ابطال ${c.code}`} title="ابطال" onClick={() => setRevoking(c)}>
                                    <Icon name="x" size={15} />
                                  </button>
                                )}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className={a.foot}>
                  <span>{faDigits(data.total)} گواهی</span>
                  <Pagination page={data.page} pages={data.pages} href={href} />
                </div>
              </>
            )}
          </div>
          {canIssue && (
            <aside className={styles.side}>
              <ManualIssue onIssued={load} />
              <Legacy next={stats?.nextCode ?? null} onAdded={load} />
            </aside>
          )}
        </div>
      </div>
      {revoking && <Revoke cert={revoking} onClose={() => setRevoking(null)} onDone={async () => (setRevoking(null), await load())} />}
    </>
  );
}

function Revoke({ cert, onClose, onDone }: { cert: Cert; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (reason.trim().length < 3) return setErr('دلیل ابطال رو بنویس');
    setBusy(true);
    try {
      await api(`/admin/certificates/${cert.id}/revoke`, { method: 'POST', json: { reason: reason.trim() } });
      toast.ok(`گواهی ${cert.code} باطل شد`);
      await onDone();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={`ابطال گواهی ${cert.code}`}
      footer={
        <>
          <Button variant="danger" onClick={() => void go()} loading={busy}>
            ابطال
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <p className={a.small}>
        {cert.recipientNameFa ?? cert.recipientNameEn}، {cert.event?.titleFa ?? cert.course?.titleFa ?? cert.titleFa ?? ''}، صادرشده {formatJalali(cert.issuedAt)}
      </p>
      <Field
        label="دلیل ابطال"
        required
        hint="صفحهٔ استعلام این کد رو «باطل‌شده» نشون می‌ده و PDF دیگه دانلود نمی‌شه؛ دلیل فقط برای سابقه ثبت می‌شه. این کار برنمی‌گرده."
        error={err}
      >
        {({ id, describedBy, invalid }) => (
          <Textarea
            id={id}
            rows={3}
            maxLength={300}
            value={reason}
            invalid={invalid}
            aria-describedby={describedBy}
            placeholder="مثلاً: حضور در همهٔ جلسه‌ها تأیید نشد"
            onChange={(e) => (setReason(e.target.value), setErr(null))}
          />
        )}
      </Field>
    </Modal>
  );
}

type EventOption = { id: string; titleFa: string; hasCertificate: boolean };
type Row = { registrationId: string; user: { firstNameFa: string; lastNameFa: string }; percent: number; eligible: boolean; certificateCode: string | null };

/** One person for one event, eligible or not (attendance missed, or a correction). */
function ManualIssue({ onIssued }: { onIssued: () => Promise<void> }) {
  const toast = useToast();
  const [eventId, setEventId] = useState('');
  const [filter, setFilter] = useState('');
  const [reg, setReg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const eventsData = useApi<{ items: EventOption[] }>('/events?when=all&pageSize=100').data;
  const events = useMemo(() => (eventsData?.items ?? []).filter((e) => e.hasCertificate).reverse(), [eventsData]);
  const eligible = useApi<{ rows: Row[] }>(eventId ? `/admin/events/${eventId}/certificates` : null);
  const rows = eligible.data?.rows ?? null;
  const setRows = (fn: (x: Row[] | null) => Row[] | null) => eligible.set((d) => (d ? { ...d, rows: fn(d.rows) ?? [] } : d));
  const shownErr = err ?? eligible.failed;
  const shown = (rows ?? []).filter((r) => !r.certificateCode && `${r.user.firstNameFa} ${r.user.lastNameFa}`.includes(filter.trim()));
  const issue = async () => {
    if (!eventId) return setErr('رویداد رو انتخاب کن');
    if (!reg) return setErr('شخص رو انتخاب کن');
    setBusy(true);
    setErr(null);
    try {
      const c = await api<{ code: string }>(`/admin/events/${eventId}/certificates/one`, { method: 'POST', json: { registrationId: reg } });
      toast.ok(`گواهی ${c.code} صادر شد؛ PDF تا چند ثانیهٔ دیگه آماده می‌شه`);
      setRows((x) => x?.map((r) => (r.registrationId === reg ? { ...r, certificateCode: c.code } : r)) ?? null);
      setReg('');
      await onIssued();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={a.box} aria-labelledby="man-t">
      <h2 id="man-t" className={styles.h2}>
        صدور دستی
      </h2>
      <p className={a.small}>برای کسی که حضورش ثبت نشده یا بعداً تأیید شده. فقط شرکت‌کننده‌های قطعی رویدادهای گواهی‌دار.</p>
      <Field label="رویداد" required>
        {({ id }) => (
          <Select
            id={id}
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setReg('');
              setErr(null);
            }}
          >
            <option value="">انتخاب کن…</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.titleFa}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {eventId && rows === null && !shownErr && <Loading />}
      {rows && (
        <>
          <Field label="جستجوی نام">{({ id }) => <Input id={id} type="search" value={filter} maxLength={60} onChange={(e) => setFilter(e.target.value)} />}</Field>
          <Field
            label="شخص"
            required
            hint={
              rows.length ? `${faDigits(rows.filter((r) => !r.certificateCode).length)} نفر از ${faDigits(rows.length)} شرکت‌کننده گواهی ندارن` : 'این رویداد شرکت‌کنندهٔ قطعی نداره'
            }
          >
            {({ id, describedBy }) => (
              <Select id={id} value={reg} aria-describedby={describedBy} onChange={(e) => (setReg(e.target.value), setErr(null))}>
                <option value="">انتخاب کن…</option>
                {shown.map((r) => (
                  <option key={r.registrationId} value={r.registrationId}>
                    {r.user.firstNameFa} {r.user.lastNameFa} — حضور {faDigits(r.percent)}٪{r.eligible ? '' : ' (شرط حضور رو نداره)'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      )}
      <FormError>{shownErr}</FormError>
      <Button onClick={() => void issue()} loading={busy} disabled={!reg}>
        <Icon name="award" size={15} />
        صدور گواهی
      </Button>
    </section>
  );
}

interface LegacyRow {
  code: string;
  recipientNameFa: string;
  recipientNameEn: string;
  titleFa: string;
  titleEn: string;
  date: string;
}

/** Quoted CSV (Excel's "CSV UTF-8"): commas, quotes and newlines inside cells. */
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim())) out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) out.push(row);
  return out;
}
const COLS = ['code', 'name_fa', 'name_en', 'title_fa', 'title_en', 'date'] as const;
/** A date as the paper shows it: Jalali (1399/05/12) or Gregorian (2019-08-03). */
function day(text: string): string | null {
  const s = toLatinDigits(text.trim());
  const j = parseJalali(s);
  if (j && j.y < 1700) return jalaliToIso(j);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
}

/** Certificates from before the site: one by hand, or a CSV of many. */
function Legacy({ next, onAdded }: { next: string | null; onAdded: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState({ code: '', nameFa: '', nameEn: '', titleFa: '', titleEn: '', date: '', pdfUrl: null as string | null });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ ok: number; bad: string[] } | null>(null);
  const set = (k: keyof typeof f, v: string | null) => (setF((x) => ({ ...x, [k]: v })), setErrs({}));

  const addOne = async (r: Omit<LegacyRow, 'date'> & { issuedAt: string; pdfUrl?: string | null }) =>
    api('/admin/certificates/legacy', {
      method: 'POST',
      json: {
        code: r.code || undefined,
        recipientNameFa: r.recipientNameFa || null,
        recipientNameEn: r.recipientNameEn || null,
        titleFa: r.titleFa || null,
        titleEn: r.titleEn || null,
        issuedAt: r.issuedAt,
        pdfUrl: r.pdfUrl ?? null,
      },
    });
  const save = async () => {
    const er: Record<string, string> = {};
    const code = toLatinDigits(f.code.trim()).toUpperCase();
    if (code && !CODE_RE.test(code)) er.code = 'کد باید مثل TBZ_000042 باشه';
    if (!f.nameFa.trim() && !f.nameEn.trim()) er.nameFa = 'نام فارسی یا انگلیسی دارنده';
    if (!f.titleFa.trim() && !f.titleEn.trim()) er.titleFa = 'عنوان فارسی یا انگلیسی';
    const d = textToDay(f.date);
    if (!d || d === 'bad') er.date = 'تاریخ مثل ۱۳۹۹/۰۵/۱۲';
    if (Object.keys(er).length) return setErrs(er);
    setBusy(true);
    try {
      await addOne({
        code,
        recipientNameFa: f.nameFa.trim(),
        recipientNameEn: f.nameEn.trim(),
        titleFa: f.titleFa.trim(),
        titleEn: f.titleEn.trim(),
        issuedAt: d as string,
        pdfUrl: f.pdfUrl,
      });
      toast.ok('گواهی قدیمی ثبت شد');
      setF({ code: '', nameFa: '', nameEn: '', titleFa: '', titleEn: '', date: '', pdfUrl: null });
      await onAdded();
    } catch (e) {
      setErrs({ form: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const importCsv = async (file: File) => {
    setReport(null);
    const rows = parseCsv(await file.text());
    const head = rows[0]?.map((h) => h.trim().toLowerCase());
    const hasHead = head?.includes('code') || head?.includes('name_fa');
    const idx = (c: (typeof COLS)[number]) => (hasHead ? head!.indexOf(c) : COLS.indexOf(c));
    const body = hasHead ? rows.slice(1) : rows;
    if (!body.length) return setReport({ ok: 0, bad: ['فایل خالیه'] });
    if (body.length > 500) return setReport({ ok: 0, bad: ['هر بار حداکثر ۵۰۰ ردیف'] });
    setBusy(true);
    let ok = 0;
    const bad: string[] = [];
    for (const [i, r] of body.entries()) {
      const cell = (c: (typeof COLS)[number]) => (idx(c) >= 0 ? (r[idx(c)] ?? '').trim() : '');
      const line = `ردیف ${faDigits(i + (hasHead ? 2 : 1))}`;
      const code = toLatinDigits(cell('code')).toUpperCase();
      const issuedAt = day(cell('date'));
      if (code && !CODE_RE.test(code)) bad.push(`${line}: کد «${code}» درست نیست`);
      else if (!issuedAt) bad.push(`${line}: تاریخ «${cell('date')}» درست نیست`);
      else if (!cell('name_fa') && !cell('name_en')) bad.push(`${line}: نام دارنده خالیه`);
      else if (!cell('title_fa') && !cell('title_en')) bad.push(`${line}: عنوان خالیه`);
      else {
        try {
          await addOne({ code, recipientNameFa: cell('name_fa'), recipientNameEn: cell('name_en'), titleFa: cell('title_fa'), titleEn: cell('title_en'), issuedAt });
          ok++;
        } catch (e) {
          bad.push(`${line}${code ? ` (${code})` : ''}: ${errorText(e)}`);
        }
      }
    }
    setBusy(false);
    setReport({ ok, bad });
    if (ok) {
      toast.ok(`${faDigits(ok)} گواهی قدیمی وارد شد`);
      await onAdded();
    }
  };
  return (
    <section className={a.box} aria-labelledby="leg-t">
      <h2 id="leg-t" className={styles.h2}>
        گواهی‌های قبل از سایت
      </h2>
      <p className={a.small}>تا کد کاغذی‌شون توی صفحهٔ استعلام قابل بررسی باشه.{next ? ` کد خالی بمونه، شمارهٔ بعدی (${next}) می‌گیره.` : ''}</p>
      <Field label="کد روی گواهی" hint="مثل TBZ_000042" error={errs.code || null}>
        {({ id, describedBy, invalid }) => (
          <Input id={id} ltr value={f.code} maxLength={21} invalid={invalid} aria-describedby={describedBy} onChange={(e) => set('code', e.target.value)} />
        )}
      </Field>
      <Field label="نام دارنده" error={errs.nameFa || null}>
        {({ id, invalid }) => <Input id={id} value={f.nameFa} maxLength={200} invalid={invalid} onChange={(e) => set('nameFa', e.target.value)} />}
      </Field>
      <Field label="Name (English)">{({ id }) => <Input id={id} dir="ltr" value={f.nameEn} maxLength={200} onChange={(e) => set('nameEn', e.target.value)} />}</Field>
      <Field label="عنوان رویداد یا دوره" error={errs.titleFa || null}>
        {({ id, invalid }) => <Input id={id} value={f.titleFa} maxLength={300} invalid={invalid} onChange={(e) => set('titleFa', e.target.value)} />}
      </Field>
      <Field label="Title (English)">{({ id }) => <Input id={id} dir="ltr" value={f.titleEn} maxLength={300} onChange={(e) => set('titleEn', e.target.value)} />}</Field>
      <DateField label="تاریخ صدور" required value={f.date} error={errs.date || null} onChange={(v) => set('date', v)} />
      <UploadField kind="pdf" label="اسکن گواهی (PDF)" hint="اختیاری؛ روی صفحهٔ استعلام قابل دانلود می‌شه" value={f.pdfUrl} onChange={(v) => set('pdfUrl', v)} />
      <FormError>{errs.form ?? null}</FormError>
      <Button onClick={() => void save()} loading={busy}>
        <Icon name="plus" size={15} />
        ثبت گواهی
      </Button>
      <div className={styles.csv}>
        <strong>ورود از فایل CSV</strong>
        <span className={a.small}>ستون‌ها: code، name_fa، name_en، title_fa، title_en، date (شمسی یا میلادی). کد تکراری رد می‌شه.</span>
        <label className={styles.drop}>
          <Icon name="upload" size={20} />
          <span>{busy ? 'در حال ورود…' : 'انتخاب فایل CSV'}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            aria-label="فایل CSV گواهی‌ها"
            disabled={busy}
            onChange={(e) => (e.target.files?.[0] && void importCsv(e.target.files[0]), (e.target.value = ''))}
          />
        </label>
        <button
          type="button"
          className={styles.sample}
          onClick={() =>
            downloadCsv('legacy-certificates-sample.csv', [
              [...COLS],
              ['TBZ_000040', 'رضا احمدی', 'Reza Ahmadi', 'کارگاه آردوینو', 'Arduino Workshop', '1398/08/15'],
              ['', 'سارا اکبری', '', 'همایش انرژی‌های نو', '', '1399/02/20'],
            ])
          }
        >
          دانلود فایل نمونه
        </button>
        {report && (
          <div className={a.note} role="status">
            <Icon name={report.bad.length ? 'alert' : 'check'} size={18} />
            <span>
              {faDigits(report.ok)} ردیف وارد شد{report.bad.length ? `؛ ${faDigits(report.bad.length)} ردیف نه:` : '.'}
              {report.bad.length > 0 && (
                <ul className={styles.bad}>
                  {report.bad.slice(0, 20).map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                  {report.bad.length > 20 && <li>و {faDigits(report.bad.length - 20)} ردیف دیگه</li>}
                </ul>
              )}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
