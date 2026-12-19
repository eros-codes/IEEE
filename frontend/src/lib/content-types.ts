/** Public content shapes (events, home page). Money is in Rials, as a string. */
import type { Tier, TierKind, TierOff } from './tiers';

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export type EventType = 'workshop' | 'class' | 'conference' | 'competition' | 'webinar' | 'visit' | 'other';
/** walk_in = open entry: the event takes no registrations, anyone can come */
export type RegState = 'cancelled' | 'ended' | 'walk_in' | 'not_open' | 'closed' | 'full' | 'waitlist' | 'open';

export interface EventCard {
  id: string;
  slug: string;
  eventType: EventType;
  titleFa: string;
  titleEn: string | null;
  summaryFa: string | null;
  summaryEn?: string | null;
  level: 'beginner' | 'intermediate' | 'advanced' | null;
  coverUrl: string | null;
  venueFa: string | null;
  venueEn?: string | null;
  isOnline: boolean;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  capacity: number | null;
  hasWaitlist: boolean;
  registrationRequired: boolean;
  /** a series: how many parts it will have (null = a normal event) */
  plannedSessions: number | null;
  /** a series still waiting for the dates of later parts: not over after its last scheduled session */
  seriesOpen: boolean;
  /** sessions (not breaks) already over */
  partsHeld: number;
  /** start of the next session that hasn't ended (the one running now counts); null = none, or no date yet */
  nextSessionAt: string | null;
  price: string;
  memberPrice: string | null;
  isTeamBased: boolean;
  hasCertificate: boolean;
  isFeatured: boolean;
  status: 'published' | 'cancelled';
  registration: { state: RegState; seatsLeft: number | null; closesAt: string };
}

export type SessionType = 'session' | 'talk' | 'panel' | 'workshop' | 'break' | 'ceremony';
export type SpeakerRole = 'speaker' | 'instructor' | 'judge' | 'mentor' | 'host';

export interface EventSessionRow {
  id: string;
  titleFa: string | null;
  titleEn?: string | null;
  sessionType: SessionType;
  startsAt: string;
  endsAt: string;
  venueFa: string | null;
  venueEn?: string | null;
  onlineLink: string | null;
}

export interface EventSpeakerRow {
  id: string;
  fullNameFa: string;
  fullNameEn: string | null;
  headlineFa: string | null;
  headlineEn?: string | null;
  photoUrl: string | null;
  role: SpeakerRole;
  sessionId: string | null;
}

export interface SponsorRow {
  id: string;
  nameFa: string;
  nameEn: string | null;
  logoUrl: string | null;
  website: string | null;
  tier: 'gold' | 'silver' | 'bronze' | 'partner' | 'media' | null;
}

export type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'checkbox' | 'file';
export interface FormFieldRow {
  id: string;
  labelFa: string;
  fieldType: FieldType;
  options: string[] | null;
  isRequired: boolean;
}

export type RegStatus = 'pending_payment' | 'confirmed' | 'waitlisted' | 'cancelled';

export interface EventDetail extends EventCard {
  outcomesFa: string | null;
  outcomesEn?: string | null;
  descriptionFa: string | null;
  descriptionEn?: string | null;
  onlineLink: string | null;
  submissionsCloseAt: string | null;
  minTeamSize: number | null;
  maxTeamSize: number | null;
  certificateMinAttendance: number | null;
  sessions: EventSessionRow[];
  speakers: EventSpeakerRow[];
  sponsors: SponsorRow[];
  formFields: FormFieldRow[];
  myRegistration: { id: string; status: RegStatus; holdExpiresAt: string | null; amount: string; teamId: string | null } | null;
  /** news posts whose "related event" is this one, newest first */
  posts: PostListItem[];
  /** its published photo albums */
  albums: Omit<AlbumCard, 'event'>[];
}

export interface Leaderboard {
  rounds: { roundNo: number; roundLabelFa: string | null }[];
  rows: {
    rank: number | null;
    key: string;
    teamId: string | null;
    name: string;
    total: number;
    bestTimeMs: number | null;
    rounds: Record<string, number>;
    disqualified: boolean;
  }[];
}

