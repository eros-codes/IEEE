'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { AUDIT_ICON, AUDIT_LABEL, has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { describeAgent, faDigits, formatDateTime, toLatinDigits } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill, type Tone } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { DateField, textToDay } from '../fields';
import styles from './Security.module.css';

const EVENT: Record<string, [string, Tone]> = {
  login_failed: ['رمز اشتباه', 'copper'],
  otp_failed: ['کد پیامکی اشتباه', 'copper'],
  login_success: ['ورود موفق', 'ok'],
  account_locked: ['حساب قفل شد', 'danger'],
  ip_blocked: ['IP مسدود شد', 'danger'],
  unlocked: ['قفل باز شد', 'brand'],
  refresh_invalid: ['توکن نامعتبر', 'danger'],
  csrf_failed: ['CSRF ناموفق', 'danger'],
  origin_blocked: ['مبدأ غیرمجاز', 'danger'],
  forbidden: ['بدون دسترسی', 'copper'],
  admin_ip_blocked: ['IP غیرمجاز برای پنل', 'danger'],
  http_blocked: ['درخواست http', 'muted'],
  password_changed: ['تغییر رمز', 'muted'],
  password_reset: ['بازیابی رمز', 'muted'],
};
const label = (t: string) => EVENT[t]?.[0] ?? t;

/** «امنیت و گزارش‌ها»: failed logins and lockouts, and the activity log of the panel. */
export function SecurityPage() {
  const { user } = useAuth();
  const canSec = has(user, 'security.view');
  const canAudit = has(user, 'settings.manage');
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = params.get('tab') === 'audit' && canAudit ? 'audit' : canSec ? 'security' : 'audit';
  return (
    <>
      <AdminHead title="امنیت و گزارش‌ها" crumbs={[{ label: 'امنیت و گزارش‌ها' }]} />
      <div className={a.page}>
        {canSec && canAudit && (
          <div className={a.tabs} role="group" aria-label="بخش">
            <button type="button" aria-pressed={tab === 'security'} onClick={() => router.replace(path, { scroll: false })}>
              رویدادهای امنیتی
            </button>
            <button type="button" aria-pressed={tab === 'audit'} onClick={() => router.replace(`${path}?tab=audit`, { scroll: false })}>
              گزارش فعالیت‌ها
            </button>
          </div>
        )}
        {tab === 'security' ? <SecurityLog canUnlock={has(user, 'security.manage')} /> : <AuditLog />}
      </div>
    </>
  );
}

interface Summary {
  last24h: Record<string, number>;
  topFailingIps: { ip: string; failures: number }[];
  lockedAccounts: { target: string; retryAfterSec: number }[];
}
interface SecEvent {
  id: string;
  eventType: string;
  target: string | null;
  ip: string | null;
  userAgent: string | null;
  path: string | null;
  createdAt: string;
  user: { id: string; firstNameFa: string; lastNameFa: string } | null;
}
interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

