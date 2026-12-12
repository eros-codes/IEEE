'use client';

import { useState } from 'react';
import { type AdminEvent } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import type { SpeakerRole } from '@/lib/content-types';
import { ROLE_LABEL } from '@/lib/events';
import { faDigits, normalizeMobile } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { FormError, Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Loading } from '../../ui/Spinner';
import a from '../admin.module.css';
import styles from './Events.module.css';
import { useApi } from '@/lib/query';
import { useDebounced } from '@/lib/hooks';
import { key, ROLES, type SpeakerDraft, type SponsorDraft, type StaffDraft } from './editor-model';

export interface SpeakerHit {
  id: string;
  fullNameFa: string;
  headlineFa: string | null;
  photoUrl: string | null;
}
export function Speakers({ speakers, setSpeakers, sessions }: { speakers: SpeakerDraft[]; setSpeakers: (l: SpeakerDraft[]) => void; sessions: AdminEvent['eventSessions'] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  // search as you type (after a pause); the last results stay while the next ones load
  const dq = useDebounced(q.trim());
  const search = useApi<{ items: SpeakerHit[] }>(open ? `/admin/speakers?active=true&pageSize=12${dq ? `&q=${encodeURIComponent(dq)}` : ''}` : null, { keep: true });
  const hits = search.data?.items ?? null;
  const failed = search.failed;
  const update = (k: string, p: Partial<SpeakerDraft>) => setSpeakers(speakers.map((s) => (s.key === k ? { ...s, ...p } : s)));
  const dup = new Set(speakers.map((s) => `${s.speakerId}:${s.role}`));
  return (
    <section className={a.box} aria-labelledby="sp-t">
      <div className={a.boxHead}>
        <h2 id="sp-t">مدرس‌ها و سخنران‌ها</h2>
      </div>
      {speakers.length === 0 ? (
        <p className={a.small}>هنوز کسی اضافه نشده.</p>
      ) : (
        <ul className={styles.people}>
          {speakers.map((s) => (
            <li key={s.key}>
              <span className={styles.personName}>{s.name}</span>
              <Select aria-label={`نقش ${s.name}`} value={s.role} onChange={(e) => update(s.key, { role: e.target.value as SpeakerRole })}>
                {ROLES.map((r) => (
                  <option key={r} value={r} disabled={r !== s.role && dup.has(`${s.speakerId}:${r}`)}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </Select>
              {sessions.length > 1 && (
                <Select aria-label={`جلسهٔ ${s.name}`} value={s.sessionId ?? ''} onChange={(e) => update(s.key, { sessionId: e.target.value || null })}>
                  <option value="">کل رویداد</option>
                  {sessions.map((x, i) => (
                    <option key={x.id} value={x.id}>
                      جلسهٔ {faDigits(i + 1)}
                      {x.titleFa ? ` — ${x.titleFa}` : ''}
                    </option>
                  ))}
                </Select>
              )}
              <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`برداشتن ${s.name}`} onClick={() => setSpeakers(speakers.filter((x) => x.key !== s.key))}>
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <Icon name="plus" size={16} />
          افزودن
        </Button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="افزودن مدرس یا سخنران">
        <div className={a.search} style={{ maxWidth: 'none' }}>
          <Icon name="search" size={16} />
          <Input type="search" aria-label="جستجوی نام" placeholder="جستجوی نام" value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
        </div>
        {failed ? (
          <FormError>{failed}</FormError>
        ) : !hits ? (
          <Loading />
        ) : hits.length === 0 ? (
          <p className={a.small}>کسی پیدا نشد. پروفایل سخنران‌ها از بخش «تیم و سخنران‌ها» یا دعوت‌نامهٔ مدرس ساخته می‌شه.</p>
        ) : (
          <ul className={styles.hits}>
            {hits.map((h) => {
              const added = dup.has(`${h.id}:speaker`) && dup.has(`${h.id}:instructor`);
              return (
                <li key={h.id}>
                  <span>
                    <strong>{h.fullNameFa}</strong>
                    {h.headlineFa && <small>{h.headlineFa}</small>}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={added}
                    onClick={() => {
                      const role: SpeakerRole = dup.has(`${h.id}:speaker`) ? 'instructor' : 'speaker';
                      setSpeakers([...speakers, { key: key(), speakerId: h.id, name: h.fullNameFa, photoUrl: h.photoUrl, role, sessionId: null }]);
                      setOpen(false);
                      setQ('');
                    }}
                  >
                    انتخاب
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </section>
  );
}

export function Sponsors({ sponsors, setSponsors }: { sponsors: SponsorDraft[]; setSponsors: (l: SponsorDraft[]) => void }) {
  const allQ = useApi<{ id: string; nameFa: string; logoUrl: string | null }[]>('/sponsors');
  const all = allQ.failed ? [] : (allQ.data ?? null);
  const left = (all ?? []).filter((s) => !sponsors.some((x) => x.sponsorId === s.id));
  return (
    <section className={a.box} aria-labelledby="spn-t">
      <div className={a.boxHead}>
        <h2 id="spn-t">حامیان</h2>
      </div>
      {sponsors.length > 0 && (
        <ul className={styles.people}>
          {sponsors.map((s) => (
            <li key={s.sponsorId}>
              <span className={styles.personName}>{s.name}</span>
              <Input
                aria-label={`سطح حمایت ${s.name}`}
                placeholder="حامی اصلی"
                value={s.tier}
                maxLength={30}
                onChange={(e) => setSponsors(sponsors.map((x) => (x.sponsorId === s.sponsorId ? { ...x, tier: e.target.value } : x)))}
              />
              <button
                type="button"
                className={`${a.iconBtn} ${a.bad}`}
                aria-label={`برداشتن ${s.name}`}
                onClick={() => setSponsors(sponsors.filter((x) => x.sponsorId !== s.sponsorId))}
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {all === null ? null : left.length ? (
        <Select
          aria-label="افزودن حامی"
          value=""
          onChange={(e) => {
            const s = left.find((x) => x.id === e.target.value);
            if (s) setSponsors([...sponsors, { sponsorId: s.id, name: s.nameFa, logoUrl: s.logoUrl, tier: '' }]);
          }}
        >
          <option value="">+ افزودن حامی…</option>
          {left.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameFa}
            </option>
          ))}
        </Select>
      ) : (
        <p className={a.small}>{all.length ? 'همهٔ حامی‌های فعال اضافه شدن.' : 'هنوز حامی‌ای ثبت نشده.'}</p>
      )}
    </section>
  );
}

export function Staff({ eventId, staff, setStaff, me, canAll }: { eventId: string; staff: StaffDraft[]; setStaff: (l: StaffDraft[]) => void; me: string; canAll: boolean }) {
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const managers = staff.filter((s) => s.staffRole === 'manager').length;
  const find = async () => {
    const p = normalizeMobile(phone);
    if (!p) return setErr('شمارهٔ موبایل درست نیست.');
    if (staff.some((s) => s.phone === p)) return setErr('این نفر قبلاً اضافه شده.');
    setBusy(true);
    setErr(null);
    try {
      const u = await api<{ id: string; firstNameFa: string; lastNameFa: string; phone: string }>(`/admin/events/${eventId}/find-user?phone=${p}`);
      setStaff([...staff, { userId: u.id, name: `${u.firstNameFa} ${u.lastNameFa}`, phone: u.phone, staffRole: 'checkin' }]);
      setPhone('');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={a.box} aria-labelledby="st-t">
      <div className={a.boxHead}>
        <h2 id="st-t">نیروهای رویداد</h2>
      </div>
      <p className={a.small}>«مدیر» همهٔ این صفحه‌ها رو برای همین رویداد داره؛ «چک‌این» فقط بلیت‌ها رو اسکن می‌کنه.</p>
      {staff.length > 0 && (
        <ul className={styles.people}>
          {staff.map((s) => {
            // someone with only events.manage_own can't take away their own access to the event
            const locked = !canAll && s.userId === me && s.staffRole === 'manager' && managers === 1;
            return (
              <li key={s.userId}>
                <span className={styles.personName}>
                  {s.name}
                  <small className="ltr">{s.phone}</small>
                </span>
                <Select
                  aria-label={`نقش ${s.name}`}
                  value={s.staffRole}
                  disabled={locked}
                  onChange={(e) => setStaff(staff.map((x) => (x.userId === s.userId ? { ...x, staffRole: e.target.value as 'manager' | 'checkin' } : x)))}
                >
                  <option value="manager">مدیر</option>
                  <option value="checkin">چک‌این</option>
                </Select>
                <button
                  type="button"
                  className={`${a.iconBtn} ${a.bad}`}
                  aria-label={`برداشتن ${s.name}`}
                  disabled={locked}
                  title={locked ? 'نمی‌تونی دسترسی خودت رو برداری' : undefined}
                  onClick={() => setStaff(staff.filter((x) => x.userId !== s.userId))}
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.inline}>
        <Input
          aria-label="موبایل نیروی تازه"
          ltr
          inputMode="tel"
          placeholder="۰۹۱۲…"
          value={phone}
          maxLength={14}
          invalid={!!err}
          onChange={(e) => (setPhone(e.target.value), setErr(null))}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void find())}
        />
        <Button variant="secondary" size="sm" onClick={() => void find()} loading={busy}>
          افزودن
        </Button>
      </div>
      {err && (
        <p className={styles.rowErr} role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