/** GET /me/registrations */
export interface MyRegistration {
  id: string;
  status: RegStatus;
  amount: string;
  holdExpiresAt: string | null;
  checkinCode: string | null;
  createdAt: string;
  event: {
    id: string;
    slug: string;
    titleFa: string;
    coverUrl: string | null;
    startsAt: string;
    endsAt: string;
    /** a series waiting for dates: not over yet */
    seriesOpen: boolean;
    /** archived by the branch: its page is gone, the ticket stays here */
    archivedAt: string | null;
    venueFa: string | null;
    isOnline: boolean;
    onlineLink: string | null;
    status: string;
    hasCertificate: boolean;
  };
  team: { id: string; name: string; isLeader: boolean; inviteCode: string | null } | null;
  payment: { id: string; status: 'pending' | 'paid' | 'failed' | 'refunded'; refId: string | null; paidAt: string | null } | null;
  discountCode: { code: string } | null;
}

export interface Quote {
  price: string;
  memberPrice: string | null;
  isMember: boolean;
  /** the member's tier discount, taken off the member price (null: none applies) */
  tier?: TierOff | null;
  base: string;
  discount: { code: string; off: string } | null;
  amount: string;
}

/* ------------------------------------------------------------------ home page */

export type Settings = Record<string, { fa: string | null; en: string | null }>;

export interface Achievement {
  id: string;
  titleFa: string;
  titleEn?: string | null;
  competitionName: string | null;
  rankLabelFa: string | null;
  rankLabelEn?: string | null;
  descriptionFa?: string | null;
  descriptionEn?: string | null;
  people?: string | null;
  isFeatured?: boolean;
  achievedAt: string | null;
  imageUrl: string | null;
}

export interface Banner {
  id: string;
  kind: 'deadline' | 'live' | 'release';
  tagFa: string | null;
  tagEn?: string | null;
  titleFa: string;
  titleEn?: string | null;
  bodyFa: string | null;
  bodyEn?: string | null;
  imageUrl: string | null;
  buttonLabelFa: string | null;
  buttonLabelEn?: string | null;
  linkUrl: string | null;
  secondaryLabelFa: string | null;
  secondaryLabelEn?: string | null;
  secondaryUrl: string | null;
  showUntil: string | null;
  countdownTo: string | null;
  countdownLabelFa: string | null;
  countdownLabelEn?: string | null;
  updatedAt?: string;
}

export interface CourseCard {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  summaryFa: string | null;
  summaryEn?: string | null;
  coverUrl: string | null;
  level: 'beginner' | 'intermediate' | 'advanced' | null;
  price: string;
  listPrice: string | null;
  memberPrice: string | null;
  hasCertificate: boolean;
  instructors: { id: string; fullNameFa: string; fullNameEn?: string | null }[];
  lessons?: number;
  seconds?: number;
}

export interface ElectionCard {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  seats: number;
  maxChoices: number;
  membersOnly: boolean;
  candidacyOpensAt: string | null;
  candidacyClosesAt: string | null;
  votingStartsAt: string;
  votingEndsAt: string;
  resultsPublishedAt: string | null;
  phase: 'draft' | 'upcoming' | 'candidacy' | 'voting' | 'closed' | 'published';
}

export interface PostCard {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  summaryFa: string | null;
  summaryEn?: string | null;
  coverUrl: string | null;
  publishedAt: string | null;
  isFeatured: boolean;
  readingMinutes: number | null;
  category: { slug: string; nameFa: string; nameEn?: string | null } | null;
}

export interface Publication {
  id: string;
  slug: string;
  pubType: 'magazine' | 'podcast';
  nameFa: string;
  nameEn?: string | null;
  descriptionFa: string | null;
  coverUrl: string | null;
  itemCount?: number;
}
export interface Issue {
  id: string;
  slug: string;
  issueNumber: number;
  titleFa: string;
  titleEn?: string | null;
  descriptionFa: string | null;
  descriptionEn?: string | null;
  coverUrl: string | null;
  pageCount: number | null;
  pdfUrl: string | null;
  publishedAt: string | null;
}
export interface Episode {
  id: string;
  slug: string;
  episodeNumber: number;
  titleFa: string;
  titleEn?: string | null;
  descriptionFa: string | null;
  descriptionEn?: string | null;
  coverUrl: string | null;
  audioUrl: string;
  durationSeconds: number | null;
  guests: string | null;
  publishedAt: string | null;
}

export interface TeamMember {
  id: string;
  fullNameFa: string;
  fullNameEn?: string | null;
  positionFa: string;
  positionEn?: string | null;
  committeeFa: string | null;
  committeeEn?: string | null;
  bioFa?: string | null;
  bioEn?: string | null;
  photoUrl: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
}

