'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { EVENT_STATUS_LABEL, FIELD_LABEL, eventPill, taken, type AdminEvent, type FieldType, type Level } from '@/lib/admin-events';
import { ApiError, api, errorText, upload } from '@/lib/api';
import type { EventType, SessionType, SpeakerRole } from '@/lib/content-types';
import { LEVEL_LABEL, ROLE_LABEL, SESSION_LABEL, TYPE_LABEL, eventHref } from '@/lib/events';
import { faDigits, formatDateTime, jalaliText, normalizeMobile, parseJalali, tehranParts, tehranToIso, toLatinDigits, toman } from '@/lib/fa';
import { Button, ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Field, FieldSet, FormError, Input, Select, Switch, Textarea } from '../../ui/Form';
import { Icon, type IconName } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { RichEditor } from '../../ui/RichEditor';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { DateTimeField } from '../fields';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { EventTabs } from './EventFrame';
import styles from './Events.module.css';

let seq = 0;
const key = () => `k${++seq}`;
const TYPES = Object.keys(TYPE_LABEL) as EventType[];
const SESSION_TYPES = Object.keys(SESSION_LABEL) as SessionType[];
const ROLES = Object.keys(ROLE_LABEL) as SpeakerRole[];
const FIELD_TYPES: { type: FieldType; icon: IconName }[] = [
  { type: 'text', icon: 'edit' },
  { type: 'textarea', icon: 'newspaper' },
  { type: 'select', icon: 'chevronDown' },
  { type: 'multiselect', icon: 'check' },
  { type: 'checkbox', icon: 'check' },
  { type: 'number', icon: 'layers' },
  { type: 'file', icon: 'upload' },
];

interface SessionDraft {
  key: string;
  id?: string;
  titleFa: string;
  titleEn: string | null;
  sessionType: SessionType;
  date: string;
  start: string;
  end: string;
  venueFa: string;
  venueEn: string | null;
  onlineLink: string;
  attended: number;
  more: boolean;
}
interface FieldDraft {
  key: string;
  id?: string;
  labelFa: string;
  labelEn: string | null;
  fieldType: FieldType;
  options: string;
  isRequired: boolean;
  answers: number;
}
interface SpeakerDraft {
  key: string;
  speakerId: string;
  name: string;
  photoUrl: string | null;
  role: SpeakerRole;
  sessionId: string | null;
}
interface SponsorDraft {
  sponsorId: string;
  name: string;
  logoUrl: string | null;
  tier: string;
}
interface StaffDraft {
  userId: string;
  name: string;
  phone: string;
  staffRole: 'manager' | 'checkin';
}
interface DateTime {
  date: string;
  time: string;
}

const dt = (iso: string | null | undefined): DateTime => {
  const p = tehranParts(iso);
  return p ? { date: jalaliText(p.date), time: faDigits(p.time) } : { date: '', time: '' };
};
const tomanText = (rials: string | null | undefined) => (rials === null || rials === undefined ? '' : (BigInt(rials) / 10n).toString());

function fromEvent(e: AdminEvent | null) {
  return {
    eventType: (e?.eventType ?? 'workshop') as EventType,
    titleFa: e?.titleFa ?? '',
    slug: e?.slug ?? '',
    summaryFa: e?.summaryFa ?? '',
    outcomesFa: e?.outcomesFa ?? '',
    descriptionFa: e?.descriptionFa ?? '',
    titleEn: e?.titleEn ?? '',
    summaryEn: e?.summaryEn ?? '',
    outcomesEn: e?.outcomesEn ?? '',
    descriptionEn: e?.descriptionEn ?? '',
    venueEn: e?.venueEn ?? '',
    level: (e?.level ?? '') as Level | '',
    coverUrl: e?.coverUrl ?? null,
    venueFa: e?.venueFa ?? '',
    isOnline: e?.isOnline ?? false,
    onlineLink: e?.onlineLink ?? '',
    capacity: e?.capacity ? String(e.capacity) : '',
    hasWaitlist: e?.hasWaitlist ?? false,
    price: e ? tomanText(e.price) : '0',
    memberPrice: tomanText(e?.memberPrice),
    regOpens: dt(e?.registrationOpensAt),
    regCloses: dt(e?.registrationClosesAt),
    hasCall: !!e?.submissionsCloseAt,
    callCloses: dt(e?.submissionsCloseAt),
    isTeamBased: e?.isTeamBased ?? false,
    minTeam: e?.minTeamSize ? String(e.minTeamSize) : '2',
    maxTeam: e?.maxTeamSize ? String(e.maxTeamSize) : '4',
    hasCertificate: e?.hasCertificate ?? false,
    minAttendance: e?.certificateMinAttendance !== null && e?.certificateMinAttendance !== undefined ? String(e.certificateMinAttendance) : '',
    isFeatured: e?.isFeatured ?? false,
  };
}
type Draft = ReturnType<typeof fromEvent>;

const sessionsOf = (e: AdminEvent | null): SessionDraft[] =>
  e
    ? e.eventSessions.map((s) => {
        const st = tehranParts(s.startsAt);
        return {
          key: `s${s.id}`,
          id: s.id,
          titleFa: s.titleFa ?? '',
          titleEn: s.titleEn,
          sessionType: s.sessionType,
          date: st ? jalaliText(st.date) : '',
          start: st ? faDigits(st.time) : '',
          end: faDigits(tehranParts(s.endsAt)?.time ?? ''),
          venueFa: s.venueFa ?? '',
          venueEn: s.venueEn,
          onlineLink: s.onlineLink ?? '',
          attended: s._count.sessionAttendances,
          more: false,
        };
      })
    : [{ key: key(), titleFa: '', titleEn: null, sessionType: 'session', date: '', start: '', end: '', venueFa: '', venueEn: null, onlineLink: '', attended: 0, more: false }];
const fieldsOf = (e: AdminEvent | null): FieldDraft[] =>
  (e?.eventFormFields ?? []).map((f) => ({ key: `f${f.id}`, id: f.id, labelFa: f.labelFa, labelEn: f.labelEn, fieldType: f.fieldType, options: (f.options ?? []).join('\n'), isRequired: f.isRequired, answers: f._count.registrationAnswers }));
