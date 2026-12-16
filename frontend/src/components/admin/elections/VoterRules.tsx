'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import type { AdminElection } from '@/lib/admin-content';
import { api, errorText } from '@/lib/api';
import { faDigits, toLatinDigits } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { REF, useList } from '@/lib/reference';
import type { Faculty, Major } from '@/lib/types';
import { Button } from '../../ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, Switch } from '../../ui/Form';
import a from '../admin.module.css';
import styles from './Elections.module.css';

/** The fields the main form sends back unchanged, so saving the rules doesn't touch anything else. */
const KEEP = [
  'slug',
  'titleFa',
  'titleEn',
  'descriptionFa',
  'descriptionEn',
  'termNumber',
  'seats',
  'maxChoices',
  'candidacyOpensAt',
  'candidacyClosesAt',
  'votingStartsAt',
  'votingEndsAt',
] as const;

const yearOf = (s: string) => {
  const t = toLatinDigits(s).trim();
  return t ? Number(t) : null;
};

/**
 * «چه کسانی رأی می‌دهند»: members only, and optionally only some faculties, majors and entry years. Faculty, major
 * and entry year are read from the education fixed when the membership was approved (a member can't change it
 * afterwards; an admin can correct it). Frozen once voting starts. Candidates are added by an admin.
 */