/** A section of the team page (GET /team), in order, with its members. Sections with nobody in them aren't sent. */
export interface TeamGroup {
  id: string;
  /** its anchor on /about (#council) */
  slug: string;
  nameFa: string;
  nameEn: string | null;
  introFa: string | null;
  introEn: string | null;
  /** a link beside the heading: both or neither */
  linkLabelFa: string | null;
  linkLabelEn: string | null;
  linkUrl: string | null;
  /** its members appear in the home page's team section */
  onHome: boolean;
  /** smaller cards, more per row */
  compact: boolean;
  members: TeamMember[];
}

export interface UsefulLink {
  id: string;
  titleFa: string;
  titleEn?: string | null;
  url: string;
  linkGroup: string | null;
}

export interface Certificate {
  code: string;
  valid: boolean;
  certType: string;
  /** a certificate from before the site may carry only one of the two names, and only one of the two titles */
  recipientNameFa: string | null;
  recipientNameEn: string | null;
  titleFa: string | null;
  titleEn: string | null;
  scorePercent: number | null;
  issuedAt: string;
  revokedAt: string | null;
  pdfUrl: string | null;
}

/* ------------------------------------------------------------------ courses */

export interface CourseInstructor {
  id: string;
  fullNameFa: string;
  fullNameEn: string | null;
  photoUrl: string | null;
  headlineFa: string | null;
}

/** GET /courses item */
export interface CourseListItem {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  summaryFa: string | null;
  coverUrl: string | null;
  level: 'beginner' | 'intermediate' | 'advanced' | null;
  contentLang: 'fa' | 'en';
  price: string;
  listPrice: string | null;
  memberPrice: string | null;
  hasCertificate: boolean;
  isFeatured: boolean;
  publishedAt: string | null;
  instructors: CourseInstructor[];
  lessons: number;
  seconds: number;
  students: number;
  /** announced, not published yet: page and syllabus, «خبرم کن», nothing to buy */
  comingSoon: boolean;
  delivery: CourseDelivery;
  /** a course still to come that can be bought already (an admin's choice) */
  presale: boolean;
  /** the day it's promised for, while it's still to come */
  startsOn: string | null;
}

export type CourseDelivery = 'video' | 'in_person';

export interface CourseDetail extends CourseListItem {
  descriptionFa: string | null;
  prerequisitesFa: string | null;
  outcomesFa: string | null;
  sections: { id: string; titleFa: string; lessons: { id: string; titleFa: string; durationSeconds: number | null; isFreePreview: boolean }[] }[];
  exam: { passingScore: number; timeLimitMinutes: number | null; maxAttempts: number; questions: number } | null;
  myEnrollment: {
    id: string;
    status: 'active' | 'pending_payment' | 'refunded' | 'cancelled';
    completedAt: string | null;
    /** a pre-sale's buyer asked for their money back */
    refundRequestedAt: string | null;
  } | null;
}

/** GET /me/courses item */
export interface MyCourse {
  id: string;
  status: 'active' | 'pending_payment';
  amount: string;
  enrolledAt: string;
  completedAt: string | null;
  videosCompletedAt: string | null;
  /** a pre-sale's buyer asked for their money back */
  refundRequestedAt: string | null;
  /** startsOn: the day a pre-sold course is promised for (it isn't published yet when status isn't published/archived) */
  course: { id: string; slug: string; titleFa: string; coverUrl: string | null; status: string; hasCertificate: boolean; startsOn: string | null };
  payment: { id: string; status: string; refId: string | null; paidAt: string | null } | null;
  lessonsDone: number;
  lessonsTotal: number;
  progressPercent: number;
  nextLesson: { id: string; titleFa: string } | null;
  exam: { passed: boolean; open: boolean; attemptsLeft: number; maxAttempts: number } | null;
  certificate: { code: string } | null;
}

export interface LessonProgress {
  lessonId: string;
  lastPositionSeconds: number;
  watchedSeconds: number;
  completedAt: string | null;
}

export interface ExamAttemptRow {
  id: string;
  attemptNumber: number;
  startedAt: string;
  deadlineAt: string | null;
  submittedAt: string | null;
  scorePercent: number | null;
  passed: boolean | null;
}

/** GET /me/courses/:slug (the player page) */
export interface LearnData {
  enrollment: { id: string; enrolledAt: string; videosCompletedAt: string | null; completedAt: string | null };
  course: { id: string; slug: string; titleFa: string; coverUrl: string | null; hasCertificate: boolean };
  sections: {
    id: string;
    titleFa: string;
    lessons: {
      id: string;
      titleFa: string;
      descriptionFa: string | null;
      durationSeconds: number | null;
      lessonAttachments: { id: string; title: string; sizeBytes: string | null }[];
      progress: LessonProgress | null;
    }[];
  }[];
  exam: {
    id: string;
    titleFa: string;
    instructionsFa: string | null;
    passingScore: number;
    timeLimitMinutes: number | null;
    maxAttempts: number;
    attempts: ExamAttemptRow[];
    attemptsLeft: number;
    canStart: boolean;
  } | null;
  certificate: { code: string; pdfUrl: string | null; scorePercent: number | null } | null;
}