function SecurityLog({ canUnlock }: { canUnlock: boolean }) {
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const type = params.get('type') ?? '';
  const ip = params.get('ip') ?? '';
  const target = params.get('target') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [sum, setSum] = useState<Summary | null>(null);
  const [data, setData] = useState<Paged<SecEvent> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ipText, setIpText] = useState(ip);
  const [targetText, setTargetText] = useState(target);
  const [unlock, setUnlock] = useState<{ target?: string; ip?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const setQuery = useCallback(
    (next: Record<string, string | null>) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      router.replace(s.size ? `${path}?${s}` : path, { scroll: false });
    },
    [params, path, router],
  );
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const s = new URLSearchParams({ page: String(page), pageSize: '30' });
      if (type) s.set('type', type);
      if (ip) s.set('ip', ip);
      if (target) s.set('target', target);
      const [x, y] = await Promise.all([api<Summary>('/admin/security/summary'), api<Paged<SecEvent>>(`/admin/security/events?${s}`)]);
      setSum(x);
      setData(y);
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [page, type, ip, target]);
  useEffect(() => void load(), [load]);
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  if (failed) return <Failed text={failed} retry={load} />;
  if (!sum || !data) return <Loading />;
  const n = (k: string) => sum.last24h[k] ?? 0;
  const tiles = [
    { label: 'تلاش ناموفق ورود', value: n('login_failed') + n('otp_failed'), note: `${faDigits(n('login_success'))} ورود موفق`, icon: 'lock' as const },
    { label: 'حساب قفل‌شده', value: n('account_locked'), note: `${faDigits(sum.lockedAccounts.length)} هنوز قفل`, icon: 'user' as const },
    { label: 'IP مسدودشده', value: n('ip_blocked'), note: `${faDigits(sum.topFailingIps.length)} IP با خطا`, icon: 'globe' as const },
    { label: 'درخواست مشکوک', value: n('csrf_failed') + n('origin_blocked') + n('refresh_invalid') + n('forbidden') + n('admin_ip_blocked'), note: 'CSRF، مبدأ، توکن، دسترسی', icon: 'shield' as const },
  ];
  return (
    <>
      <ul className={a.stats} aria-label="۲۴ ساعت گذشته">
        {tiles.map((x) => (
          <li key={x.label} className={a.stat}>
            <span className={a.statHead}>
              {x.label}
              <Icon name={x.icon} size={18} />
            </span>
            <strong>{faDigits(x.value)}</strong>
            <small className={a.muted}>{x.note} · ۲۴ ساعت</small>
          </li>
        ))}
      </ul>
      <div className={styles.pair}>
        <section className={a.box} aria-labelledby="locked-t">
          <div className={a.boxHead}>
            <h2 id="locked-t">حساب‌های قفل</h2>
            {canUnlock && (
              <Button size="sm" variant="secondary" onClick={() => setUnlock({})}>
                <Icon name="lock" size={15} />
                باز کردن دستی
              </Button>
            )}
          </div>
          {sum.lockedAccounts.length === 0 ? (
            <p className={a.small}>الان حسابی قفل نیست.</p>
          ) : (
            <ul className={styles.list}>
              {sum.lockedAccounts.map((l) => (
                <li key={l.target}>
                  <span dir="ltr">{faDigits(l.target)}</span>
                  <small>تا {faDigits(Math.ceil(l.retryAfterSec / 60))} دقیقهٔ دیگه</small>
                  {canUnlock && (
                    <Button size="sm" variant="ghost" onClick={() => setUnlock({ target: l.target })}>
                      باز کردن
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={a.box} aria-labelledby="ips-t">
          <div className={a.boxHead}>
            <h2 id="ips-t">IPهای پرخطا (۲۴ ساعت)</h2>
          </div>
          {sum.topFailingIps.length === 0 ? (
            <p className={a.small}>خطای ورودی ثبت نشده.</p>
          ) : (
            <ul className={styles.list}>
              {sum.topFailingIps.map((x) => (
                <li key={x.ip}>
                  <button type="button" className={styles.linkBtn} dir="ltr" onClick={() => (setIpText(x.ip), setQuery({ ip: x.ip, page: null }))}>
                    {x.ip}
                  </button>
                  <small>{faDigits(x.failures)} خطا</small>
                  {canUnlock && (
                    <Button size="sm" variant="ghost" onClick={() => setUnlock({ ip: x.ip })}>
                      رفع محدودیت
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={a.box} aria-labelledby="ev-t">
        <div className={a.boxHead}>
          <h2 id="ev-t">رویدادها</h2>
        </div>
        <form
          className={styles.filters}
          onSubmit={(e) => {
            e.preventDefault();
            setQuery({ ip: ipText.trim() || null, target: toLatinDigits(targetText.trim()) || null, page: null });
          }}
        >
          <Field label="نوع">
            {({ id }) => (
              <Select id={id} value={type} onChange={(e) => setQuery({ type: e.target.value || null, page: null })}>
                <option value="">همه</option>
                {Object.entries(EVENT).map(([k, [l]]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="موبایل یا ایمیل">
            {({ id }) => <Input id={id} ltr value={targetText} maxLength={255} onChange={(e) => setTargetText(e.target.value)} />}
          </Field>
          <Field label="IP">
            {({ id }) => <Input id={id} ltr value={ipText} maxLength={45} onChange={(e) => setIpText(e.target.value)} />}
          </Field>
          <div className={styles.filterBtns}>
            <Button type="submit" size="sm" variant="secondary">
              <Icon name="search" size={15} />
              فیلتر
            </Button>
            {(type || ip || target) && (
              <Button type="button" size="sm" variant="ghost" onClick={() => (setIpText(''), setTargetText(''), router.replace(path, { scroll: false }))}>
                پاک کردن
              </Button>
            )}
          </div>
        </form>
        {data.items.length === 0 ? (
          <p className={a.small}>رویدادی نیست.</p>
        ) : (
          <>
            <div className={a.tableWrap}>
              <table className={a.table}>
                <thead>
                  <tr>
                    <th scope="col">زمان</th>
                    <th scope="col">رویداد</th>
                    <th scope="col">حساب</th>
                    <th scope="col">IP</th>
                    <th scope="col">مسیر</th>
                    <th scope="col">دستگاه</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => {
                    const [l, t] = EVENT[e.eventType] ?? [e.eventType, 'muted'];
                    return (
                      <tr key={e.id}>
                        <td className={a.nowrap}>{formatDateTime(e.createdAt)}</td>
                        <td>
                          <Pill tone={t}>{l}</Pill>
                        </td>
                        <td className={a.nowrap}>
                          {e.user ? `${e.user.firstNameFa} ${e.user.lastNameFa}` : ''}
                          {e.target && (
                            <small className={styles.target} dir="ltr">
                              {faDigits(e.target)}
                            </small>
                          )}
                          {!e.user && !e.target && '—'}
                        </td>
                        <td dir="ltr" className={styles.mono}>
                          {e.ip ?? '—'}
                        </td>
                        <td dir="ltr" className={styles.mono}>
                          {e.path ?? '—'}
                        </td>
                        <td className={styles.agent}>{e.userAgent ? describeAgent(e.userAgent) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={a.foot}>
              <span>{faDigits(data.total)} رویداد</span>
              <Pagination page={data.page} pages={data.pages} href={href} />
            </div>
          </>
        )}
      </section>
      {unlock && <UnlockDialog value={unlock} busy={busy} onClose={() => setUnlock(null)} onConfirm={(v) => void doUnlockWith(v)} />}
    </>
  );
  async function doUnlockWith(v: { target?: string; ip?: string }) {
    setUnlock(v);
    setBusy(true);
    try {
      await api('/admin/security/unlock', { method: 'POST', json: v });
      toast.ok(v.ip && !v.target ? `محدودیت IP ${v.ip} برداشته شد` : 'قفل حساب باز شد');
      setUnlock(null);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
}

function UnlockDialog({ value, busy, onClose, onConfirm }: { value: { target?: string; ip?: string }; busy: boolean; onClose: () => void; onConfirm: (v: { target?: string; ip?: string }) => void }) {
  const fixed = !!(value.target || value.ip);
  const [target, setTarget] = useState(value.target ?? '');
  const [ip, setIp] = useState(value.ip ?? '');
  const [err, setErr] = useState<string | null>(null);
  const go = () => {
    const t = toLatinDigits(target.trim());
    const i = ip.trim();
    if (!t && !i) return setErr('شماره موبایل، ایمیل یا IP رو وارد کن');
    if (i && !/^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]+$/.test(i)) return setErr('IP درست نیست');
    onConfirm({ ...(t ? { target: t } : {}), ...(i ? { ip: i } : {}) });
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={value.ip && !value.target ? 'رفع محدودیت IP' : 'باز کردن قفل'}
      footer={
        <>
          <Button onClick={go} loading={busy}>
            {value.ip && !value.target ? 'رفع محدودیت' : 'باز کردن قفل'}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <p className={a.small}>شمارندهٔ تلاش‌های ناموفق صفر می‌شه و دوباره می‌تونه وارد بشه. سابقه پاک نمی‌شه و این کار توی گزارش فعالیت‌ها ثبت می‌شه.</p>
      {fixed ? (
        <p dir="ltr" className={styles.mono}>
          {faDigits(value.target ?? value.ip ?? '')}
        </p>
      ) : (
        <>
          <Field label="موبایل یا ایمیل">
            {({ id }) => <Input id={id} ltr value={target} maxLength={255} onChange={(e) => (setTarget(e.target.value), setErr(null))} />}
          </Field>
          <Field label="IP" hint="اختیاری؛ برای رفع مسدودی یک IP">
            {({ id, describedBy }) => <Input id={id} ltr value={ip} maxLength={45} aria-describedby={describedBy} onChange={(e) => (setIp(e.target.value), setErr(null))} />}
          </Field>
        </>
      )}
      <FormError>{err}</FormError>
    </Modal>
  );
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; firstNameFa: string; lastNameFa: string } | null;
}
interface Facets {
  actors: { id: string; name: string; count: number }[];
  entityTypes: { entityType: string; count: number }[];
}
const AREAS: [string, string][] = [
  ['membership', 'عضویت'],
  ['user', 'حساب کاربری'],
  ['role', 'نقش‌ها'],
  ['invite', 'دعوت‌نامه'],
  ['event', 'رویداد'],
  ['registration', 'ثبت‌نام رویداد'],
  ['attendance', 'حضور و غیاب'],
  ['course', 'دوره'],
  ['certificate', 'گواهی'],
  ['payment', 'پرداخت'],
  ['payout', 'تسویهٔ مدرس'],
  ['discount', 'کد تخفیف'],
  ['post', 'مطالب'],
  ['publication', 'نشریه'],
  ['album', 'گالری'],
  ['election', 'انتخابات'],
  ['message', 'پیام‌ها'],
  ['settings', 'تنظیمات'],
  ['reference', 'داده‌های پایه'],
  ['security', 'امنیت'],
];
const detailText = (d: Record<string, unknown> | null) =>
  d
    ? Object.entries(d)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
        .join(' · ')
    : '';

function AuditLog() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const action = params.get('action') ?? '';
  const actor = params.get('actor') ?? '';
  const entity = params.get('entity') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [data, setData] = useState<Paged<AuditRow> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [dateErr, setDateErr] = useState<string | null>(null);
  const setQuery = useCallback(
    (next: Record<string, string | null>) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      router.replace(s.size ? `${path}?${s}` : path, { scroll: false });
    },
    [params, path, router],
  );
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const s = new URLSearchParams({ page: String(page), pageSize: '30' });
      if (action) s.set('action', action);
      if (actor) s.set('actorId', actor);
      if (entity) s.set('entityType', entity);
      // a day in Tehran: from its 00:00 (+03:30) up to the next day's
      if (from) s.set('from', `${from}T00:00:00+03:30`);
      if (to) s.set('to', new Date(Date.parse(`${to}T00:00:00+03:30`) + 86_400_000).toISOString());
      setData(await api<Paged<AuditRow>>(`/admin/audit-logs?${s}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [page, action, actor, entity, from, to]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    api<Facets>('/admin/audit-logs/facets').then(setFacets, () => undefined);
  }, []);
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  const applyDates = () => {
    const f = textToDay(fromText);
    const t = textToDay(toText);
    if (f === 'bad' || t === 'bad') return setDateErr('تاریخ مثل ۱۴۰۵/۰۹/۱۴');
    if (f && t && t < f) return setDateErr('«تا» باید بعد از «از» باشه');
    setDateErr(null);
    setQuery({ from: f || null, to: t || null, page: null });
  };
  const filtered = !!(action || actor || entity || from || to);
  return (
    <section className={a.box} aria-labelledby="audit-t">
      <div className={a.boxHead}>
        <h2 id="audit-t">گزارش فعالیت‌ها</h2>
        <span className={a.small}>کارهایی که توی پنل و حساب‌ها انجام شده؛ این فهرست پاک یا ویرایش نمی‌شه.</span>
      </div>
      <div className={styles.filters}>
        <Field label="بخش">
          {({ id }) => (
            <Select id={id} value={action} onChange={(e) => setQuery({ action: e.target.value || null, page: null })}>
              <option value="">همه</option>
              {AREAS.map(([k, l]) => (
                <option key={k} value={`${k}.`}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="انجام‌دهنده">
          {({ id }) => (
            <Select id={id} value={actor} onChange={(e) => setQuery({ actor: e.target.value || null, page: null })}>
              <option value="">همه</option>
              {facets?.actors.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({faDigits(x.count)})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <DateField label="از تاریخ" value={fromText} error={dateErr} onChange={setFromText} />
        <DateField label="تا تاریخ" value={toText} onChange={setToText} />
        <div className={styles.filterBtns}>
          <Button size="sm" variant="secondary" onClick={applyDates}>
            <Icon name="search" size={15} />
            اعمال تاریخ
          </Button>
          {filtered && (
            <Button size="sm" variant="ghost" onClick={() => (setFromText(''), setToText(''), router.replace(`${path}?tab=audit`, { scroll: false }))}>
              پاک کردن
            </Button>
          )}
        </div>
      </div>
      {entity && (
        <p className={a.small}>
          فقط رکوردهای «{entity}» ·{' '}
          <button type="button" className={styles.linkBtn} onClick={() => setQuery({ entity: null, page: null })}>
            همه
          </button>
        </p>
      )}
      {failed ? (
        <Failed text={failed} retry={load} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <p className={a.small}>{filtered ? 'فعالیتی با این فیلترها نیست.' : 'هنوز فعالیتی ثبت نشده.'}</p>
      ) : (
        <>
          <ol className={styles.audit}>
            {data.items.map((r) => (
              <li key={r.id}>
                <span className={styles.auditIcon} aria-hidden="true">
                  <Icon name={AUDIT_ICON(r.action)} size={16} />
                </span>
                <span className={styles.auditBody}>
                  <span>
                    <strong>{r.actor ? `${r.actor.firstNameFa} ${r.actor.lastNameFa}` : 'سیستم'}</strong> {AUDIT_LABEL[r.action] ?? <code dir="ltr">{r.action}</code>}
                  </span>
                  <small>
                    {formatDateTime(r.createdAt)} ·{' '}
                    <button type="button" className={styles.linkBtn} dir="ltr" title="فقط همین نوع رکورد" onClick={() => setQuery({ entity: r.entityType, page: null })}>
                      {r.entityType}
                      {r.entityId ? ` #${r.entityId}` : ''}
                    </button>
                    {r.details && detailText(r.details) ? <span className={styles.details}> · {detailText(r.details)}</span> : null}
                  </small>
                </span>
              </li>
            ))}
          </ol>
          <div className={a.foot}>
            <span>{faDigits(data.total)} فعالیت</span>
            <Pagination page={data.page} pages={data.pages} href={href} />
          </div>
        </>
      )}
    </section>
  );
}