export function VoterRules({ e, onSaved }: { e: AdminElection; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const frozen = !['draft', 'upcoming', 'candidacy'].includes(e.phase);
  const faculties = useList<Faculty>(REF.faculties).items;
  const majors = useList<Major>(REF.majors).items;
  const [editing, setEditing] = useState(false);
  const [membersOnly, setMembersOnly] = useState(e.membersOnly);
  const [fac, setFac] = useState<string[]>(e.voterFacultyIds ?? []);
  const [maj, setMaj] = useState<string[]>(e.voterMajorIds ?? []);
  const [ymin, setYmin] = useState(e.voterEntryYearMin ? String(e.voterEntryYearMin) : '');
  const [ymax, setYmax] = useState(e.voterEntryYearMax ? String(e.voterEntryYearMax) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const name = (list: { id: string; nameFa: string }[], ids: string[]) => ids.map((i) => list.find((x) => x.id === i)?.nameFa ?? '…').join('، ');
  const education = (e.voterFacultyIds?.length ?? 0) + (e.voterMajorIds?.length ?? 0) > 0 || e.voterEntryYearMin || e.voterEntryYearMax;
  const toggle = (set: React.Dispatch<React.SetStateAction<string[]>>, id: string) => set((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  const save = async () => {
    const lo = yearOf(ymin);
    const hi = yearOf(ymax);
    if ((lo !== null && (!Number.isInteger(lo) || lo < 1360 || lo > 1500)) || (hi !== null && (!Number.isInteger(hi) || hi < 1360 || hi > 1500)))
      return setErr('سال ورود را چهاررقمی شمسی وارد کنید (مثلاً ۱۴۰۱)');
    if (lo !== null && hi !== null && lo > hi) return setErr('سال ورود «از» نباید بعد از «تا» باشد');
    setBusy(true);
    setErr(null);
    try {
      const body: Record<string, unknown> = Object.fromEntries(KEEP.map((k) => [k, e[k]]));
      await api(`/admin/elections/${e.id}`, {
        method: 'PUT',
        json: { ...body, membersOnly, voterFacultyIds: fac, voterMajorIds: maj, voterEntryYearMin: lo, voterEntryYearMax: hi },
      });
      toast.ok('شرایط رأی‌دهندگان ذخیره شد');
      setEditing(false);
      await onSaved();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={a.box} aria-labelledby="voters-t">
      <div className={a.boxHead}>
        <h2 id="voters-t">چه کسانی رأی می‌دهند</h2>
        {!editing && (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)} disabled={frozen}>
            ویرایش شرایط
          </Button>
        )}
      </div>
      {!editing ? (
        <>
          <dl className={a.dl}>
            <div>
              <dt>عضویت</dt>
              <dd>{e.membersOnly ? 'فقط اعضای تأییدشده' : 'همهٔ کاربران واردشده'}</dd>
            </div>
            <div>
              <dt>دانشکده</dt>
              <dd>{e.voterFacultyIds?.length ? name(faculties, e.voterFacultyIds) : 'همه'}</dd>
            </div>
            <div>
              <dt>رشته</dt>
              <dd>{e.voterMajorIds?.length ? name(majors, e.voterMajorIds) : 'همه'}</dd>
            </div>
            <div>
              <dt>سال ورود</dt>
              <dd>
                {e.voterEntryYearMin || e.voterEntryYearMax
                  ? `${e.voterEntryYearMin ? `از ${faDigits(e.voterEntryYearMin)}` : ''} ${e.voterEntryYearMax ? `تا ${faDigits(e.voterEntryYearMax)}` : ''}`.trim()
                  : 'همه'}
              </dd>
            </div>
          </dl>
          {e.eligible !== null && e.eligible !== undefined && <p className={a.small}>با این شرایط {faDigits(e.eligible)} نفر حق رأی دارند.</p>}
          {education ? (
            <p className={a.small}>دانشکده، رشته و سال ورود از اطلاعات تحصیلی‌ای خوانده می‌شود که موقع تأیید عضویت ثبت شده؛ دانشجوی دانشگاه‌های دیگر حق رأی ندارد.</p>
          ) : null}
          {frozen && <p className={a.small}>رأی‌گیری شروع شده و شرایط دیگر عوض نمی‌شود.</p>}
        </>
      ) : (
        <div className={styles.rules}>
          <Switch checked={membersOnly} onChange={setMembersOnly} hint="نامزدها را ادمین اضافه می‌کند؛ این شرط برای رأی دادن (و ثبت‌نام نامزدی، اگر باز باشد) است">
            فقط اعضای تأییدشده
          </Switch>
          <FieldSet label="فقط این دانشکده‌ها" hint="هیچ‌کدام = همهٔ دانشکده‌ها">
            <div className={styles.picks}>
              {faculties.map((f) => (
                <Checkbox key={f.id} checked={fac.includes(f.id)} onChange={() => toggle(setFac, f.id)}>
                  {f.nameFa}
                </Checkbox>
              ))}
            </div>
          </FieldSet>
          <FieldSet label="فقط این رشته‌ها" hint="هیچ‌کدام = همهٔ رشته‌ها">
            <div className={styles.picks}>
              {majors.map((m) => (
                <Checkbox key={m.id} checked={maj.includes(m.id)} onChange={() => toggle(setMaj, m.id)}>
                  {m.nameFa}
                </Checkbox>
              ))}
            </div>
          </FieldSet>
          <div className={a.toolbar}>
            <Field label="سال ورود از" hint="خالی = بدون محدودیت">
              {({ id, describedBy }) => (
                <Input id={id} ltr inputMode="numeric" maxLength={4} aria-describedby={describedBy} placeholder="۱۴۰۰" value={ymin} onChange={(x) => setYmin(x.target.value)} />
              )}
            </Field>
            <Field label="سال ورود تا">
              {({ id }) => <Input id={id} ltr inputMode="numeric" maxLength={4} placeholder="۱۴۰۳" value={ymax} onChange={(x) => setYmax(x.target.value)} />}
            </Field>
          </div>
          <FormError>{err}</FormError>
          <div className={a.toolbar}>
            <Button loading={busy} onClick={() => void save()}>
              ذخیرهٔ شرایط
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setEditing(false)}>
              انصراف
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** «نمایش انتخابات در سایت»: off = no trace of elections anywhere on the public site (the panel keeps working). */
export function ElectionsSiteSwitch() {
  const toast = useToast();
  const { data, reload } = useApi<{ enabled: boolean }>('/admin/elections/site');
  const [busy, setBusy] = useState(false);
  // moves at once; goes back if saving fails
  const [want, setWant] = useState<boolean | null>(null);
  const on = want ?? data?.enabled ?? null;
  const change = async (v: boolean) => {
    setBusy(true);
    setWant(v);
    try {
      await api('/admin/elections/site', { method: 'PUT', json: { enabled: v } });
      await reload();
      toast.ok(v ? 'انتخابات روی سایت نمایش داده می‌شود' : 'انتخابات از سایت پنهان شد');
    } catch (x) {
      toast.error(errorText(x));
    } finally {
      setWant(null);
      setBusy(false);
    }
  };
  if (on === null) return null;
  return (
    <section className={a.box}>
      <Switch
        checked={on}
        disabled={busy}
        onChange={(v) => void change(v)}
        hint={
          on
            ? 'صفحهٔ انتخابات، منو، بخش صفحهٔ اصلی و حق رأی در مزایای عضویت روی سایت دیده می‌شوند.'
            : 'هیچ اثری از انتخابات روی سایت نیست؛ این پنل همچنان کار می‌کند تا انتخابات بعدی را آماده کنی.'
        }
      >
        نمایش انتخابات در سایت
      </Switch>
    </section>
  );
}
