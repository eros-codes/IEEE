'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { copyText } from '@/lib/hooks';
import { dateShort, faDigits, formatDateTime, formatJalali, toLatinDigits, toman, tomanShort } from '@/lib/fa';
import { Avatar } from '../../layout/Avatar';
import { Button } from '../../ui/Button';
import { Field, FormError, Input } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Money.module.css';
import { useAll, useApi } from '@/lib/query';

export interface Balance {
  speakerId: string;
  fullNameFa: string;
  photoUrl: string | null;
  courses: number;
  holderName: string | null;
  iban: string | null;
  lastPaidAt: string | null;
  drafts: number;
  pending: string;
  available: string;
  paid: string;
  reversed: string;
}
export interface Payout {
  id: string;
  speakerId: string;
  amount: string;
  status: 'draft' | 'paid' | 'cancelled';
  bankReference: string | null;
  note: string | null;
  createdAt: string;
  paidAt: string | null;
  speaker: { id: string; fullNameFa: string };
  _count: { instructorEarnings: number };
}
interface Earning {
  id: string;
  saleAmount: string;
  sharePercent: number;
  amount: string;
  kind: 'sale' | 'clawback';
  status: string;
  createdAt: string;
  course: { titleFa: string };
}
const big = (s: string) => BigInt(s);

/**
 * «تسویهٔ مدرس‌ها»: each instructor's balance (what's past the refund window and can be paid, what's still
 * waiting), draft payouts made from it, and recording the bank transfer once it's done.
 */
