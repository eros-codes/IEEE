import type { CourseDelivery } from './content-types';
/** Shapes and helpers for the instructor panel (/teach). Money is in rials, as strings. */
import type { Me } from './types';

export type CourseStatus = 'draft' | 'in_review' | 'changes_requested' | 'published' | 'archived';
export type VideoStatus = 'none' | 'processing' | 'ready' | 'failed';

export const TEACH_PERMS = ['courses.manage_own', 'courses.view_students', 'exams.manage_own', 'earnings.view_own'];
/** Shows the instructor panel: an instructor (or anyone who may manage every course). */
export const canTeach = (u: Pick<Me, 'permissions' | 'roles'> | null | undefined) =>
  !!u && (u.roles.includes('super_admin') || u.permissions.some((p) => TEACH_PERMS.includes(p) || p === 'courses.manage'));
export const can = (u: Pick<Me, 'permissions' | 'roles'> | null | undefined, p: string) =>
  !!u && (u.roles.includes('super_admin') || u.permissions.includes(p) || u.permissions.includes('courses.manage'));

export const STATUS_LABEL: Record<CourseStatus, string> = {
  draft: 'پیش‌نویس',
  in_review: 'در انتظار بررسی',
  changes_requested: 'نیاز به اصلاح',
  published: 'منتشرشده',
  archived: 'بایگانی',
};
export const STATUS_TONE: Record<CourseStatus, 'muted' | 'copper' | 'danger' | 'ok'> = {
  draft: 'muted',
  in_review: 'copper',
  changes_requested: 'danger',
  published: 'ok',
  archived: 'muted',
};
export const VIDEO_LABEL: Record<VideoStatus, string> = { none: 'بدون ویدیو', processing: 'در حال پردازش', ready: 'ویدیو آماده', failed: 'خطای پردازش' };

export interface TeachCourse {
  id: string;
  slug: string;
  titleFa: string;
  coverUrl: string | null;
  status: CourseStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  hasCertificate: boolean;
  canEdit: boolean;
  sharePercent: number | null;
  lessons: number;
  readyLessons: number;
  students: number;
  newStudents: number;
  avgProgress: number;
  passed: number;
  certificates: number;
  exam: { id: string; isActive: boolean; questions: number } | null;
}

export interface Teaching {
  speaker: { id: string; fullNameFa: string; photoUrl: string | null } | null;
  courses: TeachCourse[];
  recent: { enrollmentId: string; name: string; avatarUrl: string | null; course: { id: string; titleFa: string }; progressPercent: number; lastActivityAt: string }[];
}

export interface AdminLesson {
  id: string;
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  videoStatus: VideoStatus;
  videoError: string | null;
  durationSeconds: number | null;
  isFreePreview: boolean;
  lessonAttachments: { id: string; title: string; fileUrl: string }[];
  _count: { lessonProgresses: number };
}
export interface AdminSection {
  id: string;
  titleFa: string;
  titleEn: string | null;
  courseLessons: AdminLesson[];
}
export interface AdminCourse {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  summaryFa: string | null;
  summaryEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  prerequisitesFa: string | null;
  prerequisitesEn: string | null;
  outcomesFa: string | null;
  outcomesEn: string | null;
  coverUrl: string | null;
  level: 'beginner' | 'intermediate' | 'advanced' | null;
  contentLang: 'fa' | 'en';
  price: string;
  memberPrice: string | null;
  /** members get their tier discount off the member price */
  tierDiscount: boolean;
  listPrice: string | null;
  hasCertificate: boolean;
  status: CourseStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  courseInstructors: { canEdit: boolean; revenueSharePercent: number | null; speaker: { id: string; fullNameFa: string; userId: string | null; photoUrl?: string | null } }[];
  courseSections: AdminSection[];
  isFeatured?: boolean;
  sortOrder?: number;
  reviewedBy2?: { firstNameFa: string; lastNameFa: string } | null;
  /** on the site as «به‌زودی» since then (until it's published), or null */
  announcedAt: string | null;
  delivery: CourseDelivery;
  /** sold before it's published (an admin's choice), with the day it's promised for */
  presale?: boolean;
  startsOn?: string | null;
  /** when the buyers got the «it's late» SMS (the promised day passed); cleared when the day moves */
  delayNotifiedAt?: string | null;
  /** people who asked «خبرم کن»; enrollments: active buyers */
  _count?: { waitlist: number; enrollments?: number };
  /** buyers of a pre-sale who asked for their money back, not refunded yet (detail only) */
  refundRequests?: number;
}

/** GET /admin/courses/:id/waitlist (phone and email for admins only; the instructor sees names) */
export interface WaitlistEntry {
  createdAt: string;
  notifiedAt: string | null;
  user: { id: string; firstNameFa: string; lastNameFa: string; phone?: string; email?: string };
}

export interface ExamOption {
  id: string;
  bodyFa: string;
  bodyEn: string | null;
  isCorrect: boolean;
}
export interface ExamQuestion {
  id: string;
  bodyFa: string;
  bodyEn: string | null;
  explanationFa: string | null;
  explanationEn: string | null;
  imageUrl: string | null;
  points: number;
  examOptions: ExamOption[];
  _count: { examAnswers: number };
  stats: { answered: number; correct: number };
}
export interface AdminExam {
  id: string;
  titleFa: string;
  titleEn: string | null;
  instructionsFa: string | null;
  instructionsEn: string | null;
  passingScore: number;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  questionsPerAttempt: number | null;
  shuffleOptions: boolean;
  isActive: boolean;
  examQuestions: ExamQuestion[];
}

export interface StudentRow {
  id: string;
  enrolledAt: string;
  videosCompletedAt: string | null;
  completedAt: string | null;
  user: { id: string; firstNameFa: string; lastNameFa: string; avatarUrl: string | null };
  progressPercent: number;
  attempts: number;
  bestScore: number | null;
  passed: boolean | null;
  lastActivityAt: string | null;
}
export interface Funnel {
  enrolled: number;
  started: number;
  half: number;
  videosDone: number;
  passed: number;
}

export type EarningStatus = 'pending' | 'available' | 'paid' | 'reversed';
export interface Earnings {
  items: {
    id: string;
    saleAmount: string;
    sharePercent: number;
    amount: string;
    status: EarningStatus;
    availableAt: string;
    createdAt: string;
    course: { slug: string; titleFa: string };
  }[];
  total: number;
  page: number;
  pages: number;
  totals: Record<EarningStatus, { amount: string; count: number }>;
  payouts: { id: string; amount: string; status: string; bankReference: string | null; paidAt: string | null; periodFrom: string | null; periodTo: string | null }[];
  recent: { amount: string; createdAt: string }[];
  shares: { course: { slug: string; titleFa: string; status: CourseStatus }; sharePercent: number }[];
}
export const EARNING_LABEL: Record<EarningStatus, string> = { pending: 'در انتظار', available: 'قابل تسویه', paid: 'پرداخت‌شده', reversed: 'بازگشت وجه' };
export const EARNING_TONE: Record<EarningStatus, 'copper' | 'ok' | 'muted' | 'danger'> = { pending: 'copper', available: 'ok', paid: 'muted', reversed: 'danger' };

/** "پیش‌نمایش" body text ⇄ the safe HTML the API stores: blank line = paragraph, "- " = list item. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/\r/g, '')
    .replace(/\n/g, ' ')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/(p|h[1-6]|blockquote|ul|ol)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function textToHtml(text: string): string {
  return text
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim());
      if (lines.every((l) => /^[-•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${esc(l.replace(/^[-•]\s+/, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(esc).join('<br>')}</p>`;
    })
    .join('');
}
