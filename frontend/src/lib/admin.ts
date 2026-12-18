/** The admin panel (/admin): who may open it, its menu, and labels shared by its pages. */
import type { IconName } from '@/components/ui/Icon';
import type { Me, MembershipStatus } from './types';

/** Mirrors the backend's ADMIN_PERMISSIONS (admin/dashboard.controller.ts): the instructor-only ones open /teach instead. */
export const ADMIN_PERMS = [
  'members.view',
  'members.review',
  'users.manage_roles',
  'events.manage',
  'events.manage_own',
  'events.checkin',
  'courses.manage',
  'courses.publish',
  'content.manage',
  'articles.review',
  'elections.manage',
  'certificates.issue',
  'certificates.revoke',
  'payments.view',
  'payments.refund',
  'payouts.manage',
  'discounts.manage',
  'messages.manage',
  'settings.manage',
  'security.view',
  'security.manage',
];

type U = Pick<Me, 'permissions' | 'roles'> | null | undefined;
export const isSuper = (u: U) => !!u && u.roles.includes('super_admin');
/** True when the user has at least one of the permissions. */
export const has = (u: U, ...perms: string[]) => !!u && (isSuper(u) || perms.some((p) => u.permissions.includes(p)));
export const isAdmin = (u: U) => has(u, ...ADMIN_PERMS);

/** courses: in review + pre-sales past their day; refunds: pre-sale buyers waiting for their money */
export type BadgeKey = 'memberships' | 'messages' | 'courses' | 'refunds' | 'articles';
export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  perms: string[];
  badge?: BadgeKey;
}

/** The sidebar. Each section appears only for people whose permissions cover it. */
export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'پیشخوان', icon: 'grid', perms: ADMIN_PERMS },
  { href: '/admin/members', label: 'درخواست‌های عضویت', icon: 'users', perms: ['members.view', 'members.review'], badge: 'memberships' },
  { href: '/admin/cards', label: 'کارت‌های عضویت', icon: 'card', perms: ['members.view', 'members.review'] },
  { href: '/admin/events', label: 'رویدادها', icon: 'ticket', perms: ['events.manage', 'events.manage_own'] },
  { href: '/admin/courses', label: 'دوره‌ها', icon: 'book', perms: ['courses.manage'], badge: 'courses' },
  { href: '/admin/payments', label: 'پرداخت‌ها', icon: 'card', perms: ['payments.view'], badge: 'refunds' },
  { href: '/admin/payouts', label: 'تسویهٔ مدرس‌ها', icon: 'download', perms: ['payouts.manage'] },
  { href: '/admin/discounts', label: 'کدهای تخفیف', icon: 'ticketIn', perms: ['discounts.manage'] },
  { href: '/admin/posts', label: 'اخبار و وبلاگ', icon: 'newspaper', perms: ['content.manage'] },
  { href: '/admin/publications', label: 'نشریه و پادکست', icon: 'mic', perms: ['content.manage'] },
  { href: '/admin/articles', label: 'مقاله‌های ارسالی', icon: 'file', perms: ['articles.review'], badge: 'articles' },
  { href: '/admin/gallery', label: 'گالری', icon: 'image', perms: ['content.manage'] },
  { href: '/admin/site', label: 'صفحه‌های سایت', icon: 'layers', perms: ['content.manage'] },
  { href: '/admin/elections', label: 'انتخابات', icon: 'vote', perms: ['elections.manage'] },
  { href: '/admin/certificates', label: 'گواهی‌ها', icon: 'award', perms: ['certificates.issue', 'certificates.revoke'] },
  { href: '/admin/messages', label: 'پیام‌ها', icon: 'mail', perms: ['messages.manage'], badge: 'messages' },
  { href: '/admin/users', label: 'کاربران و نقش‌ها', icon: 'user', perms: ['members.view', 'users.manage_roles'] },
  { href: '/admin/settings', label: 'تنظیمات سایت', icon: 'settings', perms: ['settings.manage'] },
  { href: '/admin/security', label: 'امنیت و گزارش‌ها', icon: 'shield', perms: ['security.view', 'settings.manage'] },
];

