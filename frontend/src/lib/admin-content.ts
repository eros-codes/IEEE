/** Types and labels for the admin content pages (posts, publications, gallery, elections). */
import type { Tone } from '@/components/ui/Pill';

export type PostType = 'news' | 'blog';
export type PostStatus = 'draft' | 'scheduled' | 'published';
export const POST_TYPE_LABEL: Record<PostType, string> = { news: 'خبر', blog: 'وبلاگ' };

export interface AdminPostRow {
  id: string;
  postType: PostType;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  summaryFa: string | null;
  coverUrl: string | null;
  isFeatured: boolean;
  viewCount: number;
  status: PostStatus;
  publishedAt: string | null;
  updatedAt: string;
  category: { id: string; slug: string; nameFa: string } | null;
  author: { id: string; firstNameFa: string; lastNameFa: string } | null;
  tags: { slug: string; nameFa: string }[];
}
export interface AdminPost extends AdminPostRow {
  summaryEn: string | null;
  bodyFa: string;
  bodyEn: string | null;
  categoryId: string | null;
  relatedEventId: string | null;
  readingMinutes: number | null;
  createdAt: string;
}
export interface AdminCategory {
  id: string;
  postType: PostType;
  slug: string;
  nameFa: string;
  nameEn: string | null;
  _count: { posts: number };
}

/** A scheduled post whose time has come is live on the site. */
export function postPill(p: Pick<AdminPostRow, 'status' | 'publishedAt'>, now = Date.now()): [string, Tone] {
  if (p.status === 'draft') return ['پیش‌نویس', 'muted'];
  if (p.status === 'scheduled' && p.publishedAt && Date.parse(p.publishedAt) > now) return ['زمان‌بندی‌شده', 'brand'];
  return ['منتشرشده', 'ok'];
}
export const postLive = (p: Pick<AdminPostRow, 'status' | 'publishedAt'>, now = Date.now()) => p.status !== 'draft' && !!p.publishedAt && Date.parse(p.publishedAt) <= now;

export type PubType = 'magazine' | 'podcast';
export const LINK_KEYS = ['website', 'telegram', 'instagram', 'castbox', 'spotify', 'apple', 'youtube', 'aparat'] as const;
export const LINK_LABEL: Record<(typeof LINK_KEYS)[number], string> = {
  website: 'وب‌سایت',
  telegram: 'تلگرام',
  instagram: 'اینستاگرام',
  castbox: 'کست‌باکس',
  spotify: 'اسپاتیفای',
  apple: 'اپل پادکست',
  youtube: 'یوتیوب',
  aparat: 'آپارات',
};
export interface AdminPublication {
  id: string;
  pubType: PubType;
  slug: string;
  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  coverUrl: string | null;
  externalLinks: Record<string, string>;
  sortOrder: number;
  _count?: { publicationIssues: number; podcastEpisodes: number };
}

export interface AdminAlbumRow {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  eventId: string | null;
  event: { id: string; titleFa: string } | null;
  coverUrl: string | null;
  thumbUrl: string | null;
  takenAt: string | null;
  status: 'draft' | 'published';
  photoCount: number;
  videoCount: number;
  notReady: { processing?: number; failed?: number };
}
export interface AdminPhoto {
  id: string;
  mediaType: 'photo' | 'video' | 'aparat';
  /** a photo's full-size file (null for a video; its poster is urlMedium / urlThumb) */
  urlOriginal: string | null;
  videoUrl: string | null;
  aparatHash: string | null;
  durationSeconds: number | null;
  urlMedium: string | null;
  urlThumb: string | null;
  width: number | null;
  height: number | null;
  captionFa: string | null;
  captionEn: string | null;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  sortOrder: number;
}
export interface AdminAlbum extends Omit<AdminAlbumRow, 'photoCount' | 'videoCount' | 'notReady' | 'thumbUrl'> {
  photos: AdminPhoto[];
}

export type Phase = 'draft' | 'upcoming' | 'candidacy' | 'voting' | 'closed' | 'published';
export const PHASE: Record<Phase, [string, Tone]> = {
  draft: ['پیش‌نویس', 'muted'],
  upcoming: ['باز؛ منتظر شروع', 'brand'],
  candidacy: ['ثبت‌نام نامزدها', 'copper'],
  voting: ['رأی‌گیری باز است', 'ok'],
  closed: ['رأی‌گیری تمام شده', 'danger'],
  published: ['نتایج اعلام شده', 'muted'],
};
export interface AdminElection {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  termNumber: number | null;
  seats: number;
  maxChoices: number;
  membersOnly: boolean;
  /** who may vote, besides membersOnly: these faculties / majors / entry years ([] / null = any) */
  voterFacultyIds?: string[];
  voterMajorIds?: string[];
  voterEntryYearMin?: number | null;
  voterEntryYearMax?: number | null;
  candidacyOpensAt: string | null;
  candidacyClosesAt: string | null;
  votingStartsAt: string;
  votingEndsAt: string;
  resultsPublishedAt: string | null;
  status: string;
  phase: Phase;
  createdAt: string;
  _count?: { electionCandidates: number; electionVoters: number };
  candidates?: Partial<Record<'pending' | 'approved' | 'rejected', number>>;
  voters?: number;
  eligible?: number | null;
  /** GET /admin/elections/:id only: elections are shown on the site at all */
  siteEnabled?: boolean;
}
export interface AdminCandidate {
  id: string;
  userId: string | null;
  fullNameFa: string;
  fullNameEn: string | null;
  photoUrl: string | null;
  major: string | null;
  entryYear: number | null;
  statementFa: string | null;
  statementEn: string | null;
  status: 'pending' | 'approved' | 'rejected';
  isElected: boolean;
  sortOrder: number;
  user: { id: string; phone: string; membership: { status: string } | null } | null;
}
export interface ElectionResults {
  voters: number;
  eligible: number | null;
  turnoutPercent: number | null;
  seats: number;
  tieAtLastSeat: boolean;
  provisional: string[];
  rows: { id: string; fullNameFa: string; photoUrl: string | null; isElected: boolean; votes: number }[];
}

/** Same rule as the API: lowercase latin or Persian letters, digits, single dashes. */
export const SLUG_RE = /^[a-z0-9؀-ۿ]+(?:-[a-z0-9؀-ۿ]+)*$/;
export const SLUG_HINT = 'فقط حروف، عدد و خط تیره (مثل ieee-day-1405)';
