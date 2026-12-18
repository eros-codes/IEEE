'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv, has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, formatJalali, timeAgo, toLatinDigits, toman, tomanShort } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select, Textarea } from '../../ui/Form';
import { Icon, type IconName } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead, useBadges } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Money.module.css';
import { useSetQuery, useSearchBox } from '@/lib/hooks';
import { useApi } from '@/lib/query';

type Status = 'pending' | 'paid' | 'failed' | 'refunded';
interface Payment {
  id: string;
  amount: string;
  purpose: 'event' | 'course' | 'membership';
  gateway: string;
  status: Status;
  refId: string | null;
  authority: string | null;
  cardPanMasked: string | null;
  failureReason: string | null;
  fee: string | null;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
  user: { id: string; firstNameFa: string; lastNameFa: string; phone: string };
  refundedBy2: { firstNameFa: string; lastNameFa: string } | null;
  eventRegistrations: { id: string; status: string; event: { id: string; titleFa: string }; team: { name: string } | null }[];
  /** refundRequestedAt: a pre-sale's buyer asked for their money back */
  enrollments: { id: string; status: string; refundRequestedAt: string | null; refundRequestNote: string | null; course: { id: string; titleFa: string } }[];
  memberships: { id: string; status: string }[];
}
export interface Page {
  items: Payment[];
  total: number;
  page: number;
  pages: number;
  totals: Partial<Record<Status, { count: number; amount: string; fee: string }>>;
}
export const PAY_LABEL: Record<Status, string> = { pending: 'ناتمام', paid: 'موفق', failed: 'ناموفق', refunded: 'بازگشت وجه' };
const PAY_TONE: Record<Status, 'muted' | 'ok' | 'danger' | 'copper'> = { pending: 'muted', paid: 'ok', failed: 'danger', refunded: 'copper' };
const STATUSES: Status[] = ['paid', 'refunded', 'failed', 'pending'];
/** The gateway's reasons are English and technical: say the common ones in Persian. */
const reasonText = (r: string) => (/cancel/i.test(r) ? 'انصراف در درگاه' : /timeout|expired/i.test(r) ? 'مهلت پرداخت تموم شد' : /verify/i.test(r) ? 'تأیید بانک انجام نشد' : r);

const PURPOSE: Record<Payment['purpose'], string> = { event: 'رویداد', course: 'دوره', membership: 'حق عضویت' };
const PURPOSES: Record<Payment['purpose'], string> = { event: 'رویدادها', course: 'دوره‌ها', membership: 'حق عضویت‌ها' };
/** What refunding does to what was bought. */
const REFUND_EFFECT: Record<Payment['purpose'], string> = {
  event: 'ثبت‌نام لغو می‌شه و جاش آزاد می‌شه.',
  course: 'دسترسی به دوره بسته می‌شه و سهم مدرس برگشت می‌خوره.',
  membership: 'عضویت لغو می‌شه؛ می‌تونه دوباره درخواست بده.',
};

/** What a payment was for: the event (and team), the course or the membership fee. */
function item(p: Payment): { label: string; href: string | null } {
  const r = p.eventRegistrations[0];
  if (r) return { label: `رویداد: ${r.event.titleFa}${r.team ? ` (تیم ${r.team.name})` : ''}`, href: `/admin/events/${r.event.id}/registrations` };
  const e = p.enrollments[0];
  if (e) return { label: `دوره: ${e.course.titleFa}`, href: `/admin/courses/${e.course.id}` };
  const m = p.memberships[0];
  if (m) return { label: 'حق عضویت', href: `/admin/members?status=${m.status}&id=${m.id}` };
  return { label: PURPOSE[p.purpose], href: null };
}

