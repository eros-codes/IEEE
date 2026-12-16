/**
 * Each response type the pages declare, held to what its route really returns (api-responses.gen.ts).
 * Nothing here runs: it is checked by `tsc`. `Fits<R, T>` fails when route R stops giving what type T promises —
 * a field the page reads was renamed, removed, made nullable or changed type on the API.
 *
 * A new page type for an API response: add a line here. A route that changed on purpose: change the page type,
 * then `npm run api:contract` and `npm run typecheck`.
 */
import type { Res, Route } from './api-contract';
import type { MembershipReport } from '@/components/admin/MembershipFees';
import type { AdminEvent, AdminRegistration, Attendance } from './admin-events';
import type { AdminAlbum, AdminCategory, AdminElection, AdminPublication, ElectionResults } from './admin-content';
import type { AdminCourse, AdminExam, Earnings, Teaching, WaitlistEntry } from './teaching';
import type { AuthSessionRow, OtpShape, Profile, Session, VerifyOtpResult } from './types';
import type {
  Achievement,
  AlbumCard,
  AlbumDetail,
  Banner,
  Certificate,
  CourseCard,
  CourseDetail,
  CourseListItem,
  ElectionCard,
  ElectionDetail,
  EpisodeDetail,
  EventCard,
  EventDetail,
  ExamAttempt,
  IssueDetail,
  MembershipTerms,
  MyArticle,
  LearnData,
  Leaderboard,
  MyCourse,
  MyMembership,
  MyRegistration,
  Paged,
  Playback,
  PostCard,
  PostCategory,
  PostDetail,
  PostListItem,
  Publication,
  PublicationDetail,
  PublicationFull,
  Quote,
  SearchResult,
  Settings,
  SponsorRow,
  TeamGroup,
  UsefulLink,
} from './content-types';
import type { Listing } from '@/app/sitemap';
import type { MyCertificate } from '@/components/account/MyCertificates';
import type { Badges } from '@/components/admin/AdminShell';
import type { Code, Targets } from '@/components/admin/Discounts';
import type { Data as DashboardData } from '@/components/admin/Dashboard';
import type { Page as MembershipsPage, UserDetail } from '@/components/admin/Members';
import type { Perm } from '@/components/admin/Roles';
import type { Detail as AdminUserDetail, Page as UsersPage, RoleRow } from '@/components/admin/Users';
import type { Page as InvitesPage } from '@/components/admin/Invites';
import type { Page as CertificatesPage, Stats as CertificateStats } from '@/components/admin/certificates/Certificates';
import type { Page as CoursesPage } from '@/components/admin/courses/CoursesList';
import type { Stats as CourseStats } from '@/components/admin/courses/CoursePage';
import type { CheckinResult } from '@/components/admin/events/Attendance';
import type { Page as AdminEventsPage } from '@/components/admin/events/EventsList';
import type { Page as RegistrationsPage } from '@/components/admin/events/Registrations';
import type { Page as AlbumsPage } from '@/components/admin/gallery/Gallery';
import type { Detail as MessageDetail, Page as MessagesPage } from '@/components/admin/inbox/Inbox';
import type { Page as PaymentsPage } from '@/components/admin/money/Payments';
import type { Balance, Payout } from '@/components/admin/money/Payouts';
import type { Page as AdminPostsPage } from '@/components/admin/posts/PostsList';
import type { AuditRow, Facets, SecEvent, Summary } from '@/components/admin/security/Security';
import type { Stored } from '@/components/admin/settings/Settings';
import type { CourseQuote } from '@/components/courses/Checkout';
import type { ProgressResult } from '@/components/courses/VideoPlayer';
import type { Registered } from '@/components/events/RegisterModal';
import type { Submission } from '@/components/events/SubmissionCall';
import type { Preview } from '@/components/site/InviteAccept';
import type { PayoutInfo } from '@/components/teach/TeachEarnings';
import type { Speaker } from '@/components/teach/TeachProfile';
import type { Page as StudentsPage } from '@/components/teach/TeachStudents';

/**
 * The page's literal unions ('news' | 'blog') read as plain strings: those columns are VARCHAR in the database, so the
 * API's types say `string`. Their values are held by the DTO validators and the database's CHECK constraints instead.
 */
