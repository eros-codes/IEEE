'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { formatDateTime } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { SOURCE_LABEL, TIERS, TIER_LABEL, type Tier } from '@/lib/tiers';
import { Button } from '../ui/Button';
import { Field, FormError, Select, Textarea } from '../ui/Form';
import { Loading } from '../ui/Spinner';
import { TierBadge } from '../ui/TierBadge';
import a from './admin.module.css';

/** GET /admin/memberships/:id/tier */
interface History {
  tier: Tier;
  tierChangedAt: string | null;
  changes: {
    id: string;
    fromTier: Tier;
    toTier: Tier;
    source: string;
    reason: string;
    createdAt: string;
    actor: { firstNameFa: string; lastNameFa: string } | null;
  }[];
}

/**
 * A member's tier: what it is, moving them to another one (the reason is required and kept), and how it got here.
 * Graduates (master's or PhD) also get the graduate discount when it's larger; that comes from their education.
 */
export function MemberTier({ membershipId, canEdit, graduate, onChanged }: { membershipId: string; canEdit: boolean; graduate: boolean; onChanged: () => Promise<unknown> }) {
  const toast = useToast();
  const { data, failed, reload } = useApi<History>(`/admin/memberships/${membershipId}/tier`);
  const [tier, setTier] = useState<Tier | ''>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tier) return setErr('سطح جدید رو انتخاب کن');
    if (reason.trim().length < 3) return setErr('دلیل تغییر سطح رو بنویس؛ توی تاریخچه می‌مونه');
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/memberships/${membershipId}/tier`, { method: 'PUT', json: { tier, reason: reason.trim() } });
      toast.ok(`سطح عضو به ${TIER_LABEL[tier]} تغییر کرد`);
      setTier('');
      setReason('');
      await Promise.all([reload(), onChanged()]);
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`tier-h-${membershipId}`} data-testid="member-tier">
      <div className={a.boxHead}>
        <h3 id={`tier-h-${membershipId}`}>سطح عضو</h3>
        {data && <TierBadge tier={data.tier} />}
        {graduate && <TierBadge tier="graduate" prefix="" />}
      </div>
      {failed ? (
        <p className={a.small}>تاریخچهٔ سطح بار نشد.</p>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {canEdit && (
            <form onSubmit={save} noValidate>
              <Field label="سطح جدید">
                {({ id }) => (
                  <Select id={id} value={tier} onChange={(e) => (setTier(e.target.value as Tier), setErr(null))}>
                    <option value="">انتخاب کن</option>
                    {TIERS.filter((t) => t !== data.tier).map((t) => (
                      <option key={t} value={t}>
                        {TIER_LABEL[t]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="دلیل" hint="مثلاً «عضو شورای مرکزی» یا «کمک در برگزاری همایش»؛ توی تاریخچه می‌مونه">
                {({ id, describedBy }) => (
                  <Textarea id={id} rows={2} maxLength={500} aria-describedby={describedBy} value={reason} onChange={(e) => (setReason(e.target.value), setErr(null))} />
                )}
              </Field>
              <FormError>{err}</FormError>
              <Button type="submit" size="sm" loading={busy}>
                تغییر سطح
              </Button>
            </form>
          )}
          {data.changes.length > 0 && (
            <ol className={a.timeline} aria-label="تاریخچهٔ سطح">
              {data.changes.map((c) => (
                <li key={c.id}>
                  <strong>
                    {TIER_LABEL[c.fromTier]} ← {TIER_LABEL[c.toTier]}
                  </strong>{' '}
                  <span>«{c.reason}»</span>
                  <small className={a.small}>
                    {' '}
                    — {c.actor ? `${c.actor.firstNameFa} ${c.actor.lastNameFa}` : (SOURCE_LABEL[c.source] ?? c.source)}، {formatDateTime(c.createdAt)}
                  </small>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