export const adminActive = (pathname: string, href: string) => (href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`));

export const MEMBERSHIP_TONE: Record<MembershipStatus, 'copper' | 'ok' | 'danger'> = {
  pending: 'copper',
  awaiting_payment: 'copper',
  approved: 'ok',
  rejected: 'danger',
  cancelled: 'danger',
};

/** Short membership labels for tables (MEMBERSHIP_LABEL in lib/types is the member-facing sentence). */
export const MEMBERSHIP_SHORT: Record<MembershipStatus, string> = {
  pending: 'در انتظار',
  awaiting_payment: 'منتظر پرداخت',
  approved: 'تأییدشده',
  rejected: 'ردشده',
  cancelled: 'لغوشده',
};

/** A CSV that Excel opens with Persian intact (UTF-8 with a BOM). */
/**
 * One CSV cell. A value starting with = + - @ (or a tab / line break, which Excel skips before reading one) would
 * run as a formula when the file is opened, so it gets a leading ' (OWASP "CSV injection").
 */
export function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60) || 'export'}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** What the recent-activity list says for each audit action (others fall back to a generic line). */
export const AUDIT_LABEL: Record<string, string> = {
  'membership.apply': 'درخواست عضویت داد',
  'membership.reapply': 'دوباره درخواست عضویت داد',
  'membership.approve': 'یک درخواست عضویت رو تأیید کرد',
  'membership.reject': 'یک درخواست عضویت رو رد کرد',
  'user.register': 'ثبت‌نام کرد',
  'user.password_change': 'رمز عبورش رو عوض کرد',
  'user.password_reset': 'رمز عبورش رو بازیابی کرد',
  'user.email_verified': 'ایمیلش رو تأیید کرد',
  'user.phone_change': 'شمارهٔ موبایلش رو عوض کرد',
  'user.activate': 'یک حساب رو فعال کرد',
  'user.deactivate': 'یک حساب رو غیرفعال کرد',
  'speaker.update_own': 'پروفایل مدرسیش رو ویرایش کرد',
  'payout_info.update': 'حساب تسویه‌ش رو عوض کرد',
  'payout_info.view': 'حساب تسویهٔ یک مدرس رو دید',
  'album.published': 'یک آلبوم رو منتشر کرد',
  'role.grant': 'به یک کاربر نقش داد',
  'role.revoke': 'نقش یک کاربر رو گرفت',
  'role.create': 'نقش تازه ساخت',
  'role.update': 'یک نقش رو ویرایش کرد',
  'role.delete': 'یک نقش رو حذف کرد',
  'role.set_permissions': 'دسترسی‌های یک نقش رو عوض کرد',
  'invite.create': 'دعوت‌نامه فرستاد',
  'invite.accept': 'دعوت‌نامه رو پذیرفت',
  'invite.cancel': 'یک دعوت‌نامه رو لغو کرد',
  'event.create': 'رویداد تازه ساخت',
  'event.update': 'یک رویداد رو ویرایش کرد',
  'event.scores': 'امتیازهای مسابقه رو ثبت کرد',
  'event.staff': 'نیروهای یک رویداد رو تغییر داد',
  'event.published': 'یک رویداد رو منتشر کرد',
  'event.draft': 'یک رویداد رو به پیش‌نویس برگردوند',
  'event.cancelled': 'یک رویداد رو لغو کرد',
  'registration.confirmed': 'یک ثبت‌نام رو دستی قطعی کرد',
  'registration.cancelled': 'یک ثبت‌نام رو لغو کرد',
  'attendance.mark': 'حضور یک نفر رو دستی ثبت کرد',
  'attendance.unmark': 'حضور یک نفر رو برداشت',
  'submission.accepted': 'یک اثر رو پذیرفت',
  'submission.rejected': 'یک اثر رو رد کرد',
  'course.create': 'دورهٔ تازه ساخت',
  'course.update': 'یک دوره رو ویرایش کرد',
  'course.submit': 'یک دوره رو برای بررسی فرستاد',
  'course.archive': 'یک دوره رو بایگانی کرد',
  'course.announce': 'یک دوره رو «به‌زودی» توی سایت گذاشت',
  'course.unannounce': 'یک دورهٔ «به‌زودی» رو از سایت برداشت',
  'course.presale': 'پیش‌فروش یک دوره رو تنظیم کرد',
  'course.presale_off': 'پیش‌فروش یک دوره رو خاموش کرد',
  'enrollment.refund_request': 'برای یک پیش‌خرید درخواست بازپرداخت داد',
  'enrollment.refund_request_cancel': 'درخواست بازپرداخت پیش‌خرید رو پس گرفت',
  'course.unarchive': 'یک دوره رو از بایگانی درآورد',
  'course.instructors': 'مدرس‌های یک دوره رو تغییر داد',
  'course.approve': 'یک دوره رو تأیید و منتشر کرد',
  'course.request_changes': 'برای یک دوره درخواست اصلاح فرستاد',
  'exam.save': 'آزمون یک دوره رو ویرایش کرد',
  'post.create': 'مطلب تازه نوشت',
  'post.update': 'یک مطلب رو ویرایش کرد',
  'post.delete': 'یک مطلب رو حذف کرد',
  'post_category.delete': 'یک دسته‌بندی مطالب رو حذف کرد',
  'publication.create': 'نشریه یا پادکست تازه ساخت',
  'publication.update': 'مشخصات یک نشریه یا پادکست رو ویرایش کرد',
  'publication.delete': 'یک نشریه یا پادکست رو حذف کرد',
  'issue.create': 'شمارهٔ تازهٔ نشریه رو اضافه کرد',
  'issue.published': 'یک شمارهٔ نشریه رو منتشر کرد',
  'issue.draft': 'یک شمارهٔ نشریه رو به پیش‌نویس برگردوند',
  'issue.delete': 'یک شمارهٔ نشریه رو حذف کرد',
  'episode.create': 'قسمت تازهٔ پادکست رو اضافه کرد',
  'episode.published': 'یک قسمت پادکست رو منتشر کرد',
  'episode.draft': 'یک قسمت پادکست رو به پیش‌نویس برگردوند',
  'episode.delete': 'یک قسمت پادکست رو حذف کرد',
  'album.create': 'آلبوم تازه ساخت',
  'album.upload': 'عکس به گالری اضافه کرد',
  'album.draft': 'یک آلبوم رو به پیش‌نویس برگردوند',
  'album.delete': 'یک آلبوم رو حذف کرد',
  'team.create': 'عضو تازه به شورا یا دبیرخانه اضافه کرد',
  'team.update': 'مشخصات یک عضو شورا یا دبیرخانه رو ویرایش کرد',
  'team.delete': 'یک عضو رو از شورا یا دبیرخانه برداشت',
  'achievement.create': 'افتخار تازه ثبت کرد',
  'achievement.update': 'یک افتخار رو ویرایش کرد',
  'achievement.delete': 'یک افتخار رو حذف کرد',
  'sponsor.create': 'حامی تازه اضافه کرد',
  'sponsor.update': 'یک حامی رو ویرایش کرد',
  'sponsor.delete': 'یک حامی رو حذف کرد',
  'speaker.create': 'سخنران تازه اضافه کرد',
  'banner.create': 'بنر تازه ساخت',
  'banner.update': 'یک بنر رو ویرایش کرد',
  'banner.delete': 'یک بنر رو حذف کرد',
  'election.create': 'انتخابات تازه ساخت',
  'election.update': 'تنظیمات یک انتخابات رو ویرایش کرد',
  'election.open': 'انتخابات رو روی سایت باز کرد',
  'election.close': 'رأی‌گیری رو زودتر بست',
  'election.delete': 'پیش‌نویس یک انتخابات رو حذف کرد',
  'election.publish': 'نتایج انتخابات رو منتشر کرد',
  'candidate.approved': 'یک نامزد انتخابات رو تأیید کرد',
  'candidate.rejected': 'یک نامزد انتخابات رو رد کرد',
  'certificate.issue_event': 'گواهی‌های یک رویداد رو صادر کرد',
  'certificate.legacy': 'گواهی قدیمی ثبت کرد',
  'certificate.revoke': 'یک گواهی رو باطل کرد',
  'payment.paid': 'پرداخت کرد',
  'payment.refund': 'یک پرداخت رو برگشت زد',
  'enrollment.refund': 'هزینهٔ یک دوره رو برگشت زد',
  'payout.create': 'تسویهٔ مدرس ثبت کرد',
  'payout.paid': 'واریز تسویهٔ مدرس رو ثبت کرد',
  'payout.cancel': 'یک پیش‌نویس تسویه رو لغو کرد',
  'discount.create': 'کد تخفیف ساخت',
  'discount.update': 'یک کد تخفیف رو ویرایش کرد',
  'settings.update': 'تنظیمات سایت رو تغییر داد',
  'settings.delete': 'یک تنظیم سایت رو پاک کرد',
  'message.update': 'به یک پیام رسیدگی کرد',
  'certificate.issue_one': 'برای یک نفر دستی گواهی صادر کرد',
  'registration.cancel_refund': 'یک ثبت‌نام رو لغو کرد و پولش رو برگردوند',
  'link.create': 'لینک مفید تازه اضافه کرد',
  'link.update': 'یک لینک مفید رو ویرایش کرد',
  'link.delete': 'یک لینک مفید رو حذف کرد',
  'security.unlock': 'قفل یک حساب یا IP رو باز کرد',
  'playback.lookup': 'صاحب یک کد واترمارک ویدیو رو پیدا کرد',
  'playback.revoke': 'پخش‌های باز یک حساب رو قطع کرد',
  'playback.block': 'دسترسی ویدیوی یک حساب رو بست',
  'playback.unblock': 'دسترسی ویدیوی یک حساب رو باز کرد',
  'reference.create': 'یک مورد به داده‌های پایه اضافه کرد',
  'reference.delete': 'یک مورد رو از داده‌های پایه حذف کرد',
  'reference.faculty_majors': 'رشته‌های یک دانشکده رو تغییر داد',
};
export const AUDIT_ICON = (action: string): IconName =>
  action.startsWith('membership') || action.startsWith('user')
    ? 'users'
    : action.startsWith('role') || action.startsWith('invite')
      ? 'shield'
      : action.startsWith('event') || action.startsWith('registration') || action.startsWith('attendance') || action.startsWith('submission')
        ? 'ticket'
        : action.startsWith('course') || action.startsWith('exam') || action.startsWith('playback')
          ? 'book'
          : action.startsWith('certificate')
            ? 'award'
            : action.startsWith('payment') || action.startsWith('payout') || action.startsWith('discount') || action.startsWith('enrollment')
              ? 'card'
              : action.startsWith('message')
                ? 'mail'
                : action.startsWith('settings') || action.startsWith('link') || action.startsWith('reference')
                  ? 'settings'
                  : action.startsWith('security')
                    ? 'lock'
                    : action.startsWith('election') || action.startsWith('candidate')
                      ? 'vote'
                      : action.startsWith('album')
                        ? 'image'
                        : action.startsWith('issue') || action.startsWith('episode') || action.startsWith('publication')
                          ? 'mic'
                          : action.startsWith('team') ||
                              action.startsWith('achievement') ||
                              action.startsWith('sponsor') ||
                              action.startsWith('banner') ||
                              action.startsWith('speaker')
                            ? 'layers'
                            : 'newspaper';

/**
 * The same thing done several times in a row (one person adding nine photos) as one row with a count: the activity
 * feed shows what happened, not each click. Rows are newest first; a run keeps its newest row.
 */
export function collapseRuns<T extends { action: string; actor: { firstNameFa: string; lastNameFa: string } | null }>(rows: T[]): (T & { times: number })[] {
  const who = (r: T) => (r.actor ? `${r.actor.firstNameFa} ${r.actor.lastNameFa}` : '');
  const out: (T & { times: number })[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && last.action === r.action && who(last) === who(r)) last.times++;
    else out.push({ ...r, times: 1 });
  }
  return out;
}