export interface Playback {
  kind: 'mp4' | 'hls' | 'player';
  url: string;
  expiresAt: string;
  durationSeconds: number | null;
  resumeAt: number;
  /** a signed-in viewer's playback: its id goes with the heartbeat, its code is printed in the watermark */
  session: { id: string; code: string } | null;
  watermark: { name: string; phone: string } | null;
}

export interface ExamAttempt {
  id: string;
  attemptNumber: number;
  startedAt: string;
  deadlineAt: string | null;
  submittedAt: string | null;
  scorePercent: number | null;
  passed: boolean | null;
  passingScore: number;
  /** The answer key is shown only once the exam is over for this student (passed, or no attempts left). */
  reviewAvailable?: boolean;
  questions: {
    id: string;
    bodyFa: string;
    imageUrl: string | null;
    points: number;
    selected: string | null;
    options: { id: string; bodyFa: string; isCorrect?: boolean }[];
    explanationFa?: string | null;
  }[];
}

/* ------------------------------------------------------------------ posts */

export interface PostCategory {
  id: string;
  postType: 'news' | 'blog';
  slug: string;
  nameFa: string;
  postCount: number;
}

export interface PostListItem extends PostCard {
  postType: 'news' | 'blog';
  author: { id: string; firstNameFa: string; lastNameFa: string; avatarUrl: string | null } | null;
  tags: { slug: string; nameFa: string }[];
  viewCount: number;
}

export interface PostDetail extends PostListItem {
  bodyFa: string;
  bodyEn?: string | null;
  updatedAt: string;
  related: PostListItem[];
}

/* ------------------------------------------------------------------ gallery */

export interface AlbumCard {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  coverUrl: string | null;
  takenAt: string | null;
  photoCount: number;
  videoCount: number;
  event: { slug: string; titleFa: string } | null;
}

/** An item of an album: a photo, an MP4 of ours, or a video on Aparat. A video's poster (if any) is urlMedium / urlThumb. */
export interface Photo {
  id: string;
  mediaType: 'photo' | 'video' | 'aparat';
  /** a photo's full-size file (null for a video) */
  urlOriginal: string | null;
  urlMedium: string | null;
  urlThumb: string | null;
  width: number | null;
  height: number | null;
  /** 'video': the MP4 */
  videoUrl: string | null;
  /** 'aparat': its id (aparat.com/v/<hash>) */
  aparatHash: string | null;
  durationSeconds: number | null;
  captionFa: string | null;
  captionEn?: string | null;
}

export interface AlbumDetail {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  coverUrl: string | null;
  takenAt: string | null;
  event: { slug: string; titleFa: string } | null;
  photos: Photo[];
}

/* ------------------------------------------------------------------ publications */

export type PublicationLinks = Partial<Record<'castbox' | 'spotify' | 'apple' | 'telegram' | 'instagram' | 'youtube' | 'aparat' | 'website', string>>;

export interface PublicationFull extends Publication {
  externalLinks: PublicationLinks;
}

export interface IssueFull extends Issue {
  downloadCount: number;
}

export interface EpisodeFull extends Episode {
  isSpecial: boolean;
  playCount: number;
}

export interface PublicationDetail extends PublicationFull {
  items: (IssueFull | EpisodeFull)[];
}

export interface IssueDetail extends IssueFull {
  publication: { slug: string; nameFa: string };
  prev: { slug: string; issueNumber: number; titleFa: string } | null;
  next: { slug: string; issueNumber: number; titleFa: string } | null;
  /** articles sent in by users and accepted for this issue */
  articles?: { id: string; titleFa: string; authors: string }[];
}

export interface EpisodeDetail extends EpisodeFull {
  publication: { slug: string; nameFa: string; externalLinks: PublicationLinks };
}

/* ------------------------------------------------------------------ elections */

export interface Candidate {
  id: string;
  fullNameFa: string;
  photoUrl: string | null;
  major: string | null;
  entryYear: number | null;
  statementFa: string | null;
  isElected: boolean;
}

