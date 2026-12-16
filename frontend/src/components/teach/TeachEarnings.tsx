'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import { courseHref } from '@/lib/courses';
import { JALALI_MONTHS, faDigits, formatJalali, jalaliMonthOf, lastJalaliMonths, toLatinDigits, toman, tomanShort } from '@/lib/fa';
import { EARNING_LABEL, EARNING_TONE, type Earnings } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Pagination } from '@/components/site/Pagination';
import { Button } from '@/components/ui/Button';
import { Field, FormError, Input } from '@/components/ui/Form';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { Failed } from './TeachDashboard';
import t from './teach.module.css';
import styles from './TeachEarnings.module.css';
import { useApi } from '@/lib/query';

const NO_SPEAKER = 'پروفایل مدرس تو هنوز به حسابت وصل نشده؛ با ادمین انجمن هماهنگ کن.';
export type PayoutInfo = { iban: string | null; holderName: string | null };
const why = (e: unknown) => (e instanceof ApiError && e.code === 'no_speaker_profile' ? NO_SPEAKER : errorText(e));

/** «درآمد و تسویه»: my share of each sale, what can be paid out now, past payouts and the account they go to. */
export function TeachEarnings() {
  const params = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);

  const { data, failed, reload: load } = useApi<Earnings>(`/me/earnings?page=${page}&pageSize=20`, { keep: true, why });

  if (failed)
    return (
      <>
        <PageHead title="درآمد و تسویه" />
        <Failed text={failed} retry={load} />
      </>
    );
  if (!data) return <Loading />;
  const { totals } = data;
  const all = BigInt(totals.pending.amount) + BigInt(totals.available.amount) + BigInt(totals.paid.amount);
  const lastPaid = data.payouts.find((p) => p.status === 'paid' && p.paidAt);
  const cards: { icon: IconName; label: string; value: bigint | string; note: string; warn?: boolean }[] = [
    { icon: 'layers', label: 'کل درآمد (تومان)', value: all, note: `از ${faDigits(totals.pending.count + totals.available.count + totals.paid.count)} فروش` },
    { icon: 'check', label: 'قابل تسویه', value: totals.available.amount, note: 'بعد از پایان مهلت بازگشت وجه' },
    { icon: 'clock', label: 'در انتظار', value: totals.pending.amount, note: 'فروش‌هایی که هنوز در مهلت بازگشت‌اند', warn: true },
    { icon: 'download', label: 'پرداخت‌شده', value: totals.paid.amount, note: lastPaid ? `آخرین تسویه: ${formatJalali(lastPaid.paidAt)}` : 'هنوز تسویه‌ای نشده' },
  ];

  return (
    <>
      <PageHead title="درآمد و تسویه" />
      <ul className={t.stats}>
        {cards.map((c) => (
          <li key={c.label} className={t.stat}>
            <span className={t.statHead}>
              {c.label}
              <Icon name={c.icon} size={18} />
            </span>
            <strong title={toman(c.value.toString())}>{tomanShort(c.value.toString())}</strong>
            <small className={c.warn ? t.warn : undefined}>{c.note}</small>
          </li>
        ))}
      </ul>

      <div className={styles.grid}>
        <Chart recent={data.recent} />
        <div className={styles.side}>
          <PayoutAccount />
          <section className={styles.box} aria-labelledby="share-t">
            <h2 id="share-t">سهم من از هر دوره</h2>
            {data.shares.length ? (
              <ul className={styles.shares}>
                {data.shares.map((s) => (
                  <li key={s.course.slug}>
                    {s.course.status === 'published' ? <Link href={courseHref(s.course.slug)}>{s.course.titleFa}</Link> : <span>{s.course.titleFa}</span>}
                    <b>{faDigits(s.sharePercent)}٪</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.small}>هنوز مدرس دوره‌ای نیستی.</p>
            )}
            <p className={styles.small}>درصدها رو ادمین تعیین می‌کنه و برای هر فروش، درصدِ همون لحظه ثبت می‌شه.</p>
          </section>
        </div>
      </div>

      <section className={styles.block} aria-labelledby="sales-t">
        <h2 id="sales-t">فروش‌ها و سهم من</h2>
        {data.items.length ? (
          <>
            <div className={t.tableWrap}>
              <table className={t.table}>
                <thead>
                  <tr>
                    <th scope="col">تاریخ</th>
                    <th scope="col">دوره</th>
                    <th scope="col">مبلغ پرداختی</th>
                    <th scope="col">سهم</th>
                    <th scope="col">درآمد من</th>
                    <th scope="col">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id}>
                      <td className={styles.nowrap}>{formatJalali(e.createdAt)}</td>
                      <td className={styles.course}>{e.course.titleFa}</td>
                      <td className={styles.nowrap}>{toman(e.saleAmount, false)}</td>
                      <td>{faDigits(e.sharePercent)}٪</td>
                      <td className={styles.money}>{toman(e.amount, false)}</td>
                      <td>
                        <Pill tone={EARNING_TONE[e.status]}>{EARNING_LABEL[e.status]}</Pill>
                        {e.status === 'pending' && (
                          // a pre-sale's share waits for the course to be published (a far-off placeholder date until then)
                          <span className={styles.until}>{e.availableAt.startsWith('9999') ? 'بعد از انتشار دوره' : `تا ${formatJalali(e.availableAt)}`}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.small}>مبلغ‌ها به تومان. سهمِ فروش‌هایی که بازگشت وجه می‌خورن از تسویهٔ بعدی کم می‌شه.</p>
            <Pagination page={data.page} pages={data.pages} href={(p) => (p > 1 ? `/teach/earnings?page=${p}` : '/teach/earnings')} />
          </>
        ) : (
          <div className={t.empty}>
            <Icon name="layers" size={28} />
            <p>هنوز فروشی ثبت نشده.</p>
          </div>
        )}
      </section>

      {data.payouts.length > 0 && (
        <section className={styles.block} aria-labelledby="payouts-t">
          <h2 id="payouts-t">تسویه‌های قبلی</h2>
          <div className={t.tableWrap}>
            <table className={t.table}>
              <thead>
                <tr>
                  <th scope="col">تاریخ</th>
                  <th scope="col">مبلغ (تومان)</th>
                  <th scope="col">دورهٔ زمانی</th>
                  <th scope="col">کد پیگیری بانک</th>
                  <th scope="col">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {data.payouts.map((p) => (
                  <tr key={p.id}>
                    <td className={styles.nowrap}>{p.paidAt ? formatJalali(p.paidAt) : '—'}</td>
                    <td className={styles.money}>{toman(p.amount, false)}</td>
                    <td>{p.periodFrom || p.periodTo ? `${p.periodFrom ? formatJalali(p.periodFrom) : '…'} تا ${p.periodTo ? formatJalali(p.periodTo) : '…'}` : '—'}</td>
                    <td className="mono" dir="ltr">
                      {p.bankReference ?? '—'}
                    </td>
                    <td>
                      <Pill tone={p.status === 'paid' ? 'ok' : 'copper'}>{p.status === 'paid' ? 'واریز شد' : 'در حال آماده‌سازی'}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

/** Six Persian months up to this one, each the sum of that month's (not refunded) earnings. */
function Chart({ recent }: { recent: Earnings['recent'] }) {
  const months = lastJalaliMonths(6).map((x) => ({ ...x, sum: 0n }));
  for (const r of recent) {
    const at = jalaliMonthOf(r.createdAt);
    const slot = months.find((x) => x.y === at.y && x.m === at.m);
    if (slot) slot.sum += BigInt(r.amount);
  }
  const top = months.reduce((a, b) => (b.sum > a ? b.sum : a), 0n);
  return (
    <section className={styles.box} aria-labelledby="chart-t">
      <h2 id="chart-t">درآمد ماهانه (تومان)</h2>
      <ol className={styles.chart}>
        {months.map((x, i) => {
          const h = top > 0n ? Math.max(Number((x.sum * 1000n) / top) / 10, x.sum > 0n ? 3 : 0) : 0;
          return (
            <li key={`${x.y}-${x.m}`} className={i === months.length - 1 ? styles.now : undefined}>
              <span className={styles.val}>{x.sum > 0n ? tomanShort(x.sum) : '۰'}</span>
              <span className={styles.col} aria-hidden="true">
                <i style={{ height: `${h}%` }} />
              </span>
              <span className={styles.mon}>
                {JALALI_MONTHS[x.m - 1]}
                <span className="sr-only">
                  {' '}
                  {faDigits(x.y)}: {toman(x.sum.toString())}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Where payouts go. The API only ever returns the IBAN masked; changing it needs the full number again. */
export function PayoutAccount() {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [iban, setIban] = useState('');
  const [holder, setHolder] = useState('');
  const [bad, setBad] = useState<{ iban?: string; holder?: string }>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: info, failed, set: setInfo } = useApi<PayoutInfo>('/me/payout-info', { why });

  const open = () => {
    setIban('');
    setHolder(info?.holderName ?? '');
    setBad({});
    setErr(null);
    setEditing(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    let v = toLatinDigits(iban).replace(/[\s-]/g, '').toUpperCase();
    if (/^\d{24}$/.test(v)) v = `IR${v}`;
    const b: typeof bad = {};
    if (!/^IR\d{24}$/.test(v)) b.iban = 'شبا: IR و ۲۴ رقم';
    if (holder.trim().length < 3) b.holder = 'نام صاحب حساب رو کامل بنویس';
    setBad(b);
    if (b.iban || b.holder) return;
    setBusy(true);
    setErr(null);
    try {
      setInfo(await api<PayoutInfo>('/me/payout-info', { method: 'PUT', json: { iban: v, holderName: holder.trim() } }));
      setEditing(false);
      toast.ok('حساب تسویه ذخیره شد');
    } catch (e2) {
      if (e2 instanceof ApiError && e2.code === 'bad_iban') setBad({ iban: 'این شمارهٔ شبا معتبر نیست؛ دوباره چک کن' });
      else setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.box} aria-labelledby="acc-t">
      <h2 id="acc-t">حساب تسویه</h2>
      {failed ? (
        <p className={styles.small}>{failed}</p>
      ) : !info ? (
        <Loading />
      ) : editing ? (
        <form className={styles.accForm} onSubmit={save} noValidate>
          <Field label="شمارهٔ شبا" required hint="۲۴ رقم بعد از IR" error={bad.iban}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                ltr
                inputMode="numeric"
                autoComplete="off"
                placeholder="IR000000000000000000000000"
                aria-describedby={describedBy}
                invalid={invalid}
                value={iban}
                maxLength={34}
                onChange={(e) => (setIban(e.target.value), setBad((x) => ({ ...x, iban: undefined })))}
              />
            )}
          </Field>
          <Field label="نام صاحب حساب" required error={bad.holder}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                value={holder}
                maxLength={200}
                onChange={(e) => (setHolder(e.target.value), setBad((x) => ({ ...x, holder: undefined })))}
              />
            )}
          </Field>
          <FormError>{err}</FormError>
          <div className={styles.accActions}>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
              انصراف
            </Button>
            <Button type="submit" loading={busy}>
              ذخیره
            </Button>
          </div>
        </form>
      ) : (
        <>
          {info.iban ? (
            <div className={styles.card}>
              <span>شمارهٔ شبا</span>
              <b className="mono" dir="ltr">
                {info.iban}
              </b>
              <span>به نام: {info.holderName}</span>
            </div>
          ) : (
            <p className={styles.warnText}>
              <Icon name="alert" size={16} />
              هنوز حسابی ثبت نکردی؛ بدون شبا تسویه انجام نمی‌شه.
            </p>
          )}
          <p className={styles.small}>شبا رمزگذاری‌شده ذخیره می‌شه و فقط ۴ رقم آخرش نمایش داده می‌شه.</p>
          <Button variant="secondary" full onClick={open}>
            <Icon name="edit" size={15} />
            {info.iban ? 'تغییر حساب' : 'ثبت حساب'}
          </Button>
        </>
      )}
    </section>
  );
}
