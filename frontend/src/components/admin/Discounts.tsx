'use client';

import { useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { dateShort, faDigits, formatDateTime, jalaliText, parseJalali, tehranParts, tehranToIso, toLatinDigits, toman } from '@/lib/fa';
import { Button } from '../ui/Button';
import { Choices, Field, FieldSet, FormError, Input, Select, Switch } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead } from './AdminShell';
import { Failed } from './Failed';
import a from './admin.module.css';
import styles from './Discounts.module.css';
import { useAll, useApi } from '@/lib/query';
import { type Body } from '@/lib/api-contract';

type Scope = 'all' | 'events' | 'courses' | 'one_event' | 'one_course';
export interface Code {
  id: string;
  code: string;
  percentOff: number | null;
  amountOff: string | null;
  appliesTo: Scope;
  eventId: string | null;
  courseId: string | null;
  membersOnly: boolean;
  maxUses: number | null;
  usedCount: number;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  event: { id: string; titleFa: string } | null;
}
export interface Targets {
  events: { id: string; titleFa: string; startsAt: string; price: string; status: string }[];
  courses: { id: string; titleFa: string; price: string }[];
}
const SCOPE_LABEL: Record<Scope, string> = { all: 'همهٔ رویدادها و دوره‌ها', events: 'همهٔ رویدادها', courses: 'همهٔ دوره‌ها', one_event: 'یک رویداد', one_course: 'یک دوره' };

const blank = () => ({
  code: '',
  kind: 'percent' as 'percent' | 'amount',
  value: '',
  appliesTo: 'all' as Scope,
  target: '',
  maxUses: '',
  from: '',
  until: '',
  membersOnly: false,
  isActive: true,
});
type Draft = ReturnType<typeof blank>;
const fromCode = (c: Code): Draft => ({
  code: c.code,
  kind: c.percentOff !== null ? 'percent' : 'amount',
  value: c.percentOff !== null ? String(c.percentOff) : c.amountOff ? (BigInt(c.amountOff) / 10n).toString() : '',
  appliesTo: c.appliesTo,
  target: c.eventId ?? c.courseId ?? '',
  maxUses: c.maxUses ? String(c.maxUses) : '',
  from: c.validFrom ? jalaliText(tehranParts(c.validFrom)?.date) : '',
  until: c.validUntil ? jalaliText(tehranParts(c.validUntil)?.date) : '',
  membersOnly: c.membersOnly,
  isActive: c.isActive,
});
const randomCode = () => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(8));
  return `IEEE${Array.from(r, (n) => abc[n % abc.length]).join('')}`;
};
const state = (c: Code, now = Date.now()): [string, 'ok' | 'muted' | 'copper' | 'danger'] => {
  if (!c.isActive) return ['غیرفعال', 'muted'];
  if (c.validUntil && new Date(c.validUntil).getTime() <= now) return ['منقضی', 'danger'];
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return ['تمام‌شده', 'danger'];
  if (c.validFrom && new Date(c.validFrom).getTime() > now) return ['به‌زودی', 'copper'];
  return ['فعال', 'ok'];
};

