import { type AdminEvent, type FieldType, type Level } from '@/lib/admin-events';
import { ApiError } from '@/lib/api';
import type { EventType, SessionType, SpeakerRole } from '@/lib/content-types';
import { ROLE_LABEL, SESSION_LABEL, TYPE_LABEL } from '@/lib/events';
import { faDigits, jalaliText, parseJalali, tehranParts, tehranToIso, toLatinDigits } from '@/lib/fa';
import { type IconName } from '../../ui/Icon';
import type { Body } from '@/lib/api-contract';

export let seq = 0;
export const key = () => `k${++seq}`;
export const TYPES = Object.keys(TYPE_LABEL) as EventType[];
export const SESSION_TYPES = Object.keys(SESSION_LABEL) as SessionType[];
export const ROLES = Object.keys(ROLE_LABEL) as SpeakerRole[];
export const FIELD_TYPES: { type: FieldType; icon: IconName }[] = [
  { type: 'text', icon: 'edit' },
  { type: 'textarea', icon: 'newspaper' },
  { type: 'select', icon: 'chevronDown' },
  { type: 'multiselect', icon: 'check' },
  { type: 'checkbox', icon: 'check' },
  { type: 'number', icon: 'layers' },
  { type: 'file', icon: 'upload' },
];

export interface SessionDraft {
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
export interface FieldDraft {
  key: string;
  id?: string;
  labelFa: string;
  labelEn: string | null;
  fieldType: FieldType;
  options: string;
  isRequired: boolean;
  answers: number;
}
export interface SpeakerDraft {
  key: string;
  speakerId: string;
  name: string;
  photoUrl: string | null;
  role: SpeakerRole;
  sessionId: string | null;
}
export interface SponsorDraft {
  sponsorId: string;
  name: string;
  logoUrl: string | null;
  tier: string;
}
export interface StaffDraft {
  userId: string;
  name: string;
  phone: string;
  staffRole: 'manager' | 'checkin';
}
export interface DateTime {
  date: string;
  time: string;
}

export const dt = (iso: string | null | undefined): DateTime => {
  const p = tehranParts(iso);
  return p ? { date: jalaliText(p.date), time: faDigits(p.time) } : { date: '', time: '' };
};
export const tomanText = (rials: string | null | undefined) => (rials === null || rials === undefined ? '' : (BigInt(rials) / 10n).toString());

export function fromEvent(e: AdminEvent | null) {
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
    walkIn: e ? !e.registrationRequired : false,
    isSeries: !!e?.plannedSessions,
    plannedSessions: e?.plannedSessions ? String(e.plannedSessions) : '',
    price: e ? tomanText(e.price) : '0',
    memberPrice: tomanText(e?.memberPrice),
    tierDiscount: e?.tierDiscount ?? true,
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
export type Draft = ReturnType<typeof fromEvent>;

export const sessionsOf = (e: AdminEvent | null): SessionDraft[] =>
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
export const fieldsOf = (e: AdminEvent | null): FieldDraft[] =>
  (e?.eventFormFields ?? []).map((f) => ({
    key: `f${f.id}`,
    id: f.id,
    labelFa: f.labelFa,
    labelEn: f.labelEn,
    fieldType: f.fieldType,
    options: (f.options ?? []).join('\n'),
    isRequired: f.isRequired,
    answers: f._count.registrationAnswers,
  }));
export const speakersOf = (e: AdminEvent | null): SpeakerDraft[] =>
  (e?.eventSpeakers ?? []).map((s) => ({
    key: `p${s.id}`,
    speakerId: s.speakerId,
    name: s.speaker.fullNameFa,
    photoUrl: s.speaker.photoUrl,
    role: s.role,
    sessionId: s.sessionId,
  }));
export const sponsorsOf = (e: AdminEvent | null): SponsorDraft[] =>
  (e?.eventSponsors ?? []).map((s) => ({ sponsorId: s.sponsorId, name: s.sponsor.nameFa, logoUrl: s.sponsor.logoUrl, tier: s.tier ?? '' }));
export const staffOf = (e: AdminEvent | null): StaffDraft[] =>
  (e?.eventStaffs ?? []).map((s) => ({ userId: s.userId, name: `${s.user.firstNameFa} ${s.user.lastNameFa}`, phone: s.user.phone, staffRole: s.staffRole }));

export const digits = (s: string) => toLatinDigits(s).replace(/[,\s٬]/g, '');
export const whenIso = (v: DateTime) => {
  const j = parseJalali(v.date);
  return j ? tehranToIso(j, v.time || '00:00') : null;
};

export const eventWhy = (e: unknown) =>
  e instanceof ApiError && e.status === 404 ? 'این رویداد پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این رویداد دسترسی نداری.' : null;

/**
 * Checks the form and turns it into the API's EventDto: { errors } when something is wrong (keyed by field, as the
 * form shows them), else { body }. Pure: the same draft always gives the same result.
 */
export function buildEvent(f: Draft, sessions: SessionDraft[], fields: FieldDraft[]): { body?: Body<'EventDto'>; errors: Record<string, string> } {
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
    return {
      id: s.id,
      titleFa: s.titleFa.trim() || null,
      titleEn: s.titleEn?.trim() || null,
      sessionType: s.sessionType,
      startsAt: starts,
      endsAt: ends,
      venueFa: s.venueFa.trim() || null,
      venueEn: s.venueEn?.trim() || null,
      onlineLink: s.onlineLink.trim() || null,
    };
  });
  if (!sessions.length) er.sessions = 'حداقل یک جلسه لازمه.';
  const planned = Number(digits(f.plannedSessions));
  const parts = sessions.filter((s) => s.sessionType !== 'break').length;
  if (f.isSeries && (!Number.isInteger(planned) || planned < 2 || planned > 100)) er.plannedSessions = 'تعداد قسمت‌ها یه عدد بین ۲ تا ۱۰۰ه.';
  else if (f.isSeries && planned < parts) er.plannedSessions = `${faDigits(parts)} جلسه ثبت شده؛ تعداد قسمت‌ها نمی‌تونه کمتر باشه.`;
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
  const body: Body<'EventDto'> = {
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
    // every time parsed (or we'd have returned the errors above)
    sessions: out.map((x) => ({ ...x, startsAt: x.startsAt!, endsAt: x.endsAt! })).sort((x, y) => x.startsAt.localeCompare(y.startsAt)),
    registrationOpensAt: opens,
    registrationClosesAt: closes,
    submissionsCloseAt: call,
    capacity: cap ? Number(cap) : null,
    hasWaitlist: f.hasWaitlist,
    registrationRequired: !f.walkIn,
    plannedSessions: f.isSeries ? planned : null,
    price: (BigInt(price) * 10n).toString(),
    memberPrice: member ? (BigInt(member) * 10n).toString() : null,
    tierDiscount: f.tierDiscount,
    isTeamBased: f.isTeamBased,
    minTeamSize: f.isTeamBased ? minT : null,
    maxTeamSize: f.isTeamBased ? maxT : null,
    hasCertificate: f.hasCertificate,
    certificateMinAttendance: f.hasCertificate && minAtt ? Number(minAtt) : null,
    isFeatured: f.isFeatured,
  };
  if (slug) body.slug = slug;
  return { body, errors: er };
}
