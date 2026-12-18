/** What the admin event pages get from /api/admin/events…, and the small rules they share. */
import type { EventType, RegState, RegStatus, SessionType, SpeakerRole } from './content-types';
import { faDigits } from './fa';

export type EventStatus = 'draft' | 'published' | 'cancelled';
export type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'checkbox' | 'file';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface AdminEventRow {
  id: string;
  slug: string;
  eventType: EventType;
  titleFa: string;
  coverUrl: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number | null;
  price: string;
  isTeamBased: boolean;
  isOnline: boolean;
  status: EventStatus;
  /** archived: hidden from the site and from this list unless asked for */
  archivedAt: string | null;
  registrations: Partial<Record<RegStatus, number>>;
}

export interface AdminSession {
  id: string;
  titleFa: string | null;
  titleEn: string | null;
  sessionType: SessionType;
  startsAt: string;
  endsAt: string;
  venueFa: string | null;
  venueEn: string | null;
  onlineLink: string | null;
  _count: { sessionAttendances: number };
}

export interface AdminFormField {
  id: string;
  labelFa: string;
  labelEn: string | null;
  fieldType: FieldType;
  options: string[] | null;
  isRequired: boolean;
  _count: { registrationAnswers: number };
}

export interface AdminEvent {
  id: string;
  slug: string;
  eventType: EventType;
  titleFa: string;
  titleEn: string | null;
  summaryFa: string | null;
  summaryEn: string | null;
  level: Level | null;
  outcomesFa: string | null;
  outcomesEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  coverUrl: string | null;
  venueFa: string | null;
  venueEn: string | null;
  isOnline: boolean;
  onlineLink: string | null;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  submissionsCloseAt: string | null;
  capacity: number | null;
  hasWaitlist: boolean;
  registrationRequired: boolean;
  plannedSessions: number | null;
  seriesOpen: boolean;
  price: string;
  memberPrice: string | null;
  /** members get their tier discount off the member price */
  tierDiscount: boolean;
  isTeamBased: boolean;
  minTeamSize: number | null;
  maxTeamSize: number | null;
  hasCertificate: boolean;
  certificateMinAttendance: number | null;
  isFeatured: boolean;
  status: EventStatus;
  createdBy: string;
  updatedAt: string;
  eventSessions: AdminSession[];
  eventSpeakers: { id: string; speakerId: string; sessionId: string | null; role: SpeakerRole; speaker: { id: string; fullNameFa: string; photoUrl: string | null } }[];
  eventStaffs: { id: string; userId: string; staffRole: 'manager' | 'checkin'; user: { id: string; firstNameFa: string; lastNameFa: string; phone: string } }[];
  eventSponsors: { id: string; sponsorId: string; tier: string | null; sponsor: { id: string; nameFa: string; logoUrl: string | null } }[];
  eventFormFields: AdminFormField[];
  registration: { state: RegState; seatsLeft: number | null; closesAt: string };
  /** every registration ever made, by status (cancelled included) */
  registrations: Partial<Record<RegStatus, number>>;
  archivedAt: string | null;
  /** what the event has gathered; any of it means it can't be deleted, only archived */
  history: EventHistory;
  deletable: boolean;
  /** over, cancelled or never published */
  archivable: boolean;
}

export interface EventHistory {
  registrations: number;
  certificates: number;
  submissions: number;
  scores: number;
  attendance: number;
}
const HISTORY_LABEL: Record<keyof EventHistory, string> = {
  registrations: 'ثبت‌نام',
  certificates: 'گواهی',
  submissions: 'اثر ارسالی',
  scores: 'امتیاز مسابقه',
  attendance: 'حضور ثبت‌شده',
};
/** "۳ ثبت‌نام، ۱ گواهی" (empty when there is nothing) */
export const historyText = (h: EventHistory) =>
  (Object.keys(HISTORY_LABEL) as (keyof EventHistory)[])
    .filter((k) => h[k] > 0)
    .map((k) => `${faDigits(h[k])} ${HISTORY_LABEL[k]}`)
    .join('، ');

export interface AdminRegistration {
  id: string;
  status: RegStatus;
  amount: string;
  createdAt: string;
  holdExpiresAt: string | null;
  checkinCode: string | null;
  user: {
    id: string;
    firstNameFa: string;
    lastNameFa: string;
    avatarUrl: string | null;
    phone: string;
    email: string | null;
    userEducation: { studentId: string | null; major: { nameFa: string } | null } | null;
  };
  team: { id: string; name: string } | null;
  payment: { id: string; status: string; refId: string | null } | null;
  discountCode: { code: string } | null;
  registrationAnswers: { fieldId: string; value: string | null }[];
  _count: { sessionAttendances: number };
}