const speakersOf = (e: AdminEvent | null): SpeakerDraft[] => (e?.eventSpeakers ?? []).map((s) => ({ key: `p${s.id}`, speakerId: s.speakerId, name: s.speaker.fullNameFa, photoUrl: s.speaker.photoUrl, role: s.role, sessionId: s.sessionId }));
const sponsorsOf = (e: AdminEvent | null): SponsorDraft[] => (e?.eventSponsors ?? []).map((s) => ({ sponsorId: s.sponsorId, name: s.sponsor.nameFa, logoUrl: s.sponsor.logoUrl, tier: s.tier ?? '' }));
const staffOf = (e: AdminEvent | null): StaffDraft[] => (e?.eventStaffs ?? []).map((s) => ({ userId: s.userId, name: `${s.user.firstNameFa} ${s.user.lastNameFa}`, phone: s.user.phone, staffRole: s.staffRole }));

const digits = (s: string) => toLatinDigits(s).replace(/[,\s٬]/g, '');
const whenIso = (v: DateTime) => {
  const j = parseJalali(v.date);
  return j ? tehranToIso(j, v.time || '00:00') : null;
};

/** The editor's route: a new event, or one that exists (loaded first). */
export function EventEditor({ id }: { id?: string }) {
  const [event, setEvent] = useState<AdminEvent | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!id) return;
    try {
      setEvent(await api<AdminEvent>(`/admin/events/${id}`));
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof ApiError && e.status === 404 ? 'این رویداد پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این رویداد دسترسی نداری.' : errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  if (failed)
    return (
      <>
        <AdminHead title="ویرایش رویداد" crumbs={[{ href: '/admin/events', label: 'رویدادها' }]} />
        <div className={a.page}>
          <Failed text={failed} retry={load} />
        </div>
      </>
    );
  if (id && !event) return <Loading />;
  return <Editor key={event?.id ?? 'new'} initial={event} />;
}

/**
 * Everything about one event on one page: its text (Persian and English), sessions, price and capacity, the
 * registration window, the questions of its sign-up form, speakers, sponsors and staff, and its status.
 * "ذخیره" sends the event and then whichever of the lists changed.
 */