export function Payouts() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [paying, setPaying] = useState<Payout | null>(null);
  const balancesQ = useApi<Balance[]>('/admin/instructors/balances');
  const draftsQ = useApi<{ items: Payout[] }>('/admin/payouts?status=draft&pageSize=50');
  const historyQ = useApi<{ items: Payout[] }>('/admin/payouts?status=paid&pageSize=20');
  const { failed, reload: load } = useAll(balancesQ, draftsQ, historyQ);
  const balances = balancesQ.data;
  const drafts = draftsQ.data?.items;
  const history = historyQ.data?.items;

  const create = async (b: Balance) => {
    setBusy(b.speakerId);
    try {
      const p = await api<Pick<Payout, 'id' | 'amount'>>('/admin/payouts', { method: 'POST', json: { speakerId: b.speakerId } });
      toast.ok(`پیش‌نویس تسویهٔ ${b.fullNameFa} ساخته شد: ${toman(p.amount)}`);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const cancel = async (p: Payout) => {
    setBusy(p.id);
    try {
      await api(`/admin/payouts/${p.id}/cancel`, { method: 'POST' });
      toast.ok('پیش‌نویس لغو شد؛ مبلغش دوباره قابل تسویه است');
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const sum = (k: 'available' | 'pending' | 'paid') => (balances ?? []).reduce((s, b) => s + big(b[k]), 0n);
  const owed = (balances ?? []).filter((b) => big(b.available) > 0n);
  return (
    <>
      <AdminHead title="تسویه با مدرس‌ها" crumbs={[{ label: 'مالی' }, { label: 'تسویه' }]}>
        <Button
          variant="secondary"
          size="sm"
          disabled={!history?.length}
          onClick={() =>
            history &&
            downloadCsv('payouts', [
              ['مدرس', 'مبلغ (تومان)', 'کد پیگیری بانک', 'تاریخ واریز', 'تعداد فروش', 'یادداشت'],
              ...history.map((p) => [
                p.speaker.fullNameFa,
                (big(p.amount) / 10n).toString(),
                p.bankReference,
                p.paidAt ? toLatinDigits(formatJalali(p.paidAt)) : '',
                p._count.instructorEarnings,
                p.note,
              ]),
            ])
          }
        >
          <Icon name="download" size={15} />
          خروجی Excel واریزها
        </Button>
      </AdminHead>
      <div className={a.page}>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !balances || !drafts || !history ? (
          <Loading />
        ) : (
          <>
            <ul className={a.stats}>
              <li className={a.stat}>
                <span className={a.statHead}>
                  قابل تسویه (تومان)
                  <Icon name="card" size={18} />
                </span>
                <strong>{tomanShort(sum('available'))}</strong>
                <small className={owed.length ? undefined : a.muted}>{faDigits(owed.length)} مدرس</small>
              </li>
              <li className={a.stat}>
                <span className={a.statHead}>
                  در مهلت بازگشت وجه
                  <Icon name="clock" size={18} />
                </span>
                <strong>{tomanShort(sum('pending'))}</strong>
                <small className={a.muted}>بعد از مهلت قابل تسویه می‌شه</small>
              </li>
              <li className={a.stat}>
                <span className={a.statHead}>
                  پرداخت‌شده تا حالا
                  <Icon name="download" size={18} />
                </span>
                <strong>{tomanShort(sum('paid'))}</strong>
                <small className={a.muted}>{faDigits(history.length)} واریز اخیر</small>
              </li>
              <li className={a.stat}>
                <span className={a.statHead}>
                  پیش‌نویس منتظر واریز
                  <Icon name="file" size={18} />
                </span>
                <strong>{faDigits(drafts.length)}</strong>
                <small className={drafts.length ? a.warn : a.muted}>
                  {drafts.length ? tomanShort(drafts.reduce((s, p) => s + big(p.amount), 0n)) + ' تومان' : 'چیزی منتظر نیست'}
                </small>
              </li>
            </ul>

            {drafts.length > 0 && (
              <section className={a.box} aria-labelledby="dr-t">
                <div className={a.boxHead}>
                  <h2 id="dr-t">پیش‌نویس‌های منتظر واریز</h2>
                </div>
                <ul className={styles.drafts}>
                  {drafts.map((p) => (
                    <Draft key={p.id} payout={p} busy={busy === p.id} onPaid={() => setPaying(p)} onCancel={() => void cancel(p)} />
                  ))}
                </ul>
              </section>
            )}

            <section className={a.box} aria-labelledby="bl-t">
              <div className={a.boxHead}>
                <h2 id="bl-t">ماندهٔ حساب مدرس‌ها</h2>
              </div>
              {balances.length === 0 ? (
                <p className={a.small}>هنوز فروشی با سهم مدرس ثبت نشده.</p>
              ) : (
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">ماندهٔ حساب مدرس‌ها</caption>
                    <thead>
                      <tr>
                        <th scope="col">مدرس</th>
                        <th scope="col">دوره‌ها</th>
                        <th scope="col">قابل تسویه</th>
                        <th scope="col">در انتظار</th>
                        <th scope="col">آخرین تسویه</th>
                        <th scope="col">شبا</th>
                        <th scope="col">
                          <span className="sr-only">کارها</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {balances.map((b) => (
                        <tr key={b.speakerId}>
                          <td>
                            <span className={a.person}>
                              <Avatar user={{ firstNameFa: b.fullNameFa, lastNameFa: '', avatarUrl: b.photoUrl }} size={32} />
                              <span>
                                <strong>{b.fullNameFa}</strong>
                                {b.holderName && b.holderName !== b.fullNameFa && <small>به نام {b.holderName}</small>}
                              </span>
                            </span>
                          </td>
                          <td className={a.num}>{faDigits(b.courses)} دوره</td>
                          <td className={`${a.num} ${big(b.available) > 0n ? styles.money : ''}`}>{toman(b.available, false)}</td>
                          <td className={a.num}>{toman(b.pending, false)}</td>
                          <td className={a.num}>{b.lastPaidAt ? dateShort(b.lastPaidAt) : '—'}</td>
                          <td className={`${a.nowrap} mono`}>{b.iban ? `•••• ${b.iban.slice(-4)}` : <span className={styles.missing}>ثبت نشده</span>}</td>
                          <td>
                            {big(b.available) > 0n && b.iban ? (
                              <Button
                                size="sm"
                                onClick={() => void create(b)}
                                loading={busy === b.speakerId}
                                disabled={!!busy || b.drafts > 0}
                                title={b.drafts ? 'یه پیش‌نویس منتظر واریز داره' : undefined}
                              >
                                <Icon name="card" size={15} />
                                ساخت تسویه
                              </Button>
                            ) : big(b.available) > 0n ? (
                              <small className={a.small}>منتظر ثبت شبا در پنل مدرس</small>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className={a.small}>سهم هر فروش بعد از مهلت بازگشت وجه «قابل تسویه» می‌شه. اگه فروشی بعد از تسویه برگشت بخوره، مبلغش از تسویهٔ بعدی کم می‌شه.</p>
            </section>

            {history.length > 0 && (
              <section className={a.box} aria-labelledby="hs-t">
                <div className={a.boxHead}>
                  <h2 id="hs-t">واریزهای اخیر</h2>
                </div>
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">واریزهای اخیر</caption>
                    <thead>
                      <tr>
                        <th scope="col">مدرس</th>
                        <th scope="col">مبلغ (تومان)</th>
                        <th scope="col">کد پیگیری بانک</th>
                        <th scope="col">تاریخ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((p) => (
                        <tr key={p.id}>
                          <td>{p.speaker.fullNameFa}</td>
                          <td className={a.num}>{toman(p.amount, false)}</td>
                          <td className="mono">{p.bankReference}</td>
                          <td className={a.num}>{p.paidAt ? formatDateTime(p.paidAt) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
      {paying && <PaidDialog payout={paying} onClose={() => setPaying(null)} onDone={load} />}
    </>
  );
}

/** One draft: the sales in it, and the full IBAN to copy into the bank (reading it is logged). */
function Draft({ payout, busy, onPaid, onCancel }: { payout: Payout; busy: boolean; onPaid: () => void; onCancel: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [iban, setIban] = useState<{ iban: string | null; holderName: string | null } | null>(null);
  // the sales in it, read when the draft is first opened (then kept in the cache)
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const salesQ = useApi<{ items: Earning[] }>(opened ? `/admin/earnings?payoutId=${payout.id}&pageSize=100` : null);
  const rows = salesQ.failed ? [] : (salesQ.data?.items ?? null);
  const reveal = async () => {
    try {
      setIban(await api<{ iban: string | null; holderName: string | null }>(`/admin/instructors/${payout.speakerId}/payout-info`));
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <li className={styles.draft}>
      <div className={styles.draftHead}>
        <span>
          <strong>{payout.speaker.fullNameFa}</strong>
          <small>
            {faDigits(payout._count.instructorEarnings)} قلم، ساخته‌شده {formatDateTime(payout.createdAt)}
          </small>
        </span>
        <strong className={styles.money}>{toman(payout.amount)}</strong>
        <Pill tone="muted">پیش‌نویس</Pill>
      </div>
      <div className={styles.ibanRow}>
        {iban ? (
          <>
            <span className="mono ltr">{iban.iban ?? '—'}</span>
            <span>{iban.holderName}</span>
            {iban.iban && (
              <Button size="sm" variant="ghost" onClick={async () => toast.ok((await copyText(iban.iban!)) ? 'شبا کپی شد' : 'کپی نشد')}>
                <Icon name="copy" size={15} />
                کپی
              </Button>
            )}
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => void reveal()}>
            <Icon name="eye" size={15} />
            نمایش شبای کامل
          </Button>
        )}
      </div>
      <div className={styles.draftActions}>
        <Button size="sm" onClick={onPaid} disabled={busy}>
          <Icon name="check" size={15} />
          ثبت واریز
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'بستن جزئیات' : 'فروش‌های این تسویه'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} loading={busy}>
          لغو پیش‌نویس
        </Button>
      </div>
      {open &&
        (!rows ? (
          <Loading />
        ) : (
          <table className={`${a.table} ${styles.lines}`}>
            <thead>
              <tr>
                <th scope="col">دوره</th>
                <th scope="col">مبلغ فروش</th>
                <th scope="col">سهم</th>
                <th scope="col">مبلغ مدرس</th>
                <th scope="col">تاریخ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.course.titleFa}
                    {r.kind === 'clawback' && <small className={styles.missing}> (کسر بابت بازگشت وجه)</small>}
                  </td>
                  <td className={a.num}>{toman(r.saleAmount, false)}</td>
                  <td className={a.num}>{faDigits(r.sharePercent)}٪</td>
                  <td className={a.num}>{toman(r.amount, false)}</td>
                  <td className={a.num}>{dateShort(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </li>
  );
}

function PaidDialog({ payout, onClose, onDone }: { payout: Payout; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    if (toLatinDigits(ref.trim()).length < 3) return setErr('کد پیگیری انتقال بانکی رو وارد کن.');
    setBusy(true);
    try {
      await api(`/admin/payouts/${payout.id}/paid`, { method: 'POST', json: { bankReference: toLatinDigits(ref.trim()) } });
      toast.ok(`واریز ${payout.speaker.fullNameFa} ثبت شد`);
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
      title={`ثبت واریز — ${payout.speaker.fullNameFa}`}
      footer={
        <>
          <Button onClick={() => void run()} loading={busy}>
            ثبت پرداخت‌شده
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <p className={a.small}>
        اول {toman(payout.amount)} رو به شبای مدرس واریز کن، بعد کد پیگیری انتقال رو اینجا بنویس. همهٔ فروش‌های این تسویه «پرداخت‌شده» می‌شن و مدرس توی پنلش می‌بینه. مبلغ همینه که
        واریز می‌کنی؛ اگه فروشی در این فاصله برگشت خورده باشه، سهمش به‌صورت بدهی از تسویهٔ بعدی مدرس کم می‌شه.
      </p>
      <Field label="کد پیگیری انتقال بانکی" required>
        {({ id }) => <Input id={id} ltr value={ref} maxLength={100} autoFocus onChange={(e) => (setRef(e.target.value), setErr(null))} />}
      </Field>
      <FormError>{err}</FormError>
    </Modal>
  );
}