export interface ElectionDetail extends ElectionCard {
  descriptionFa: string | null;
  termNumber: number | null;
  candidates?: Candidate[];
  results: { voters: number; rows: { id: string; fullNameFa: string; photoUrl: string | null; isElected: boolean; votes: number }[] } | null;
  me: { eligible: boolean; member: boolean; hasVoted: boolean; canVote: boolean; candidacy: { id: string; status: string } | null; canApply: boolean } | null;
  /** who may vote (set per election by an admin); faculty, major and entry year are those fixed at membership approval */
  voters: {
    membersOnly: boolean;
    faculties: { id: string; nameFa: string; nameEn: string | null }[];
    majors: { id: string; nameFa: string; nameEn: string | null }[];
    entryYearMin: number | null;
    entryYearMax: number | null;
  };
}

/* ------------------------------------------------------------------ membership */

export interface MyMembership {
  id: string;
  status: 'pending' | 'awaiting_payment' | 'approved' | 'rejected' | 'cancelled';
  ieeeMemberNumber: string | null;
  applicantNote: string | null;
  interests: string[];
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  termsAcceptedAt: string | null;
  /** the one-time fee (rials) and the charity's percent, fixed when the request was approved; null = no fee */
  fee: string | null;
  charityPercent: number | null;
  paidAt: string | null;
  cardIssuedAt: string | null;
  payment: { id: string; status: string; refId: string | null } | null;
  /** members: their tier, whether they're a graduate (master's/PhD), and the discount that applies (the larger) */
  tier: Tier | null;
  graduate: boolean;
  discount: { kind: TierKind; percent: number } | null;
}

/** GET /membership/terms: the one-time fee now (rials; '0' = free) and the charity's share of it. */
export interface MembershipTerms {
  fee: string;
  charityPercent: number;
  charityName: string | null;
}

/* ------------------------------------------------------------------ search */

export interface SearchResult {
  q: string;
  courses: { slug: string; titleFa: string; coverUrl: string | null; level: string | null }[];
  events: { slug: string; eventType: string; titleFa: string; coverUrl: string | null; startsAt: string }[];
  posts: { slug: string; postType: 'news' | 'blog'; titleFa: string; coverUrl: string | null; publishedAt: string | null }[];
  issues: { slug: string; issueNumber: number; titleFa: string; coverUrl: string | null; publication: { slug: string; nameFa: string } }[];
  episodes: { slug: string; episodeNumber: number; titleFa: string; coverUrl: string | null; publication: { slug: string; nameFa: string } }[];
  albums: { slug: string; titleFa: string; coverUrl: string | null; takenAt: string | null }[];
}

/* ------------------------------------------------------------------ articles for the publication */

export type ArticleStatus = 'received' | 'reviewing' | 'revision' | 'accepted' | 'rejected' | 'withdrawn';
export const ARTICLE_LABEL: Record<ArticleStatus, string> = {
  received: 'دریافت شد',
  reviewing: 'در حال داوری',
  revision: 'نیازمند اصلاح',
  accepted: 'پذیرفته شد',
  rejected: 'پذیرفته نشد',
  withdrawn: 'انصراف',
};
export const ARTICLE_TONE: Record<ArticleStatus, 'brand' | 'copper' | 'ok' | 'danger' | 'muted'> = {
  received: 'brand',
  reviewing: 'copper',
  revision: 'copper',
  accepted: 'ok',
  rejected: 'danger',
  withdrawn: 'muted',
};

/** GET /me/articles */
export interface MyArticle {
  id: string;
  titleFa: string;
  authors: string;
  abstractFa: string;
  keywords: string | null;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  status: ArticleStatus;
  editorNote: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  issue: { slug: string; issueNumber: number; titleFa: string; publication: { slug: string; nameFa: string } } | null;
}

/** GET /speakers/:id: a speaker or instructor, with the courses they teach and the events they spoke at. */
export interface SpeakerPage {
  id: string;
  fullNameFa: string;
  fullNameEn: string | null;
  headlineFa: string | null;
  headlineEn: string | null;
  bioFa: string | null;
  bioEn: string | null;
  photoUrl: string | null;
  linkedinUrl: string | null;
  courses: {
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string | null;
    summaryFa: string | null;
    coverUrl: string | null;
    level: string | null;
    delivery: string;
    hasCertificate: boolean;
  }[];
  events: {
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string | null;
    eventType: EventType;
    startsAt: string;
    coverUrl: string | null;
    isOnline: boolean;
    venueFa: string | null;
    status: string;
    roles: SpeakerRole[];
  }[];
}

export type FaqPage = 'about' | 'courses' | 'events';
export interface FaqItem {
  id: string;
  questionFa: string;
  answerFa: string;
  questionEn: string | null;
  answerEn: string | null;
}
