'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, toLatinDigits } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { TIER_KINDS, TIER_LABEL, type TierDiscounts as Discounts, type TierKind } from '@/lib/tiers';
import { Button } from '../ui/Button';
import { Field, FormError, Input } from '../ui/Form';
import { TierBadge } from '../ui/TierBadge';
import a from './admin.module.css';

/**
 * Percent off courses and events for each tier and for graduates, taken off the member price (rounded down to a
 * whole 1,000 toman). A member with both gets the larger; an event or a course can opt out.
 */
export function TierDiscounts() {
  const { data, reload } = useApi<Discounts>('/membership/tier-discounts');
  if (!data) return null;
  return <Form key={TIER_KINDS.map((k) => data[k]).join('-')} d={data} reload={reload} />;
}

function Form({ d, reload }: { d: Discounts; reload: () => Promise<unknown> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const canEdit = has(me, 'members.review');
  const [v, setV] = useState<Record<TierKind, string>>(() => Object.fromEntries(TIER_KINDS.map((k) => [k, String(d[k])])) as Record<TierKind, string>);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const out = {} as Record<TierKind, number>;
    for (const k of TIER_KINDS) {
      const n = Number(toLatinDigits(v[k]).trim() || '0');
      if (!Number.isInteger(n) || n < 0 || n > 100) return setErr(`درصد «${TIER_LABEL[k]}» باید عددی بین ۰ تا ۱۰۰ باشد`);
      out[k] = n;
    }
    setBusy(true);
    setErr(null);
    try {
      await api('/admin/memberships/tier-discounts', { method: 'PUT', json: out });
      toast.ok('تخفیف سطح‌ها ذخیره شد');
      await reload();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={a.box} aria-labelledby="tiers-h">
      <div className={a.boxHead}>
        <h2 id="tiers-h">تخفیف سطح اعضا</h2>
        <span className={a.small}>درصد تخفیف دوره‌ها و رویدادها، روی قیمت اعضا</span>
      </div>
      {canEdit ? (
        <form onSubmit={save} noValidate className={a.toolbar} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          {TIER_KINDS.map((k) => (
            <Field key={k} label={<TierBadge tier={k} prefix="" />}>
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  ltr
                  inputMode="numeric"
                  maxLength={3}
                  aria-label={`درصد تخفیف ${TIER_LABEL[k]}`}
                  aria-describedby={describedBy}
                  value={v[k]}
                  onChange={(e) => (setV((s) => ({ ...s, [k]: e.target.value })), setErr(null))}
                  style={{ width: 90 }}
                />
              )}
            </Field>
          ))}
          <Button type="submit" loading={busy}>
            ذخیرهٔ تخفیف‌ها
          </Button>
        </form>
      ) : (
        <div className={a.chips}>
          {TIER_KINDS.map((k) => (
            <span key={k}>
              {TIER_LABEL[k]}: {faDigits(d[k])}٪
            </span>
          ))}
        </div>
      )}
      <FormError>{err}</FormError>
      {canEdit && (
        <p className={a.small}>
          هر عضو تازه از سطح آبی شروع می‌کنه؛ «تحصیلات تکمیلی» برای اعضای ارشد و دکتراست. مبلغ بعد از تخفیف به پایین گرد می‌شه (هزار تومن کامل). عضوی که هم سطح داره هم تحصیلات
          تکمیلی، تخفیف بزرگ‌تر رو می‌گیره. هر دوره یا رویداد می‌تونه تخفیف سطح رو خاموش کنه. ثبت‌نام‌های قبلی دست نمی‌خورن.
        </p>
      )}
    </section>
  );
}