/** «پرداخت‌ها»: every online payment with what it bought, filters, totals, and refunds (the money itself is returned from the bank's panel). */
export function Payments() {
  const { user } = useAuth();
  const params = useSearchParams();
  const path = usePathname();
  const status = (STATUSES.includes(params.get('status') as Status) ? params.get('status') : '') as Status | '';
  const purpose = (Object.keys(PURPOSE).includes(params.get('purpose') ?? '') ? params.get('purpose') : '') as Payment['purpose'] | '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  // pre-sale buyers who asked for their money back (still to refund)
  const requested = params.get('refundRequested') === '1';
  const { badges, refresh } = useBadges();
  const [refund, setRefund] = useState<Payment | null>(null);
  const canRefund = has(user, 'payments.refund');

  const setQuery = useSetQuery();
  const query = useCallback(
    (p: number, size: number) => {
      const s = new URLSearchParams({ page: String(p), pageSize: String(size) });
      if (status) s.set('status', status);
      if (purpose) s.set('purpose', purpose);
      if (requested) s.set('refundRequested', 'true');
      if (q) s.set('q', toLatinDigits(q));
      return `/admin/payments?${s}`;
    },
    [status, purpose, requested, q],
  );
  const { data, failed, reload: load } = useApi<Page>(query(page, 25), { keep: true });
  const commitSearch = useCallback((v: string) => setQuery({ q: v || null, page: null }), [setQuery]);
  const [text, setText] = useSearchBox(q, commitSearch, 500);
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };

  const t = data?.totals ?? {};
  const paid = t.paid?.count ?? 0;
  const tried = paid + (t.failed?.count ?? 0) + (t.refunded?.count ?? 0);
  const tiles: { label: string; icon: IconName; value: string; note: string; tone?: string }[] = [
    { label: 'دریافتی موفق (تومان)', icon: 'card', value: tomanShort(t.paid?.amount ?? '0'), note: `${faDigits(paid)} پرداخت` },
    {
      label: 'نرخ موفقیت',
      icon: 'check',
      value: tried ? `${faDigits(Math.round(((paid + (t.refunded?.count ?? 0)) * 100) / tried))}٪` : '—',
      note: `${faDigits(t.failed?.count ?? 0)} ناموفق`,
      tone: t.failed?.count ? 'bad' : 'muted',
    },
    { label: 'بازگشت وجه', icon: 'refresh', value: tomanShort(t.refunded?.amount ?? '0'), note: `${faDigits(t.refunded?.count ?? 0)} مورد`, tone: 'warn' },
    { label: 'ناتمام', icon: 'clock', value: faDigits(t.pending?.count ?? 0), note: 'به درگاه رفتن و برنگشتن', tone: 'muted' },
  ];

  return (
    <>
      <AdminHead title="پرداخت‌ها" crumbs={[{ label: 'مالی' }, { label: 'پرداخت‌ها' }]}>
        <ExportButton query={query} disabled={!data?.total} />
      </AdminHead>
      <div className={a.page}>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <ul className={a.stats}>
              {tiles.map((x) => (
                <li key={x.label} className={a.stat}>
                  <span className={a.statHead}>
                    {x.label}
                    <Icon name={x.icon} size={18} />
                  </span>
                  <strong>{x.value}</strong>
                  <small className={x.tone ? a[x.tone] : undefined}>{x.note}</small>
                </li>
              ))}
            </ul>
            <p className={a.small}>{purpose ? `فقط ${PURPOSES[purpose]}، ` : ''}جمع‌ها همهٔ زمان‌ها رو می‌شمرن.</p>
            <div className={a.toolbar}>
              <div className={a.tabs} role="group" aria-label="وضعیت پرداخت">
                <button type="button" aria-pressed={!status && !requested} onClick={() => setQuery({ status: null, refundRequested: null, page: null })}>
                  همه
                </button>
                {STATUSES.map((s) => (
                  <button key={s} type="button" aria-pressed={status === s && !requested} onClick={() => setQuery({ status: s, refundRequested: null, page: null })}>
                    {PAY_LABEL[s]}
                    {t[s]?.count ? <b>{faDigits(t[s]!.count)}</b> : null}
                  </button>
                ))}
                {(requested || !!badges?.refunds) && (
                  <button type="button" aria-pressed={requested} onClick={() => setQuery({ refundRequested: '1', status: null, page: null })}>
                    درخواست بازپرداخت
                    {badges?.refunds ? <b>{faDigits(badges.refunds)}</b> : null}
                  </button>
                )}
              </div>
              <div className={styles.filter}>
                <Select aria-label="بابت" value={purpose} onChange={(e) => setQuery({ purpose: e.target.value || null, page: null })}>
                  <option value="">رویداد و دوره</option>
                  <option value="event">فقط رویدادها</option>
                  <option value="course">فقط دوره‌ها</option>
                  <option value="membership">فقط حق عضویت</option>
                </Select>
              </div>
              <span className={a.grow} />
              <div className={a.search}>
                <Icon name="search" size={16} />
                <Input type="search" aria-label="کد پیگیری یا موبایل" placeholder="کد پیگیری یا موبایل" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
              </div>
            </div>
            {data.items.length === 0 ? (
              <div className={a.empty}>
                <Icon name="card" size={28} />
                <p>{requested ? 'درخواست بازپرداختی منتظر نیست.' : q || status || purpose ? 'پرداختی با این فیلترها نیست.' : 'هنوز پرداختی انجام نشده.'}</p>
              </div>
            ) : (
              <>
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">پرداخت‌ها</caption>
                    <thead>
                      <tr>
                        <th scope="col">کد پیگیری</th>
                        <th scope="col">پرداخت‌کننده</th>
                        <th scope="col">بابت</th>
                        <th scope="col">مبلغ (تومان)</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">زمان</th>
                        <th scope="col">
                          <span className="sr-only">کارها</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((p) => {
                        const it = item(p);
                        return (
                          <tr key={p.id}>
                            <td className="mono">{p.refId ?? '—'}</td>
                            <td>
                              <span className={a.person}>
                                <span>
                                  <strong>
                                    {p.user.firstNameFa} {p.user.lastNameFa}
                                  </strong>
                                  <small className="ltr">{p.user.phone}</small>
                                </span>
                              </span>
                            </td>
                            <td>{it.href ? <Link href={it.href}>{it.label}</Link> : it.label}</td>
                            <td className={a.num}>{toman(p.amount, false)}</td>
                            <td>
                              <Pill tone={PAY_TONE[p.status]}>{PAY_LABEL[p.status]}</Pill>
                              {p.status === 'paid' && p.enrollments.some((e) => e.refundRequestedAt && e.status === 'active') && (
                                <small className={styles.reason} title={p.enrollments.find((e) => e.refundRequestedAt)?.refundRequestNote ?? undefined}>
                                  {`درخواست بازپرداخت، ${formatJalali(p.enrollments.find((e) => e.refundRequestedAt)!.refundRequestedAt)}`}
                                </small>
                              )}
                              {p.status === 'failed' && p.failureReason && (
                                <small className={styles.reason} title={p.failureReason}>
                                  {reasonText(p.failureReason)}
                                </small>
                              )}
                            </td>
                            <td className={a.num} title={formatDateTime(p.paidAt ?? p.createdAt)}>
                              {timeAgo(p.paidAt ?? p.createdAt)}
                            </td>
                            <td>
                              {canRefund && p.status === 'paid' && (
                                <Button size="sm" variant="danger" onClick={() => setRefund(p)}>
                                  بازگشت وجه
                                </Button>
                              )}
                              {p.status === 'refunded' && p.refundedAt && (
                                <small className={a.small} title={p.failureReason ?? undefined}>
                                  {formatJalali(p.refundedAt)}
                                  {p.refundedBy2 ? `، ${p.refundedBy2.firstNameFa} ${p.refundedBy2.lastNameFa}` : ''}
                                </small>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className={a.foot}>
                  <span>{faDigits(data.total)} پرداخت</span>
                  <Pagination page={data.page} pages={data.pages} href={href} />
                </div>
              </>
            )}
          </>
        )}
      </div>
      {refund && (
        <RefundDialog
          payment={refund}
          onClose={() => setRefund(null)}
          onDone={async () => {
            refresh();
            await load();
          }}
        />
      )}
    </>
  );
}

function RefundDialog({ payment, onClose, onDone }: { payment: Payment; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  // a pre-sale's buyer asked for it: the reason is already known
  const asked = payment.enrollments.find((e) => e.refundRequestedAt);
  const [reason, setReason] = useState(asked ? `درخواست خریدار پیش از انتشار دوره${asked.refundRequestNote ? `: ${asked.refundRequestNote}` : ''}`.slice(0, 250) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const it = item(payment);
  const run = async () => {
    if (reason.trim().length < 3) return setErr('دلیل بازگشت وجه رو بنویس.');
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/payments/${payment.id}/refund`, { method: 'POST', json: { reason: reason.trim() } });
      toast.ok('بازگشت وجه ثبت شد');
      onClose();
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="بازگشت وجه"
      footer={
        <>
          <Button variant="danger" onClick={() => void run()} loading={busy}>
            ثبت بازگشت وجه
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <dl className={a.dl}>
        <div>
          <dt>پرداخت‌کننده</dt>
          <dd>
            {payment.user.firstNameFa} {payment.user.lastNameFa}
          </dd>
        </div>
        <div>
          <dt>بابت</dt>
          <dd>{it.label}</dd>
        </div>
        <div>
          <dt>مبلغ</dt>
          <dd>{toman(payment.amount)}</dd>
        </div>
        <div>
          <dt>کد پیگیری</dt>
          <dd className="mono">{payment.refId ?? '—'}</dd>
        </div>
        {payment.cardPanMasked && (
          <div>
            <dt>کارت</dt>
            <dd className="mono ltr">{payment.cardPanMasked}</dd>
          </div>
        )}
      </dl>
      <div className={a.note}>
        <Icon name="info" size={18} />
        <span>این کار پول رو برنمی‌گردونه؛ فقط ثبتش می‌کنه. {REFUND_EFFECT[payment.purpose]} مبلغ رو از پنل درگاه (زرین‌پال) به همین کارت برگردون.</span>
      </div>
      <Field label="دلیل" required>
        {({ id }) => <Textarea id={id} rows={2} maxLength={250} value={reason} onChange={(e) => (setReason(e.target.value), setErr(null))} />}
      </Field>
      <FormError>{err}</FormError>
    </Modal>
  );
}

function ExportButton({ query, disabled }: { query: (p: number, size: number) => string; disabled: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const all: Payment[] = [];
      for (let p = 1; ; p++) {
        const r = await api<Page>(query(p, 100));
        all.push(...r.items);
        if (p >= r.pages) break;
      }
      downloadCsv('payments', [
        ['کد پیگیری', 'نام', 'موبایل', 'بابت', 'مبلغ (تومان)', 'کارمزد (تومان)', 'وضعیت', 'تاریخ', 'کارت', 'توضیح'],
        ...all.map((p) => [
          p.refId,
          `${p.user.firstNameFa} ${p.user.lastNameFa}`,
          p.user.phone,
          item(p).label,
          (BigInt(p.amount) / 10n).toString(),
          p.fee ? (BigInt(p.fee) / 10n).toString() : '',
          PAY_LABEL[p.status],
          toLatinDigits(formatJalali(p.paidAt ?? p.createdAt)),
          p.cardPanMasked,
          p.failureReason,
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