type Loose<T> = T extends string ? string : T extends boolean ? boolean : T extends readonly (infer U)[] ? Loose<U>[] : T extends object ? { [K in keyof T]: Loose<T[K]> } : T;
/** Route R's response can be read as T. */
type Fits<R extends Route, T> = [Res<R>] extends [Loose<T>] ? true : { route: R; returns: Res<R>; pageExpects: T };
type All<T extends true[]> = T;

export type Checked = All<
  [
    // ── public content (server components) ──
    Fits<'GET /api/settings', Settings>,
    Fits<'GET /api/useful-links', UsefulLink[]>,
    Fits<'GET /api/achievements', Achievement[]>,
    Fits<'GET /api/banners/current', Banner | null>,
    Fits<'GET /api/events', Paged<EventCard>>,
    Fits<'GET /api/events/{slug}', EventDetail>,
    Fits<'GET /api/events/{slug}/leaderboard', Leaderboard>,
    Fits<'GET /api/courses', Paged<CourseCard>>,
    Fits<'GET /api/courses', Paged<CourseListItem>>,
    Fits<'GET /api/courses/{slug}', CourseDetail>,
    Fits<'GET /api/elections', ElectionCard[]>,
    Fits<'GET /api/elections/{slug}', ElectionDetail>,
    Fits<'GET /api/posts', Paged<PostCard>>,
    Fits<'GET /api/posts', Paged<PostListItem>>,
    Fits<'GET /api/posts/{slug}', PostDetail>,
    Fits<'GET /api/post-categories', PostCategory[]>,
    Fits<'GET /api/publications', Publication[]>,
    Fits<'GET /api/publications', PublicationFull[]>,
    Fits<'GET /api/publications/{slug}', PublicationDetail>,
    Fits<'GET /api/issues/{slug}', IssueDetail>,
    Fits<'GET /api/episodes/{slug}', EpisodeDetail>,
    Fits<'GET /api/team', TeamGroup[]>,
    Fits<'GET /api/sponsors', SponsorRow[]>,
    Fits<'GET /api/gallery/albums', Paged<AlbumCard>>,
    Fits<'GET /api/gallery/albums/{slug}', AlbumDetail>,
    Fits<'GET /api/certificates/{code}', Certificate>,
    Fits<'GET /api/search', SearchResult>,
    Fits<'GET /api/sitemap', Listing>,
    Fits<'GET /api/invites/{token}', Preview>,

    // ── signing in ──
    Fits<'POST /api/auth/login', Session>,
    Fits<'POST /api/auth/register', Session>,
    Fits<'POST /api/auth/otp/request', OtpShape>,
    Fits<'POST /api/auth/password/reset/request', OtpShape>,
    Fits<'POST /api/auth/otp/verify', VerifyOtpResult>,
    Fits<'GET /api/auth/sessions', AuthSessionRow[]>,

    // ── a member's own pages ──
    Fits<'GET /api/me/profile', Profile>,
    Fits<'PATCH /api/me/profile', Profile>,
    Fits<'PUT /api/me/education', Profile>,
    Fits<'PUT /api/me/residence', Profile>,
    Fits<'GET /api/me/registrations', MyRegistration[]>,
    Fits<'GET /api/me/courses', MyCourse[]>,
    Fits<'GET /api/me/courses/{slug}', LearnData>,
    Fits<'GET /api/me/certificates', MyCertificate[]>,
    Fits<'GET /api/me/membership', MyMembership | null>,
    Fits<'GET /api/membership/terms', MembershipTerms>,
    Fits<'GET /api/me/articles', MyArticle[]>,
    Fits<'GET /api/me/teaching', Teaching>,
    Fits<'GET /api/me/earnings', Earnings>,
    Fits<'GET /api/me/payout-info', PayoutInfo>,
    Fits<'GET /api/me/speaker', Speaker | null>,
    Fits<'PUT /api/me/speaker', Speaker>,
    Fits<'GET /api/lessons/{id}/play', Playback>,
    Fits<'POST /api/me/lessons/{id}/progress', ProgressResult>,
    Fits<'POST /api/me/courses/{slug}/exam/attempts', ExamAttempt>,
    Fits<'POST /api/me/exam-attempts/{id}/submit', ExamAttempt>,
    Fits<'POST /api/events/{slug}/quote', Quote>,
    Fits<'POST /api/courses/{slug}/quote', CourseQuote>,
    Fits<'POST /api/events/{slug}/register', Registered>,
    Fits<'GET /api/me/submissions', Submission[]>,
    Fits<'POST /api/events/{slug}/submissions', Omit<Submission, 'event'>>,
    Fits<'PATCH /api/me/submissions/{id}', Omit<Submission, 'event'>>,

    // ── admin ──
    Fits<'GET /api/admin/badges', Badges>,
    Fits<'GET /api/admin/dashboard', DashboardData>,
    Fits<'GET /api/admin/events', AdminEventsPage>,
    Fits<'GET /api/admin/events/{id}', AdminEvent>,
    Fits<'GET /api/admin/events/{id}/registrations', RegistrationsPage>,
    Fits<'GET /api/admin/events/{id}/registrations', Paged<AdminRegistration>>,
    Fits<'GET /api/admin/events/{id}/attendance', Attendance>,
    Fits<'POST /api/checkin', CheckinResult>,
    Fits<'GET /api/admin/courses', CoursesPage>,
    Fits<'GET /api/admin/courses/{id}', AdminCourse>,
    Fits<'POST /api/admin/courses', AdminCourse>,
    Fits<'PUT /api/admin/courses/{id}/curriculum', AdminCourse>,
    Fits<'PUT /api/admin/courses/{id}/instructors', AdminCourse>,
    Fits<'GET /api/admin/courses/{id}/exam', AdminExam | null>,
    Fits<'GET /api/admin/courses/{id}/stats', CourseStats>,
    Fits<'GET /api/admin/courses/{id}/students', StudentsPage>,
    Fits<'GET /api/admin/courses/{id}/waitlist', WaitlistEntry[]>,
    Fits<'GET /api/me/courses/{slug}/waitlist', { waitlisted: boolean }>,
    Fits<'POST /api/me/courses/{slug}/waitlist', { waitlisted: boolean }>,
    Fits<'DELETE /api/me/courses/{slug}/waitlist', { waitlisted: boolean }>,
    Fits<'POST /api/me/courses/{slug}/refund-request', { refundRequested: boolean }>,
    Fits<'DELETE /api/me/courses/{slug}/refund-request', { refundRequested: boolean }>,
    Fits<'POST /api/admin/courses/{id}/presale', AdminCourse>,
    Fits<'GET /api/admin/certificates', CertificatesPage>,
    Fits<'GET /api/admin/certificates/stats', CertificateStats>,
    Fits<'GET /api/admin/users', UsersPage>,
    Fits<'GET /api/admin/users/{id}', AdminUserDetail>,
    Fits<'GET /api/admin/users/{id}', UserDetail>,
    Fits<'GET /api/admin/roles', RoleRow[]>,
    Fits<'GET /api/admin/permissions', Perm[]>,
    Fits<'GET /api/admin/memberships', MembershipsPage>,
    Fits<'GET /api/admin/invites', InvitesPage>,
    Fits<'GET /api/admin/messages', MessagesPage>,
    Fits<'GET /api/admin/messages/{id}', MessageDetail>,
    Fits<'GET /api/admin/payments', PaymentsPage>,
    Fits<'GET /api/admin/payouts', { items: Payout[] }>,
    Fits<'POST /api/admin/payouts', Pick<Payout, 'id' | 'amount'>>,
    Fits<'GET /api/admin/instructors/balances', Balance[]>,
    Fits<'GET /api/admin/discounts', Code[]>,
    Fits<'GET /api/admin/discounts/targets', Targets>,
    Fits<'GET /api/admin/posts', AdminPostsPage>,
    Fits<'GET /api/admin/post-categories', AdminCategory[]>,
    Fits<'GET /api/admin/gallery/albums', AlbumsPage>,
    Fits<'GET /api/admin/gallery/albums/{id}', AdminAlbum>,
    Fits<'GET /api/admin/publications', AdminPublication[]>,
    Fits<'GET /api/admin/elections', AdminElection[]>,
    Fits<'GET /api/admin/elections/{id}', AdminElection>,
    Fits<'GET /api/admin/memberships/report', MembershipReport>,
    Fits<'GET /api/admin/elections/{id}/results', ElectionResults>,
    Fits<'GET /api/admin/settings', Stored>,
    Fits<'GET /api/admin/audit-logs', Paged<AuditRow>>,
    Fits<'GET /api/admin/audit-logs/facets', Facets>,
    Fits<'GET /api/admin/security/events', Paged<SecEvent>>,
    Fits<'GET /api/admin/security/summary', Summary>,
  ]
>;