function Editor({ initial }: { initial: AdminEvent | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const [event, setEvent] = useState(initial);
  const [f, setF] = useState<Draft>(() => fromEvent(initial));
  const [sessions, setSessions] = useState(() => sessionsOf(initial));
  const [fields, setFields] = useState(() => fieldsOf(initial));
  const [speakers, setSpeakers] = useState(() => speakersOf(initial));
  const [sponsors, setSponsors] = useState(() => sponsorsOf(initial));
  const [staff, setStaff] = useState(() => staffOf(initial));
  const [dirty, setDirty] = useState({ main: false, fields: false, speakers: false, sponsors: false, staff: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const cover = useRef<HTMLInputElement>(null);
  const isDirty = Object.values(dirty).some(Boolean);
  const cancelled = event?.status === 'cancelled';
  const anyRegs = !!event && Object.values(event.registrations).some((n) => (n ?? 0) > 0);
  const hasRegs = !!event && taken(event.registrations) + (event.registrations.waitlisted ?? 0) > 0;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const touch = (part: keyof typeof dirty, ...keys: string[]) => {
    setDirty((d) => ({ ...d, [part]: true }));
    if (keys.length) setErrors((er) => Object.fromEntries(Object.entries(er).filter(([k]) => !keys.some((x) => k === x || k.startsWith(`${x}.`)))));
    setFormErr(null);
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    touch('main', k);
  };
  const setSession = (k: string, patch: Partial<SessionDraft>) => {
    setSessions((list) => list.map((s) => (s.key === k ? { ...s, ...patch } : s)));
    touch('main', `s.${k}`, 'sessions');
  };

  const reset = (e: AdminEvent) => {
    setEvent(e);
    setF(fromEvent(e));
    setSessions(sessionsOf(e));
    setFields(fieldsOf(e));
    setSpeakers(speakersOf(e));
    setSponsors(sponsorsOf(e));
    setStaff(staffOf(e));
    setDirty({ main: false, fields: false, speakers: false, sponsors: false, staff: false });
    setErrors({});
  };

  const sendCover = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('کاور فقط JPG، PNG یا WebP');
    if (file.size > 10 * 1024 * 1024) return toast.error('حجم کاور حداکثر ۱۰ مگابایت');
    setCoverBusy(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/image', file);
      set('coverUrl', up.url);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setCoverBusy(false);
      if (cover.current) cover.current.value = '';
    }
  };

  /** The request body, or the problems that stop it (field key → message). */
  const build = (): { body?: Record<string, unknown>; errors: Record<string, string> } => {
    const er: Record<string, string> = {};
    if (f.titleFa.trim().length < 3) er.titleFa = 'عنوان حداقل ۳ حرف باشه.';
    const slug = f.slug.trim().toLowerCase();
    if (slug && !/^[a-z0-9؀-ۿ]+(?:-[a-z0-9؀-ۿ]+)*$/.test(slug)) er.slug = 'فقط حروف، عدد و خط تیره؛ بدون فاصله.';
    const out = sessions.map((s) => {
      const j = parseJalali(s.date);
      const starts = j && tehranToIso(j, s.start);
      const ends = j && tehranToIso(j, s.end);
      if (!j) er[`s.${s.key}.date`] = 'تاریخ مثل ۱۴۰۵/۰۹/۱۴';
      if (j && !starts) er[`s.${s.key}.start`] = 'ساعت مثل ۱۶:۰۰';
      if (j && !ends) er[`s.${s.key}.end`] = 'ساعت مثل ۱۸:۰۰';
      if (starts && ends && ends <= starts) er[`s.${s.key}.end`] = 'پایان باید بعد از شروع باشه';
      if (s.onlineLink.trim() && !/^https?:\/\/\S+$/i.test(s.onlineLink.trim())) er[`s.${s.key}.link`] = 'نشانی با http یا https';
      return { id: s.id, titleFa: s.titleFa.trim() || null, titleEn: s.titleEn?.trim() || null, sessionType: s.sessionType, startsAt: starts, endsAt: ends, venueFa: s.venueFa.trim() || null, venueEn: s.venueEn?.trim() || null, onlineLink: s.onlineLink.trim() || null };
    });
    if (!sessions.length) er.sessions = 'حداقل یک جلسه لازمه.';
    const price = digits(f.price || '0');
    const member = digits(f.memberPrice);
    if (!/^\d{1,13}$/.test(price)) er.price = 'قیمت رو به عدد (تومان) بنویس؛ ۰ یعنی رایگان.';
    if (member && !/^\d{1,13}$/.test(member)) er.memberPrice = 'به عدد (تومان)';
    else if (member && /^\d+$/.test(price) && BigInt(member) > BigInt(price)) er.memberPrice = 'قیمت اعضا از قیمت عادی بیشتره.';
    const cap = digits(f.capacity);
    if (cap && (!/^\d+$/.test(cap) || Number(cap) < 1 || Number(cap) > 100000)) er.capacity = 'یه عدد بین ۱ تا ۱۰۰٬۰۰۰؛ خالی یعنی نامحدود.';
    if (f.onlineLink.trim() && !/^https?:\/\/\S+$/i.test(f.onlineLink.trim())) er.onlineLink = 'نشانی باید با http یا https شروع بشه.';
    if (f.isOnline && !f.onlineLink.trim() && !sessions.some((s) => s.onlineLink.trim())) er.onlineLink = 'برای رویداد آنلاین لینک جلسه لازمه.';
    const opens = f.regOpens.date ? whenIso(f.regOpens) : null;
    const closes = f.regCloses.date ? whenIso(f.regCloses) : null;
    if (f.regOpens.date && !opens) er.regOpens = 'تاریخ مثل ۱۴۰۵/۰۸/۲۰ و ساعت مثل ۱۰:۰۰';
    if (f.regCloses.date && !closes) er.regCloses = 'تاریخ مثل ۱۴۰۵/۰۹/۱۳ و ساعت مثل ۲۳:۵۹';
    if (opens && closes && closes <= opens) er.regCloses = 'پایان ثبت‌نام باید بعد از شروعش باشه.';
    const call = f.hasCall ? whenIso(f.callCloses) : null;
    if (f.hasCall && !call) er.callCloses = 'مهلت ارسال رو کامل بنویس.';
    const minT = Number(digits(f.minTeam));
    const maxT = Number(digits(f.maxTeam));
    if (f.isTeamBased && (!minT || !maxT || minT < 1 || maxT > 50 || maxT < minT)) er.team = 'حداقل و حداکثر اعضای تیم (۱ تا ۵۰؛ حداکثر ≥ حداقل).';
    const minAtt = digits(f.minAttendance);
    if (f.hasCertificate && minAtt && (!/^\d+$/.test(minAtt) || Number(minAtt) > 100)) er.minAttendance = 'درصد بین ۰ تا ۱۰۰؛ خالی یعنی حضور در دست‌کم یک جلسه.';
    fields.forEach((x) => {
      if (!x.labelFa.trim()) er[`f.${x.key}`] = 'متن سؤال رو بنویس.';
      else if ((x.fieldType === 'select' || x.fieldType === 'multiselect') && !x.options.split('\n').some((o) => o.trim())) er[`f.${x.key}`] = 'گزینه‌ها رو بنویس (هر کدوم یه خط).';
    });
    if (Object.keys(er).length) return { errors: er };
    const body: Record<string, unknown> = {
      eventType: f.eventType,
      titleFa: f.titleFa.trim(),
      titleEn: f.titleEn.trim() || null,
      summaryFa: f.summaryFa.trim() || null,
      summaryEn: f.summaryEn.trim() || null,
      outcomesFa: f.outcomesFa.trim() || null,
      outcomesEn: f.outcomesEn.trim() || null,
      descriptionFa: f.descriptionFa.replace(/<p><br><\/p>/g, '').trim() || null,
      descriptionEn: f.descriptionEn.replace(/<p><br><\/p>/g, '').trim() || null,
      level: f.level || null,
      coverUrl: f.coverUrl,
      venueFa: f.venueFa.trim() || null,
      venueEn: f.venueEn.trim() || null,
      isOnline: f.isOnline,
      onlineLink: f.onlineLink.trim() || null,
      sessions: [...out].sort((x, y) => x.startsAt!.localeCompare(y.startsAt!)),
      registrationOpensAt: opens,
      registrationClosesAt: closes,
      submissionsCloseAt: call,
      capacity: cap ? Number(cap) : null,
      hasWaitlist: f.hasWaitlist,
      price: (BigInt(price) * 10n).toString(),
      memberPrice: member ? (BigInt(member) * 10n).toString() : null,
      isTeamBased: f.isTeamBased,
      minTeamSize: f.isTeamBased ? minT : null,
      maxTeamSize: f.isTeamBased ? maxT : null,
      hasCertificate: f.hasCertificate,
      certificateMinAttendance: f.hasCertificate && minAtt ? Number(minAtt) : null,
      isFeatured: f.isFeatured,
    };
    if (slug) body.slug = slug;
    return { body, errors: er };
  };

  /** Saves what changed; returns the event as the server now has it (null when something failed). */
  const save = async (): Promise<AdminEvent | null> => {
    const { body, errors: er } = build();
    if (!body) {
      setErrors(er);
      setFormErr('چند مورد رو باید درست کنی؛ با رنگ قرمز مشخص شدن.');
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return null;
    }
    setBusy(true);
    setFormErr(null);
    let saved = event;
    try {
      if (!saved || dirty.main) {
        saved = await api<AdminEvent>(saved ? `/admin/events/${saved.id}` : '/admin/events', { method: saved ? 'PUT' : 'POST', json: body });
        if (!event) window.history.replaceState(null, '', `/admin/events/${saved.id}`);
        setEvent(saved);
        setDirty((d) => ({ ...d, main: false }));
      }
      const id = saved.id;
      const sessionIds = new Set(saved.eventSessions.map((s) => s.id));
      if (dirty.fields)
        await api(`/admin/events/${id}/form-fields`, {
          method: 'PUT',
          json: { items: fields.map((x) => ({ id: x.id, labelFa: x.labelFa.trim(), labelEn: x.labelEn?.trim() || null, fieldType: x.fieldType, isRequired: x.isRequired, options: x.fieldType === 'select' || x.fieldType === 'multiselect' ? x.options.split('\n').map((o) => o.trim()).filter(Boolean) : null })) },
        });
      if (dirty.speakers) await api(`/admin/events/${id}/speakers`, { method: 'PUT', json: { items: speakers.map((s) => ({ speakerId: s.speakerId, role: s.role, sessionId: s.sessionId && sessionIds.has(s.sessionId) ? s.sessionId : null })) } });
      if (dirty.sponsors) await api(`/admin/events/${id}/sponsors`, { method: 'PUT', json: { items: sponsors.map((s) => ({ sponsorId: s.sponsorId, tier: s.tier.trim() || null })) } });
      if (dirty.staff) await api(`/admin/events/${id}/staff`, { method: 'PUT', json: { items: staff.map((s) => ({ userId: s.userId, staffRole: s.staffRole })) } });
      const fresh = await api<AdminEvent>(`/admin/events/${id}`);
      reset(fresh);
      toast.ok(event ? 'تغییرات ذخیره شد' : 'رویداد ساخته شد (پیش‌نویس)');
      return fresh;
    } catch (e) {
      setFormErr(saved && saved !== event ? `رویداد ذخیره شد ولی بقیه نه: ${errorText(e)}` : errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const title = event ? 'ویرایش رویداد' : 'رویداد جدید';
  const err = (k: string) => errors[k] ?? null;
  const counted = sessions.filter((s) => s.sessionType !== 'break' && s.sessionType !== 'ceremony').length;
  return (
    <>
      <AdminHead title={title} crumbs={[{ href: '/admin/events', label: 'رویدادها' }, { label: event?.titleFa ?? 'رویداد جدید' }]}>
        {event && event.status !== 'draft' && (
          <ButtonLink href={eventHref(event.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ عمومی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        {event && (
          <div className={a.toolbar}>
            <EventTabs event={event} tab="edit" />
          </div>
        )}
        {cancelled && (
          <div className={a.note} role="status">
            <Icon name="info" size={18} />
            <span>این رویداد لغو شده. اطلاعاتش رو هنوز می‌تونی اصلاح کنی، ولی دوباره فعال نمی‌شه؛ برای برگزاری دوباره، رویداد جدید بساز.</span>
          </div>
        )}
        <div className={styles.editor}>
          <div className={styles.mainCol}>
            <section className={a.box} aria-labelledby="info-t">
              <div className={a.boxHead}>
                <h2 id="info-t">معرفی رویداد</h2>
                <div className={a.tabs} role="group" aria-label="زبان محتوا">
                  <button type="button" aria-pressed={lang === 'fa'} onClick={() => setLang('fa')}>
                    فارسی
                  </button>
                  <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
                    English
                  </button>
                </div>
              </div>
              {lang === 'fa' ? (
                <>
                  <Field label="عنوان" required error={err('titleFa')}>
                    {({ id, invalid }) => <Input id={id} value={f.titleFa} maxLength={300} invalid={invalid} onChange={(e) => set('titleFa', e.target.value)} />}
                  </Field>
                  <Field label="نامک (slug)" hint={event ? 'نشانی صفحه؛ اگه عوضش کنی لینک‌های قبلی کار نمی‌کنن' : 'خالی بذاری از عنوان ساخته می‌شه'} error={err('slug')}>
                    {({ id, describedBy, invalid }) => <Input id={id} ltr value={f.slug} maxLength={120} placeholder="kicad-pcb-workshop" aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('slug', e.target.value)} />}
                  </Field>
                  <Field label="خلاصه" hint="یه جمله برای کارت رویداد؛ حداکثر ۵۰۰ حرف">
                    {({ id, describedBy }) => <Textarea id={id} rows={2} maxLength={500} aria-describedby={describedBy} value={f.summaryFa} onChange={(e) => set('summaryFa', e.target.value)} />}
                  </Field>
                  <Field label="توی این رویداد یاد می‌گیری" hint="هر مورد یه خط؛ روی صفحه به‌شکل فهرست تیک‌دار">
                    {({ id, describedBy }) => <Textarea id={id} rows={4} maxLength={5000} aria-describedby={describedBy} value={f.outcomesFa} onChange={(e) => set('outcomesFa', e.target.value)} />}
                  </Field>
                  <div className={styles.fieldBlock}>
                    <span className={styles.label} id="desc-fa">
                      توضیحات کامل
                    </span>
                    <RichEditor labelledBy="desc-fa" value={f.descriptionFa} onChange={(v) => set('descriptionFa', v)} placeholder="برای چه کسانیه، چه چیزی لازم دارن، برنامه چیه…" />
                  </div>
                </>
              ) : (
                <>
                  <p className={a.small}>اختیاری؛ برای نسخهٔ انگلیسی سایت (/en). اگه خالی بمونه، رویداد اونجا نشون داده نمی‌شه.</p>
                  <Field label="Title">
                    {({ id }) => <Input id={id} dir="ltr" value={f.titleEn} maxLength={300} onChange={(e) => set('titleEn', e.target.value)} />}
                  </Field>
                  <Field label="Summary">
                    {({ id }) => <Textarea id={id} dir="ltr" rows={2} maxLength={500} value={f.summaryEn} onChange={(e) => set('summaryEn', e.target.value)} />}
                  </Field>
                  <Field label="What you will learn" hint="one item per line">
                    {({ id, describedBy }) => <Textarea id={id} dir="ltr" rows={4} maxLength={5000} aria-describedby={describedBy} value={f.outcomesEn} onChange={(e) => set('outcomesEn', e.target.value)} />}
                  </Field>
                  <Field label="Venue">
                    {({ id }) => <Input id={id} dir="ltr" value={f.venueEn} maxLength={300} onChange={(e) => set('venueEn', e.target.value)} />}
                  </Field>
                  <div className={styles.fieldBlock}>
                    <span className={styles.label} id="desc-en">
                      Description
                    </span>
                    <RichEditor labelledBy="desc-en" dir="ltr" value={f.descriptionEn} onChange={(v) => set('descriptionEn', v)} />
                  </div>
                </>
              )}
            </section>

            <section className={a.box} aria-labelledby="basics-t">
              <div className={a.boxHead}>
                <h2 id="basics-t">نوع، قیمت و ثبت‌نام</h2>
              </div>
              <div className={styles.grid3}>
                <Field label="نوع رویداد" required>
                  {({ id }) => (
                    <Select id={id} value={f.eventType} onChange={(e) => set('eventType', e.target.value as EventType)}>
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t === 'class' ? 'کلاس چندجلسه‌ای' : TYPE_LABEL[t]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="سطح">
                  {({ id }) => (
                    <Select id={id} value={f.level} onChange={(e) => set('level', e.target.value as Level | '')}>
                      <option value="">نمایش داده نشه</option>
                      {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
                        <option key={l} value={l}>
                          {LEVEL_LABEL[l]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="ظرفیت" hint="خالی = نامحدود" error={err('capacity')}>
                  {({ id, describedBy, invalid }) => <Input id={id} ltr inputMode="numeric" value={f.capacity} maxLength={6} aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('capacity', e.target.value)} />}
                </Field>
                <Field label="قیمت (تومان)" required hint={digits(f.price) && /^\d+$/.test(digits(f.price)) ? (BigInt(digits(f.price)) === 0n ? 'رایگان' : toman(BigInt(digits(f.price)) * 10n)) : '۰ = رایگان'} error={err('price')}>
                  {({ id, describedBy, invalid }) => <Input id={id} ltr inputMode="numeric" value={f.price} maxLength={16} aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('price', e.target.value)} />}
                </Field>
                <Field label="قیمت اعضا (تومان)" hint="برای اعضای تأییدشده؛ خالی = همون قیمت" error={err('memberPrice')}>
                  {({ id, describedBy, invalid }) => <Input id={id} ltr inputMode="numeric" value={f.memberPrice} maxLength={16} aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('memberPrice', e.target.value)} />}
                </Field>
                <div className={styles.switchCell}>
                  <Switch checked={f.hasWaitlist} onChange={(v) => set('hasWaitlist', v)} hint="وقتی ظرفیت پر شد، بقیه توی صف می‌رن">
                    لیست انتظار
                  </Switch>
                </div>
              </div>
              <div className={styles.grid2}>
                <DateTimeField label="شروع ثبت‌نام" hint="خالی = از همین حالا" value={f.regOpens} error={err('regOpens')} onChange={(v) => set('regOpens', v)} />
                <DateTimeField label="پایان ثبت‌نام" hint="خالی = تا شروع رویداد" value={f.regCloses} error={err('regCloses')} onChange={(v) => set('regCloses', v)} />
              </div>
              <div className={styles.grid2}>
                <Field label="محل برگزاری" hint="برای جلسه‌هایی که محل جدا ندارن">
                  {({ id, describedBy }) => <Input id={id} value={f.venueFa} maxLength={300} aria-describedby={describedBy} placeholder="کلاس ۲۰۳ دانشکدهٔ برق و کامپیوتر" onChange={(e) => set('venueFa', e.target.value)} />}
                </Field>
                <Field label="لینک جلسهٔ آنلاین" hint="فقط به ثبت‌نام‌های قطعی نشون داده می‌شه" error={err('onlineLink')}>
                  {({ id, describedBy, invalid }) => <Input id={id} ltr type="url" value={f.onlineLink} maxLength={500} placeholder="https://" aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('onlineLink', e.target.value)} />}
                </Field>
              </div>
              <Switch checked={f.isOnline} onChange={(v) => set('isOnline', v)}>
                رویداد آنلاینه
              </Switch>
              <div className={styles.callRow}>
                <Switch checked={f.hasCall} onChange={(v) => set('hasCall', v)} hint="فرم ارسال خلاصه یا پوستر روی صفحهٔ رویداد باز می‌شه">
                  فراخوان پوستر یا خلاصه
                </Switch>
                {f.hasCall && <DateTimeField label="مهلت ارسال" value={f.callCloses} error={err('callCloses')} onChange={(v) => set('callCloses', v)} />}
              </div>
            </section>

            <Sessions sessions={sessions} setSessions={setSessions} setSession={setSession} touch={() => touch('main', 'sessions')} err={err} />

            <FormFields fields={fields} setFields={(list) => (setFields(list), touch('fields', 'f'))} err={err} hasRegs={hasRegs} />

            <section className={a.box} aria-labelledby="extra-t">
              <div className={a.boxHead}>
                <h2 id="extra-t">تیم و گواهی</h2>
              </div>
              <Switch checked={f.isTeamBased} onChange={(v) => set('isTeamBased', v)} disabled={anyRegs} hint={anyRegs ? 'بعد از اولین ثبت‌نام عوض نمی‌شه' : 'با فعال‌کردن، شرکت‌کننده‌ها تیم می‌سازن یا با کد دعوت به تیم می‌پیوندن'}>
                رویداد تیمیه
              </Switch>
              {f.isTeamBased && (
                <FieldSet label="تعداد اعضای تیم" error={err('team')}>
                  <div className={styles.inline}>
                    <Input aria-label="حداقل اعضا" ltr inputMode="numeric" value={f.minTeam} maxLength={2} invalid={!!err('team')} onChange={(e) => set('minTeam', e.target.value)} />
                    <span>تا</span>
                    <Input aria-label="حداکثر اعضا" ltr inputMode="numeric" value={f.maxTeam} maxLength={2} invalid={!!err('team')} onChange={(e) => set('maxTeam', e.target.value)} />
                    <span>نفر</span>
                  </div>
                </FieldSet>
              )}
              <Switch checked={f.hasCertificate} onChange={(v) => set('hasCertificate', v)}>
                این رویداد گواهی داره
              </Switch>
              {f.hasCertificate && (
                <>
                  <Field
                    label="حداقل درصد حضور"
                    error={err('minAttendance')}
                    hint={
                      digits(f.minAttendance) && /^\d+$/.test(digits(f.minAttendance)) && counted
                        ? `یعنی ${faDigits(Math.ceil((Number(digits(f.minAttendance)) * counted) / 100))} از ${faDigits(counted)} جلسه`
                        : 'خالی = حضور در دست‌کم یک جلسه'
                    }
                  >
                    {({ id, describedBy, invalid }) => <Input id={id} ltr inputMode="numeric" value={f.minAttendance} maxLength={3} aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('minAttendance', e.target.value)} className={styles.short} />}
                  </Field>
                  <div className={a.note}>
                    <Icon name="award" size={18} />
                    <span>بعد از آخرین جلسه، از صفحهٔ «حضور و غیاب» برای همهٔ کسانی که شرط حضور رو دارن گواهی با کد استعلام صادر می‌شه.</span>
                  </div>
                </>
              )}
            </section>
          </div>

          <aside className={styles.sideCol}>
            <section className={a.box} aria-labelledby="pub-t">
              <div className={a.boxHead}>
                <h2 id="pub-t">انتشار</h2>
                {event && <Pill tone={eventPill(event)[1]}>{eventPill(event)[0]}</Pill>}
              </div>
              <Switch checked={f.isFeatured} onChange={(v) => set('isFeatured', v)} hint="کارت رویداد توی صفحهٔ اول سایت">
                نمایش در صفحهٔ اول
              </Switch>
              <FormError>{formErr}</FormError>
              <Button onClick={() => void save()} loading={busy} disabled={busy || (!!event && !isDirty)} full>
                <Icon name="check" size={16} />
                {event ? 'ذخیرهٔ تغییرات' : 'ساخت رویداد (پیش‌نویس)'}
              </Button>
              {event && <StatusActions event={event} dirty={isDirty} save={save} onChange={reset} />}
              <p className={a.small}>
                {event ? (
                  <>
                    وضعیت: {EVENT_STATUS_LABEL[event.status]} · آخرین ذخیره {formatDateTime(event.updatedAt)}
                    {isDirty && <strong className={styles.unsaved}> · تغییرات ذخیره‌نشده</strong>}
                  </>
                ) : (
                  'اول به‌شکل پیش‌نویس ذخیره می‌شه؛ بعد از بررسی منتشرش کن.'
                )}
              </p>
            </section>

            <section className={a.box} aria-labelledby="cover-t">
              <div className={a.boxHead}>
                <h2 id="cover-t">کاور</h2>
              </div>
              <div className={styles.coverBox}>
                <Cover src={f.coverUrl} className={styles.cover} label="بدون کاور" />
                <div className={styles.coverBtns}>
                  <Button variant="secondary" size="sm" onClick={() => cover.current?.click()} loading={coverBusy}>
                    <Icon name="upload" size={15} />
                    {f.coverUrl ? 'تغییر کاور' : 'آپلود کاور'}
                  </Button>
                  {f.coverUrl && (
                    <Button variant="ghost" size="sm" onClick={() => set('coverUrl', null)}>
                      حذف
                    </Button>
                  )}
                </div>
                <input ref={cover} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && void sendCover(e.target.files[0])} />
              </div>
              <p className={a.small}>نسبت ۱۶ به ۹، حداقل ۱۲۰۰ پیکسل عرض. همین عکس توی پیش‌نمایش لینک (تلگرام، واتس‌اپ) هم دیده می‌شه:</p>
              <div className={styles.og} aria-hidden="true">
                <span className={styles.ogSite}>IEEE Tabriz Student Branch</span>
                <strong>{f.titleFa || 'عنوان رویداد'}</strong>
                <span>{f.summaryFa || 'خلاصهٔ رویداد'}</span>
                <Cover src={f.coverUrl} className={styles.ogImg} label="" />
              </div>
            </section>

            <Speakers speakers={speakers} setSpeakers={(l) => (setSpeakers(l), touch('speakers'))} sessions={event?.eventSessions ?? []} />
            <Sponsors sponsors={sponsors} setSponsors={(l) => (setSponsors(l), touch('sponsors'))} />
            {event ? (
              <Staff eventId={event.id} staff={staff} setStaff={(l) => (setStaff(l), touch('staff'))} me={user?.id ?? ''} canAll={has(user, 'events.manage')} />
            ) : (
              <section className={a.box}>
                <h2 className={styles.h2}>نیروهای رویداد</h2>
                <p className={a.small}>بعد از ساخت رویداد می‌تونی مدیر و نیروی چک‌این اضافه کنی. خودت به‌عنوان مدیر ثبت می‌شی.</p>
              </section>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}

function Sessions({ sessions, setSessions, setSession, touch, err }: { sessions: SessionDraft[]; setSessions: React.Dispatch<React.SetStateAction<SessionDraft[]>>; setSession: (k: string, p: Partial<SessionDraft>) => void; touch: () => void; err: (k: string) => string | null }) {
  const add = () => {
    const last = sessions[sessions.length - 1];
    // a new session starts one week after the last one, same hours: the usual shape of a class
    let date = '';
    const j = last && parseJalali(last.date);
    if (j) {
      const iso = tehranToIso(j, '12:00');
      const next = iso && tehranParts(new Date(new Date(iso).getTime() + 7 * 86_400_000).toISOString());
      if (next) date = jalaliText(next.date);
    }
    setSessions((list) => [...list, { key: key(), titleFa: '', titleEn: null, sessionType: last?.sessionType ?? 'session', date, start: last?.start ?? '', end: last?.end ?? '', venueFa: '', venueEn: null, onlineLink: '', attended: 0, more: false }]);
    touch();
  };
  const move = (i: number, d: -1 | 1) => {
    setSessions((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
    touch();
  };
  return (
    <section className={a.box} aria-labelledby="sessions-t">
      <div className={a.boxHead}>
        <h2 id="sessions-t">برنامه و جلسه‌ها</h2>
        <span className={a.small}>شروع و پایان رویداد از اولین و آخرین جلسه حساب می‌شه</span>
      </div>
      {err('sessions') && <FormError>{err('sessions')}</FormError>}
      <ol className={styles.sessions}>
        {sessions.map((s, i) => (
          <li key={s.key} className={styles.session}>
            <div className={styles.sessionRow}>
              <span className={styles.num}>{faDigits(i + 1)}</span>
              <Input aria-label={`عنوان جلسهٔ ${faDigits(i + 1)}`} placeholder="عنوان جلسه (اختیاری)" value={s.titleFa} maxLength={300} onChange={(e) => setSession(s.key, { titleFa: e.target.value })} className={styles.sTitle} />
              <Select aria-label={`نوع جلسهٔ ${faDigits(i + 1)}`} value={s.sessionType} onChange={(e) => setSession(s.key, { sessionType: e.target.value as SessionType })}>
                {SESSION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SESSION_LABEL[t]}
                  </option>
                ))}
              </Select>
              <Input aria-label={`تاریخ جلسهٔ ${faDigits(i + 1)}`} ltr placeholder="۱۴۰۵/۰۹/۱۴" value={s.date} maxLength={12} invalid={!!err(`s.${s.key}.date`)} onChange={(e) => setSession(s.key, { date: e.target.value })} onBlur={() => { const j = parseJalali(s.date); if (j) setSession(s.key, { date: jalaliText(j) }); }} />
              <Input aria-label={`ساعت شروع جلسهٔ ${faDigits(i + 1)}`} ltr placeholder="۱۶:۰۰" inputMode="numeric" value={s.start} maxLength={5} invalid={!!err(`s.${s.key}.start`)} onChange={(e) => setSession(s.key, { start: e.target.value })} />
              <Input aria-label={`ساعت پایان جلسهٔ ${faDigits(i + 1)}`} ltr placeholder="۱۸:۰۰" inputMode="numeric" value={s.end} maxLength={5} invalid={!!err(`s.${s.key}.end`)} onChange={(e) => setSession(s.key, { end: e.target.value })} />
              <span className={`${a.actions} ${styles.acts}`}>
                <button type="button" className={a.iconBtn} aria-label={`جزئیات جلسهٔ ${faDigits(i + 1)}`} aria-expanded={s.more} title="محل، لینک و عنوان انگلیسی" onClick={() => setSession(s.key, { more: !s.more })}>
                  <Icon name={s.more ? 'chevronUp' : 'chevronDown'} size={16} />
                </button>
                <button type="button" className={a.iconBtn} aria-label={`بالا بردن جلسهٔ ${faDigits(i + 1)}`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Icon name="arrowUp" size={16} />
                </button>
                <button
                  type="button"
                  className={`${a.iconBtn} ${a.bad}`}
                  aria-label={`حذف جلسهٔ ${faDigits(i + 1)}`}
                  disabled={s.attended > 0 || sessions.length === 1}
                  title={s.attended > 0 ? `${faDigits(s.attended)} نفر توی این جلسه حاضر شدن؛ حذف نمی‌شه` : sessions.length === 1 ? 'حداقل یک جلسه لازمه' : 'حذف'}
                  onClick={() => (setSessions((list) => list.filter((x) => x.key !== s.key)), touch())}
                >
                  <Icon name="trash" size={16} />
                </button>
              </span>
            </div>
            {(err(`s.${s.key}.date`) || err(`s.${s.key}.start`) || err(`s.${s.key}.end`)) && (
              <p className={styles.rowErr} role="alert">
                {[err(`s.${s.key}.date`), err(`s.${s.key}.start`), err(`s.${s.key}.end`)].filter(Boolean).join(' · ')}
              </p>
            )}
            {s.more && (
              <div className={styles.sessionMore}>
                <Field label="محل این جلسه" hint="خالی = محل رویداد">
                  {({ id, describedBy }) => <Input id={id} value={s.venueFa} maxLength={300} aria-describedby={describedBy} onChange={(e) => setSession(s.key, { venueFa: e.target.value })} />}
                </Field>
                <Field label="لینک آنلاین این جلسه" error={err(`s.${s.key}.link`)}>
                  {({ id, invalid }) => <Input id={id} ltr type="url" value={s.onlineLink} maxLength={500} placeholder="https://" invalid={invalid} onChange={(e) => setSession(s.key, { onlineLink: e.target.value })} />}
                </Field>
                <Field label="Session title (English)">
                  {({ id }) => <Input id={id} dir="ltr" value={s.titleEn ?? ''} maxLength={300} onChange={(e) => setSession(s.key, { titleEn: e.target.value })} />}
                </Field>
                <Field label="Venue (English)">
                  {({ id }) => <Input id={id} dir="ltr" value={s.venueEn ?? ''} maxLength={300} onChange={(e) => setSession(s.key, { venueEn: e.target.value })} />}
                </Field>
                {s.attended > 0 && <p className={a.small}>{faDigits(s.attended)} نفر توی این جلسه حاضر شدن.</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
      <div>
        <Button variant="secondary" size="sm" onClick={add}>
          <Icon name="plus" size={16} />
          افزودن جلسه
        </Button>
      </div>
      <p className={a.small}>جلسه‌های «استراحت» و «مراسم» توی حساب حضور برای گواهی شمرده نمی‌شن.</p>
    </section>
  );
}

function FormFields({ fields, setFields, err, hasRegs }: { fields: FieldDraft[]; setFields: (l: FieldDraft[]) => void; err: (k: string) => string | null; hasRegs: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const update = (k: string, p: Partial<FieldDraft>) => setFields(fields.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const add = (t: FieldType) => {
    const k = key();
    setFields([...fields, { key: k, labelFa: '', labelEn: null, fieldType: t, options: '', isRequired: false, answers: 0 }]);
    setOpen(k);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...fields];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setFields(next);
  };
  return (
    <section className={a.box} aria-labelledby="form-t">
      <div className={a.boxHead}>
        <h2 id="form-t">فرم ثبت‌نام</h2>
      </div>
      <p className={a.small}>نام، موبایل و اطلاعات تحصیلی از پروفایل کاربر خونده می‌شه؛ اینجا فقط سؤال‌های مخصوص همین رویداد رو اضافه کن.</p>
      {hasRegs && fields.length > 0 && <p className={a.small}>ثبت‌نام شروع شده: سؤالی که جواب داره حذف نمی‌شه، و سؤال اجباری تازه فقط برای ثبت‌نام‌های بعدی اجباریه.</p>}
      {fields.length > 0 && (
        <ul className={styles.fields}>
          {fields.map((x, i) => (
            <li key={x.key} className={styles.fieldItem}>
              <div className={styles.fieldRow}>
                <span className={styles.fieldText}>
                  <strong>{x.labelFa || <em className={styles.muted}>سؤال بدون متن</em>}</strong>
                  <small>
                    {FIELD_LABEL[x.fieldType]}
                    {x.answers ? ` · ${faDigits(x.answers)} جواب` : ''}
                  </small>
                </span>
                <Switch checked={x.isRequired} onChange={(v) => update(x.key, { isRequired: v })}>
                  اجباری
                </Switch>
                <span className={a.actions}>
                  <button type="button" className={a.iconBtn} aria-label={`ویرایش سؤال ${faDigits(i + 1)}`} aria-expanded={open === x.key} onClick={() => setOpen(open === x.key ? null : x.key)}>
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className={a.iconBtn} aria-label={`بالا بردن سؤال ${faDigits(i + 1)}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <Icon name="arrowUp" size={16} />
                  </button>
                  <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`حذف سؤال ${faDigits(i + 1)}`} disabled={x.answers > 0} title={x.answers > 0 ? 'این سؤال جواب داره؛ حذف نمی‌شه' : 'حذف'} onClick={() => setFields(fields.filter((y) => y.key !== x.key))}>
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </div>
              {err(`f.${x.key}`) && (
                <p className={styles.rowErr} role="alert">
                  {err(`f.${x.key}`)}
                </p>
              )}
              {(open === x.key || err(`f.${x.key}`)) && (
                <div className={styles.fieldEdit}>
                  <Field label="متن سؤال" required>
                    {({ id }) => <Input id={id} value={x.labelFa} maxLength={300} autoFocus={open === x.key && !x.labelFa} onChange={(e) => update(x.key, { labelFa: e.target.value })} />}
                  </Field>
                  <Field label="نوع پاسخ">
                    {({ id }) => (
                      <Select id={id} value={x.fieldType} disabled={x.answers > 0} onChange={(e) => update(x.key, { fieldType: e.target.value as FieldType })}>
                        {FIELD_TYPES.map((t) => (
                          <option key={t.type} value={t.type}>
                            {FIELD_LABEL[t.type]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  {(x.fieldType === 'select' || x.fieldType === 'multiselect') && (
                    <Field label="گزینه‌ها" hint="هر گزینه یه خط">
                      {({ id, describedBy }) => <Textarea id={id} rows={4} value={x.options} aria-describedby={describedBy} onChange={(e) => update(x.key, { options: e.target.value })} />}
                    </Field>
                  )}
                  <Field label="Question (English)" hint="optional">
                    {({ id, describedBy }) => <Input id={id} dir="ltr" value={x.labelEn ?? ''} maxLength={300} aria-describedby={describedBy} onChange={(e) => update(x.key, { labelEn: e.target.value })} />}
                  </Field>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.addField}>
        <span className={styles.label}>افزودن سؤال</span>
        <div className={styles.addGrid}>
          {FIELD_TYPES.map((t) => (
            <button key={t.type} type="button" className={styles.addBtn} onClick={() => add(t.type)} disabled={fields.length >= 50}>
              <Icon name={t.icon} size={17} />
              {FIELD_LABEL[t.type]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

interface SpeakerHit {
  id: string;
  fullNameFa: string;
  headlineFa: string | null;
  photoUrl: string | null;
}
function Speakers({ speakers, setSpeakers, sessions }: { speakers: SpeakerDraft[]; setSpeakers: (l: SpeakerDraft[]) => void; sessions: AdminEvent['eventSessions'] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SpeakerHit[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api<{ items: SpeakerHit[] }>(`/admin/speakers?active=true&pageSize=12${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`).then(
        (r) => (setHits(r.items), setFailed(null)),
        (e) => setFailed(errorText(e)),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [open, q]);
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

function Sponsors({ sponsors, setSponsors }: { sponsors: SponsorDraft[]; setSponsors: (l: SponsorDraft[]) => void }) {
  const [all, setAll] = useState<{ id: string; nameFa: string; logoUrl: string | null }[] | null>(null);
  useEffect(() => {
    api<{ id: string; nameFa: string; logoUrl: string | null }[]>('/sponsors').then(setAll, () => setAll([]));
  }, []);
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
              <Input aria-label={`سطح حمایت ${s.name}`} placeholder="حامی اصلی" value={s.tier} maxLength={30} onChange={(e) => setSponsors(sponsors.map((x) => (x.sponsorId === s.sponsorId ? { ...x, tier: e.target.value } : x)))} />
              <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`برداشتن ${s.name}`} onClick={() => setSponsors(sponsors.filter((x) => x.sponsorId !== s.sponsorId))}>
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

function Staff({ eventId, staff, setStaff, me, canAll }: { eventId: string; staff: StaffDraft[]; setStaff: (l: StaffDraft[]) => void; me: string; canAll: boolean }) {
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
                <Select aria-label={`نقش ${s.name}`} value={s.staffRole} disabled={locked} onChange={(e) => setStaff(staff.map((x) => (x.userId === s.userId ? { ...x, staffRole: e.target.value as 'manager' | 'checkin' } : x)))}>
                  <option value="manager">مدیر</option>
                  <option value="checkin">چک‌این</option>
                </Select>
                <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`برداشتن ${s.name}`} disabled={locked} title={locked ? 'نمی‌تونی دسترسی خودت رو برداری' : undefined} onClick={() => setStaff(staff.filter((x) => x.userId !== s.userId))}>
                  <Icon name="x" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.inline}>
        <Input aria-label="موبایل نیروی تازه" ltr inputMode="tel" placeholder="۰۹۱۲…" value={phone} maxLength={14} invalid={!!err} onChange={(e) => (setPhone(e.target.value), setErr(null))} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void find())} />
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

/** Publish / back to draft / cancel. Unsaved changes are saved first, so what goes live is what's on screen. */
function StatusActions({ event, dirty, save, onChange }: { event: AdminEvent; dirty: boolean; save: () => Promise<AdminEvent | null>; onChange: (e: AdminEvent) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const defaultMsg = useMemo(() => `رویداد «${event.titleFa}» لغو شد. ${BigInt(event.price) > 0n ? 'برای بازگشت وجه با ما در تماس باشید.' : ''}`.trim(), [event.titleFa, event.price]);

  const go = async (status: 'published' | 'draft' | 'cancelled') => {
    setBusy(status);
    setErr(null);
    try {
      const cur = dirty ? await save() : event;
      if (!cur) return;
      await api(`/admin/events/${cur.id}/status`, { method: 'POST', json: { status, ...(status === 'cancelled' ? { message: msg.trim() || null } : {}) } });
      onChange(await api<AdminEvent>(`/admin/events/${cur.id}`));
      setCancelOpen(false);
      toast.ok(status === 'published' ? 'رویداد منتشر شد' : status === 'draft' ? 'رویداد به پیش‌نویس برگشت' : 'رویداد لغو شد و به ثبت‌نامی‌ها پیامک رفت');
    } catch (e) {
      if (status === 'cancelled') setErr(errorText(e));
      else toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  if (event.status === 'cancelled') return null;
  return (
    <>
      <div className={styles.statusBtns}>
        {event.status === 'draft' ? (
          <Button variant="secondary" onClick={() => void go('published')} loading={busy === 'published'} disabled={!!busy} full>
            <Icon name="send" size={16} />
            {dirty ? 'ذخیره و انتشار' : 'انتشار'}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void go('draft')} loading={busy === 'draft'} disabled={!!busy} full>
            برگرداندن به پیش‌نویس
          </Button>
        )}
        <Button variant="ghost" className={styles.dangerText} onClick={() => (setMsg(defaultMsg), setCancelOpen(true))} disabled={!!busy} full>
          لغو رویداد
        </Button>
      </div>
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        busy={busy === 'cancelled'}
        title="لغو رویداد"
        footer={
          <>
            <Button variant="danger" onClick={() => void go('cancelled')} loading={busy === 'cancelled'}>
              لغو رویداد و ارسال پیامک
            </Button>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={busy === 'cancelled'}>
              منصرف شدم
            </Button>
          </>
        }
      >
        <p className={a.small}>
          این کار برنمی‌گرده. ثبت‌نام‌های در انتظار پرداخت و لیست انتظار لغو می‌شن؛ ثبت‌نام‌های پرداخت‌شده تا وقتی مالی بازگشت وجه بزنه قطعی می‌مونن. این پیامک برای همهٔ ثبت‌نامی‌ها فرستاده می‌شه:
        </p>
        <Field label="متن پیامک">
          {({ id }) => <Textarea id={id} rows={3} maxLength={300} value={msg} onChange={(e) => setMsg(e.target.value)} />}
        </Field>
        <FormError>{err}</FormError>
      </Modal>
      {event.status === 'published' && (
        <p className={a.small}>
          <Link href={`/admin/events/${event.id}/registrations`}>ثبت‌نام‌ها</Link> · <Link href={`/admin/events/${event.id}/attendance`}>حضور و غیاب</Link>
        </p>
      )}
    </>
  );
}