export interface Attendance {
  confirmed: number;
  hasCertificate: boolean;
  minAttendance: number | null;
  ended: boolean;
  sessions: { id: string; titleFa: string | null; startsAt: string; endsAt: string; sessionType: SessionType; present: number }[];
  people: {
    registrationId: string;
    checkinCode: string | null;
    user: { id: string; firstNameFa: string; lastNameFa: string; avatarUrl: string | null; phone: string };
    team: string | null;
    sessionIds: string[];
    percent: number;
    eligible: boolean;
    certificateCode: string | null;
  }[];
}

export interface ScoreRow {
  id: string;
  teamId: string | null;
  registrationId: string | null;
  roundNo: number;
  roundLabelFa: string | null;
  score: number;
  bestTimeMs: number | null;
  isDisqualified: boolean;
  note: string | null;
  recordedAt: string;
  recordedBy2: { firstNameFa: string; lastNameFa: string } | null;
}
export interface BoardRow {
  rank: number | null;
  key: string;
  teamId: string | null;
  registrationId: string | null;
  name: string;
  total: number;
  bestTimeMs: number | null;
  rounds: Record<string, number>;
  disqualified: boolean;
}

export type SubmissionStatus = 'submitted' | 'accepted' | 'rejected' | 'withdrawn';
export interface AdminSubmission {
  id: string;
  title: string;
  authors: string | null;
  abstract: string;
  fileUrl: string | null;
  status: SubmissionStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  user: { id: string; firstNameFa: string; lastNameFa: string; phone: string; email: string | null };
  reviewedBy2: { firstNameFa: string; lastNameFa: string } | null;
}

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = { draft: 'پیش‌نویس', published: 'منتشرشده', cancelled: 'لغو شد' };

/** The list's state pill: drafts and cancelled events by status, published ones by where they are in time. */
export function eventPill(
  e: Pick<AdminEventRow, 'status' | 'startsAt' | 'endsAt'> & { archivedAt?: string | null; seriesOpen?: boolean },
  now = Date.now(),
): [string, 'muted' | 'brand' | 'ok' | 'danger'] {
  if (e.archivedAt) return ['بایگانی', 'muted'];
  if (e.status === 'draft') return ['پیش‌نویس', 'muted'];
  if (e.status === 'cancelled') return ['لغو شد', 'danger'];
  if (new Date(e.endsAt).getTime() <= now && !e.seriesOpen) return ['برگزار شد', 'muted'];
  if (new Date(e.startsAt).getTime() <= now) return ['در جریان', 'ok'];
  return ['منتشرشده', 'brand'];
}

export const REG_TONE: Record<RegStatus, 'ok' | 'copper' | 'brand' | 'muted'> = { confirmed: 'ok', pending_payment: 'copper', waitlisted: 'brand', cancelled: 'muted' };
export const SUBMISSION_LABEL: Record<SubmissionStatus, string> = { submitted: 'در انتظار داوری', accepted: 'پذیرفته‌شده', rejected: 'رد شده', withdrawn: 'پس‌گرفته' };
export const SUBMISSION_TONE: Record<SubmissionStatus, 'copper' | 'ok' | 'danger' | 'muted'> = { submitted: 'copper', accepted: 'ok', rejected: 'danger', withdrawn: 'muted' };
export const FIELD_LABEL: Record<FieldType, string> = {
  text: 'متن کوتاه',
  textarea: 'متن بلند',
  select: 'انتخابی',
  multiselect: 'چندانتخابی',
  checkbox: 'بله/خیر',
  number: 'عدد',
  file: 'فایل',
};

/** Confirmed + pending holds take a seat (the backend's rule). */
export const taken = (r: Partial<Record<RegStatus, number>>) => (r.confirmed ?? 0) + (r.pending_payment ?? 0);

/** mm:ss ⇄ milliseconds for a competition's best time. */
export function msToClock(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '';
  const s = Math.floor(ms / 1000);
  const frac = ms % 1000;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}${frac ? `.${String(frac).padStart(3, '0').replace(/0+$/, '')}` : ''}`;
}
export function clockToMs(text: string): number | null | 'bad' {
  const t = text.trim().replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  if (!t) return null;
  const m = /^(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(t);
  if (!m) return 'bad';
  return (Number(m[1]) * 60 + Number(m[2])) * 1000 + (m[3] ? Number(m[3].padEnd(3, '0')) : 0);
}