/** «کدهای تخفیف»: every code with its use count and state, and a form to make or edit one (with a preview of the price a buyer would see). */
export function Discounts() {
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Code | 'new' | null>(null);
  const listQ = useApi<Code[]>('/admin/discounts');
  const targetsQ = useApi<Targets>('/admin/discounts/targets');
  const { failed, reload: load } = useAll(listQ, targetsQ);
  const list = listQ.data;
  const targets = targetsQ.data;
  const courseName = (id: string | null) => targets?.courses.find((c) => c.id === id)?.titleFa ?? 'یک دوره';
  const shown = (list ?? []).filter((c) => !q.trim() || c.code.includes(toLatinDigits(q.trim()).toUpperCase()));

  return (
    <>
      <AdminHead title="کدهای تخفیف" crumbs={[{ label: 'مالی' }, { label: 'کدهای تخفیف' }]}>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} />
          کد تخفیف جدید
        </Button>
      </AdminHead>
      <div className={a.page}>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !list || !targets ? (
          <Loading />
        ) : (
          <div className={editing ? a.split : undefined}>
            <div className={styles.listCol}>
              <div className={a.toolbar}>
                <div className={a.search}>
                  <Icon name="search" size={16} />
                  <Input type="search" aria-label="جستجوی کد" placeholder="جستجوی کد" value={q} maxLength={40} onChange={(e) => setQ(e.target.value)} />
                </div>
              </div>
              {shown.length === 0 ? (
                <div className={a.empty}>
                  <Icon name="card" size={28} />
                  <p>{q ? `کدی با «${q}» نیست.` : 'هنوز کد تخفیفی نساختی.'}</p>
                </div>
              ) : (
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">کدهای تخفیف</caption>
                    <thead>
                      <tr>
                        <th scope="col">کد</th>
                        <th scope="col">تخفیف</th>
                        <th scope="col">برای</th>
                        <th scope="col">استفاده</th>
                        <th scope="col">اعتبار</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">
                          <span className="sr-only">ویرایش</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((c) => {
                        const [label, tone] = state(c);
                        return (
                          <tr key={c.id} aria-selected={editing !== 'new' && editing?.id === c.id}>
                            <td className="mono">{c.code}</td>
                            <td className={a.nowrap}>{c.percentOff !== null ? `${faDigits(c.percentOff)}٪` : toman(c.amountOff)}</td>
                            <td>
                              {c.appliesTo === 'one_event' ? c.event?.titleFa : c.appliesTo === 'one_course' ? courseName(c.courseId) : SCOPE_LABEL[c.appliesTo]}
                              {c.membersOnly && <small className={a.small}>، فقط اعضا</small>}
                            </td>
                            <td className={a.num}>
                              {faDigits(c.usedCount)}
                              {c.maxUses !== null ? ` از ${faDigits(c.maxUses)}` : ''}
                            </td>
                            <td className={a.nowrap}>
                              {c.validFrom || c.validUntil ? `${c.validFrom ? dateShort(c.validFrom) : '…'} تا ${c.validUntil ? dateShort(c.validUntil) : '…'}` : 'بدون محدودیت'}
                            </td>
                            <td>
                              <Pill tone={tone}>{label}</Pill>
                            </td>
                            <td>
                              <button type="button" className={a.iconBtn} aria-label={`ویرایش ${c.code}`} onClick={() => setEditing(c)}>
                                <Icon name="edit" size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {editing && (
              <Editor
                key={editing === 'new' ? 'new' : editing.id}
                code={editing === 'new' ? null : editing}
                targets={targets}
                onClose={() => setEditing(null)}
                onSaved={async () => {
                  setEditing(null);
                  await load();
                }}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Editor({ code, targets, onClose, onSaved }: { code: Code | null; targets: Targets; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState<Draft>(() => (code ? fromCode(code) : blank()));
  const [err, setErr] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const used = (code?.usedCount ?? 0) > 0;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErr((e) => ({ ...e, [k]: '' }));
    setFormErr(null);
  };
  const options = useMemo(() => (f.appliesTo === 'one_event' ? targets.events : f.appliesTo === 'one_course' ? targets.courses : []), [f.appliesTo, targets]);

  // what a buyer would see, for the chosen event/course or a sample price
  const preview = useMemo(() => {
    const t = options.find((o) => o.id === f.target);
    const price = t ? BigInt(t.price) : 10_000_000n;
    const v = Number(toLatinDigits(f.value));
    if (!v || v < 0) return null;
    const off = f.kind === 'percent' ? (price * BigInt(Math.min(100, Math.round(v)))) / 100n : BigInt(Math.round(v)) * 10n > price ? price : BigInt(Math.round(v)) * 10n;
    return { name: t?.titleFa ?? 'نمونه (قیمت ۱ میلیون تومان)', price, off, final: price - off };
  }, [options, f.target, f.value, f.kind]);

  const save = async () => {
    const e: Record<string, string> = {};
    const c = toLatinDigits(f.code.trim()).toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(c)) e.code = '۳ تا ۴۰ حرف لاتین، عدد، - یا _';
    const v = toLatinDigits(f.value.trim()).replace(/[,٬]/g, '');
    if (f.kind === 'percent' && (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 100)) e.value = 'درصد بین ۱ تا ۱۰۰';
    if (f.kind === 'amount' && (!/^\d{1,12}$/.test(v) || Number(v) < 1)) e.value = 'مبلغ به تومان';
    if ((f.appliesTo === 'one_event' || f.appliesTo === 'one_course') && !f.target) e.target = 'انتخاب کن';
    const max = toLatinDigits(f.maxUses.trim());
    if (max && (!/^\d+$/.test(max) || Number(max) < 1)) e.maxUses = 'یه عدد مثبت؛ خالی = نامحدود';
    else if (max && Number(max) < (code?.usedCount ?? 0)) e.maxUses = `تا الان ${faDigits(code!.usedCount)} بار استفاده شده`;
    const from = f.from.trim() ? parseJalali(f.from) : null;
    const until = f.until.trim() ? parseJalali(f.until) : null;
    if (f.from.trim() && !from) e.from = 'مثل ۱۴۰۵/۰۹/۲۵';
    if (f.until.trim() && !until) e.until = 'مثل ۱۴۰۵/۱۰/۰۱';
    const fromIso = from ? tehranToIso(from, '00:00') : null;
    const untilIso = until ? tehranToIso(until, '23:59') : null;
    if (fromIso && untilIso && untilIso <= fromIso) e.until = 'پایان باید بعد از شروع باشه';
    if (Object.values(e).some(Boolean)) return setErr(e);
    setBusy(true);
    try {
      await api(code ? `/admin/discounts/${code.id}` : '/admin/discounts', {
        method: code ? 'PUT' : 'POST',
        json: {
          code: c,
          percentOff: f.kind === 'percent' ? Number(v) : null,
          amountOff: f.kind === 'amount' ? (BigInt(v) * 10n).toString() : null,
          appliesTo: f.appliesTo,
          eventId: f.appliesTo === 'one_event' ? f.target : null,
          courseId: f.appliesTo === 'one_course' ? f.target : null,
          membersOnly: f.membersOnly,
          maxUses: max ? Number(max) : null,
          validFrom: fromIso,
          validUntil: untilIso,
          isActive: f.isActive,
        } satisfies Body<'DiscountDto'>,
      });
      toast.ok(code ? `کد ${c} ذخیره شد` : `کد ${c} ساخته شد`);
      await onSaved();
    } catch (x) {
      setFormErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className={`${a.box} ${a.detail}`} aria-labelledby="dc-t">
      <div className={a.boxHead}>
        <h2 id="dc-t">{code ? `ویرایش ${code.code}` : 'کد تخفیف جدید'}</h2>
        <button type="button" className={a.iconBtn} aria-label="بستن" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </div>
      {used && (
        <p className={a.small}>این کد {faDigits(code!.usedCount)} بار استفاده شده؛ خود کد و مقدار تخفیف دیگه عوض نمی‌شن، ولی مهلت، سقف و فعال بودنش رو می‌تونی تغییر بدی.</p>
      )}
      <Field label="کد" required error={err.code || null}>
        {({ id, invalid }) => (
          <div className={styles.codeRow}>
            <Input
              id={id}
              ltr
              value={f.code}
              maxLength={40}
              readOnly={used}
              invalid={invalid}
              placeholder="YALDA1405"
              onChange={(e) => set('code', e.target.value.toUpperCase())}
            />
            {!used && (
              <Button variant="secondary" size="sm" onClick={() => set('code', randomCode())}>
                ساخت تصادفی
              </Button>
            )}
          </div>
        )}
      </Field>
      <FieldSet label="نوع تخفیف" required>
        <Choices
          name="kind"
          value={f.kind}
          onChange={(v) => !used && set('kind', v)}
          options={[
            { value: 'percent', label: 'درصدی' },
            { value: 'amount', label: 'مبلغ ثابت' },
          ]}
        />
      </FieldSet>
      <Field label={f.kind === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'} required hint={f.kind === 'percent' ? '۱ تا ۱۰۰' : undefined} error={err.value || null}>
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            ltr
            inputMode="numeric"
            value={f.value}
            maxLength={13}
            readOnly={used}
            aria-describedby={describedBy}
            invalid={invalid}
            onChange={(e) => set('value', e.target.value)}
          />
        )}
      </Field>
      <Field label="محدوده" required>
        {({ id }) => (
          <Select id={id} value={f.appliesTo} onChange={(e) => (set('appliesTo', e.target.value as Scope), set('target', ''))}>
            {(Object.keys(SCOPE_LABEL) as Scope[]).map((s) => (
              <option key={s} value={s}>
                {SCOPE_LABEL[s]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {(f.appliesTo === 'one_event' || f.appliesTo === 'one_course') && (
        <Field
          label={f.appliesTo === 'one_event' ? 'رویداد' : 'دوره'}
          required
          error={err.target || null}
          hint={f.appliesTo === 'one_event' ? 'رویدادهای پیش‌رو (منتشرشده یا پیش‌نویس)' : 'دوره‌های منتشرشده'}
        >
          {({ id, describedBy, invalid }) => (
            <Select id={id} value={f.target} invalid={invalid} aria-describedby={describedBy} onChange={(e) => set('target', e.target.value)}>
              <option value="">انتخاب کن…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.titleFa}
                  {'startsAt' in o ? ` — ${dateShort(o.startsAt as string)}` : ''}
                </option>
              ))}
              {code && f.target && !options.some((o) => o.id === f.target) && <option value={f.target}>{code.event?.titleFa ?? 'مورد قبلی (تمام‌شده)'}</option>}
            </Select>
          )}
        </Field>
      )}
      <div className={styles.grid3}>
        <Field label="سقف استفاده" hint="خالی = نامحدود" error={err.maxUses || null}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              inputMode="numeric"
              value={f.maxUses}
              maxLength={7}
              aria-describedby={describedBy}
              invalid={invalid}
              onChange={(e) => set('maxUses', e.target.value)}
            />
          )}
        </Field>
        <Field label="از تاریخ" error={err.from || null}>
          {({ id, invalid }) => <Input id={id} ltr placeholder="۱۴۰۵/۰۹/۲۵" value={f.from} maxLength={12} invalid={invalid} onChange={(e) => set('from', e.target.value)} />}
        </Field>
        <Field label="تا تاریخ" hint="تا آخر همین روز" error={err.until || null}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              placeholder="۱۴۰۵/۱۰/۰۱"
              value={f.until}
              maxLength={12}
              aria-describedby={describedBy}
              invalid={invalid}
              onChange={(e) => set('until', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Switch checked={f.membersOnly} onChange={(v) => set('membersOnly', v)}>
        فقط برای اعضای تأییدشده
      </Switch>
      <Switch checked={f.isActive} onChange={(v) => set('isActive', v)}>
        فعال
      </Switch>
      {preview && (
        <div className={styles.preview} aria-label="پیش‌نمایش برای خریدار">
          <span className={a.small}>پیش‌نمایش برای خریدار</span>
          <div>
            <span>{preview.name}</span>
            <span>{toman(preview.price)}</span>
          </div>
          <div className={styles.off}>
            <span>کد {f.code || '—'}</span>
            <span>−{toman(preview.off)}</span>
          </div>
          <div className={styles.total}>
            <strong>مبلغ نهایی</strong>
            <strong>{toman(preview.final)}</strong>
          </div>
        </div>
      )}
      {code && <p className={a.small}>ساخته‌شده {formatDateTime(code.createdAt)}</p>}
      <FormError>{formErr}</FormError>
      <div className={a.toolbar}>
        <Button onClick={() => void save()} loading={busy} className={a.grow}>
          <Icon name="check" size={16} />
          {code ? 'ذخیره' : 'ساخت کد'}
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          انصراف
        </Button>
      </div>
    </aside>
  );
}
