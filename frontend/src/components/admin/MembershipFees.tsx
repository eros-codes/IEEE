'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, toLatinDigits, toman } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { Button } from '../ui/Button';
import { Field, FormError, Input } from '../ui/Form';
import a from './admin.module.css';

/** GET /admin/memberships/report */
export interface MembershipReport {
  paid: number;
  total: string;
  charity: string;
  cardsToIssue: number;
  fee: string;
  charityPercent: number;
  charityName: string | null;
}

/**
 * The one-time membership fee (0 = free: approval alone makes a member), the charity's share of it and its name,
 * and what was collected: fees paid, the charity's part (each at the percent of the day that member was approved)
 * and the cards still to hand out. A new fee only applies to requests approved from now on.
 */
export function MembershipFees() {
  const { data: r, reload } = useApi<MembershipReport>('/admin/memberships/report');
  if (!r) return null;
  return <Fees key={`${r.fee}-${r.charityPercent}-${r.charityName}`} r={r} reload={reload} />;
}

function Fees({ r, reload }: { r: MembershipReport; reload: () => Promise<unknown> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const canEdit = has(me, 'members.review');
  const [fee, setFee] = useState(String(BigInt(r.fee) / 10n));
  const [pct, setPct] = useState(String(r.charityPercent));
  const [charity, setCharity] = useState(r.charityName ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = toLatinDigits(fee).replace(/[,٬\s]/g, '');
    const p = Number(toLatinDigits(pct));
    if (!/^\d{1,11}$/.test(t)) return setErr('مبلغ را به تومان و فقط با عدد وارد کنید');
    if (!Number.isInteger(p) || p < 0 || p > 100) return setErr('درصد خیریه بین ۰ تا ۱۰۰ است');
    setBusy(true);
    setErr(null);
    try {
      await api('/admin/memberships/terms', { method: 'PUT', json: { fee: String(BigInt(t) * 10n), charityPercent: p, charityName: charity.trim() || null } });
      toast.ok('حق عضویت ذخیره شد');
      await reload();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={a.box} aria-labelledby="fees-h">
      <div className={a.boxHead}>
        <h2 id="fees-h">حق عضویت</h2>
        <span className={a.small}>{BigInt(r.fee) > 0n ? `فعلاً ${toman(r.fee)}` : 'فعلاً رایگان (تأیید ادمین کافی است)'}</span>
      </div>
      <ul className={a.stats}>
        <li className={a.stat}>
          <span className={a.statHead}>اعضای پرداخت‌کرده</span>
          <strong>{faDigits(r.paid)}</strong>
        </li>
        <li className={a.stat}>
          <span className={a.statHead}>جمع حق عضویت‌ها</span>
          <strong>{toman(r.total)}</strong>
        </li>
        <li className={a.stat}>
          <span className={a.statHead}>سهم خیریه</span>
          <strong>{toman(r.charity)}</strong>
          <small className={a.muted}>{r.charityName ? `برای ${r.charityName}` : 'خیریه هنوز انتخاب نشده'}</small>
        </li>
        <li className={a.stat}>
          <span className={a.statHead}>کارت‌های تحویل‌نشده</span>
          <strong>{faDigits(r.cardsToIssue)}</strong>
        </li>
      </ul>
      {canEdit && (
        <form onSubmit={save} noValidate className={a.toolbar} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Field label="مبلغ (تومان)" hint="۰ یعنی رایگان">
            {({ id, describedBy }) => <Input id={id} ltr inputMode="numeric" aria-describedby={describedBy} value={fee} onChange={(e) => setFee(e.target.value)} />}
          </Field>
          <Field label="سهم خیریه (درصد)">{({ id }) => <Input id={id} ltr inputMode="numeric" maxLength={3} value={pct} onChange={(e) => setPct(e.target.value)} />}</Field>
          <Field label="نام خیریه" hint="اختیاری؛ وقتی مشخص شد">
            {({ id, describedBy }) => <Input id={id} maxLength={150} aria-describedby={describedBy} value={charity} onChange={(e) => setCharity(e.target.value)} />}
          </Field>
          <Button type="submit" loading={busy}>
            ذخیره
          </Button>
        </form>
      )}
      <FormError>{err}</FormError>
      {canEdit && <p className={a.small}>مبلغ جدید فقط برای درخواست‌هایی است که از این به بعد تأیید می‌شوند؛ کسانی که قبلاً عضو شده‌اند عضو می‌مانند.</p>}
    </section>
  );
}
