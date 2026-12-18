'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { dateShort, faDigits, formatDateTime, formatJalali } from '@/lib/fa';
import { Cover } from '../../ui/Cover';
import { Pill, type Tone } from '../../ui/Pill';
import { AdminHead } from '../AdminShell';
import { useApi } from '@/lib/query';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import { Crud, type CrudConfig, type Draft, type Row } from '../crud/Crud';
import styles from '../crud/Crud.module.css';
import a from '../admin.module.css';

type R = Record<string, unknown>;
const str = (r: R, k: string) => (r[k] as string | null) ?? '';

/** Members, split by section in the sections' order; the section list comes from the sections box below. */
const teamConfig = (groups: Row[], onChanged: () => void): CrudConfig => ({
  list: '/admin/team',
  create: '/admin/team',
  item: (id) => `/admin/team/${id}`,
  reorder: '/admin/team/order',
  noun: 'عضو',
  empty: 'هنوز کسی به صفحهٔ «درباره‌ی ما» اضافه نشده.',
  groupBy: { key: 'groupId', labels: Object.fromEntries(groups.map((g) => [g.id, str(g, 'nameFa')])), order: groups.map((g) => g.id) },
  defaults: { groupId: groups[0]?.id ?? null },
  locked: groups.length ? null : 'اول یه بخش بساز',
  onChanged,
  columns: [
    {
      label: 'نام',
      render: (r) => (
        <span className={a.person}>
          <Cover src={str(r, 'photoUrl') || null} className={styles.thumb} label="" />
          <strong>{str(r, 'fullNameFa')}</strong>
        </span>
      ),
    },
    { label: 'سمت', render: (r) => str(r, 'positionFa') },
    { label: 'کمیته', render: (r) => str(r, 'committeeFa') || '—' },
    { label: 'انگلیسی', render: (r) => (r.fullNameEn ? <Pill tone="ok">دارد</Pill> : <Pill tone="muted">ندارد</Pill>) },
  ],
  fields: [
    { key: 'fullNameFa', label: 'نام و نام خانوادگی', type: 'text', required: true, max: 200 },
    { key: 'groupId', label: 'بخش', type: 'select', required: true, options: groups.map((g) => ({ value: g.id, label: str(g, 'nameFa') })) },
    { key: 'positionFa', label: 'سمت', type: 'text', required: true, max: 150, hint: 'مثلاً «رئیس» یا «دبیر کمیتهٔ آموزش»' },
    { key: 'committeeFa', label: 'کمیته', type: 'text', max: 100 },
    { key: 'photoUrl', label: 'عکس', type: 'image', hint: 'مربعی بهتره؛ گرد نمایش داده می‌شه' },
    { key: 'bioFa', label: 'معرفی کوتاه', type: 'textarea', max: 3000, hint: 'سه خط اولش روی کارت میاد؛ بقیه‌ش با «بیشتر»' },
    { key: 'email', label: 'ایمیل', type: 'email', hint: 'روی سایت نمایش داده نمی‌شه' },
    { key: 'linkedinUrl', label: 'لینکدین', type: 'url' },
    { key: 'githubUrl', label: 'گیت‌هاب', type: 'url' },
    { key: 'fullNameEn', label: 'Full name', type: 'text', en: true, max: 200 },
    { key: 'positionEn', label: 'Position', type: 'text', en: true, max: 150 },
    { key: 'committeeEn', label: 'Committee', type: 'text', en: true, max: 100 },
    { key: 'bioEn', label: 'Bio', type: 'textarea', en: true, max: 3000 },
  ],
});

/** The sections of the team page (council, secretaries, a committee…): name, anchor, heading link, where they show. */
const teamGroupsConfig = (onChanged: () => void): CrudConfig => ({
  list: '/admin/team-groups',
  create: '/admin/team-groups',
  item: (id) => `/admin/team-groups/${id}`,
  reorder: '/admin/team-groups/order',
  noun: 'بخش',
  empty: 'هنوز بخشی نیست.',
  defaults: { onHome: false, compact: false },
  onChanged,
  canDelete: (r) => {
    const n = (r._count as { teamMembers?: number } | undefined)?.teamMembers ?? 0;
    return n ? `${faDigits(n)} عضو داره؛ اول اعضاش رو به بخش دیگه‌ای ببر یا حذف کن` : true;
  },
  check: (b) => (!b.linkLabelFa !== !b.linkUrl ? 'برای لینک کنار عنوان، هم متن و هم نشانی لازمه (یا هیچ‌کدوم)' : null),
  columns: [
    { label: 'بخش', render: (r) => <strong>{str(r, 'nameFa')}</strong> },
    { label: 'نشانی', render: (r) => <span className="mono ltr">/about#{str(r, 'slug')}</span> },
    { label: 'اعضا', render: (r) => faDigits((r._count as { teamMembers?: number } | undefined)?.teamMembers ?? 0) },
    {
      label: 'نمایش',
      render: (r) => (
        <>
          {r.onHome ? <Pill tone="ok">صفحهٔ اول</Pill> : null} {r.compact ? <Pill tone="muted">کارت کوچک</Pill> : null}
        </>
      ),
    },
  ],
  fields: [
    { key: 'nameFa', label: 'عنوان', type: 'text', required: true, max: 100, hint: 'مثلاً «شورای مرکزی»، «کمیتهٔ فنی» یا «شورای ۱۴۰۳»' },
    { key: 'slug', label: 'شناسه', type: 'text', required: true, max: 60, ltr: true, hint: 'حروف کوچک انگلیسی، عدد و خط تیره؛ لینک این بخش می‌شه /about#شناسه' },
    { key: 'introFa', label: 'یک خط توضیح', type: 'textarea', max: 300, wide: true, hint: 'زیر عنوان میاد (اختیاری)' },
    { key: 'linkLabelFa', label: 'متن لینک کنار عنوان', type: 'text', max: 60, hint: 'مثلاً «انتخابات» (اختیاری)' },
    { key: 'linkUrl', label: 'نشانی لینک', type: 'text', max: 500, ltr: true, hint: 'صفحه‌ای از سایت (/elections) یا نشانی کامل با https' },
    { key: 'onHome', label: 'اعضاش توی صفحهٔ اول هم بیان', type: 'switch' },
    { key: 'compact', label: 'کارت‌های کوچک‌تر (شش‌تا در هر ردیف)', type: 'switch' },
    { key: 'nameEn', label: 'Title', type: 'text', en: true, max: 100 },
    { key: 'introEn', label: 'One line', type: 'textarea', en: true, max: 300 },
    { key: 'linkLabelEn', label: 'Link text', type: 'text', en: true, max: 60 },
  ],
});

/** Members and the sections they're in; each box refreshes the other (section names, member counts). */
function TeamTab() {
  const groups = useApi<Row[]>('/admin/team-groups');
  const members = useApi<Row[]>('/admin/team');
  if (groups.failed) return <Failed text={groups.failed} retry={groups.reload} />;
  if (!groups.data) return <Loading />;
  return (
    <>
      <Crud key={groups.data.map((g) => g.id + str(g, 'nameFa')).join()} config={teamConfig(groups.data, () => void groups.reload())} title={<h2>اعضا</h2>} />
      <Crud config={teamGroupsConfig(() => void members.reload())} title={<h2>بخش‌ها</h2>} />
    </>
  );
}

const ACHIEVEMENTS: CrudConfig = {
  list: '/admin/achievements',
  create: '/admin/achievements',
  item: (id) => `/admin/achievements/${id}`,
  reorder: '/admin/achievements/order',
  noun: 'افتخار',
  empty: 'هنوز افتخاری ثبت نشده.',
  columns: [
    {
      label: 'عنوان',
      render: (r) => (
        <span className={a.person}>
          <Cover src={str(r, 'imageUrl') || null} className={styles.logo} label="" />
          <strong className={styles.clip}>{str(r, 'titleFa')}</strong>
        </span>
      ),
    },
    { label: 'رتبه', render: (r) => str(r, 'rankLabelFa') || '—' },
    { label: 'مسابقه', render: (r) => <span className={styles.clip}>{str(r, 'competitionName') || '—'}</span> },
    { label: 'تاریخ', render: (r) => (r.achievedAt ? formatJalali(r.achievedAt as string) : '—'), className: a.nowrap },
    { label: 'صفحهٔ اول', render: (r) => (r.isFeatured ? <Pill tone="brand">ویژه</Pill> : '—') },
  ],
  fields: [
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 300, wide: true },
    { key: 'rankLabelFa', label: 'رتبه', type: 'text', max: 100, hint: 'مثلاً «مقام اول»' },
    { key: 'competitionName', label: 'نام مسابقه یا رویداد', type: 'text', max: 300 },
    { key: 'achievedAt', label: 'تاریخ', type: 'date' },
    { key: 'people', label: 'اعضای تیم', type: 'text', max: 500, hint: 'نام‌ها با ویرگول' },
    { key: 'imageUrl', label: 'عکس', type: 'image' },
    { key: 'descriptionFa', label: 'توضیح', type: 'textarea', max: 5000 },
    { key: 'isFeatured', label: 'نمایش در صفحهٔ اول', type: 'switch' },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 300, wide: true },
    { key: 'rankLabelEn', label: 'Rank', type: 'text', en: true, max: 100 },
    { key: 'descriptionEn', label: 'Description', type: 'textarea', en: true, max: 5000 },
  ],
};

const TIERS = [
  { value: 'gold', label: 'طلایی' },
  { value: 'silver', label: 'نقره‌ای' },
  { value: 'bronze', label: 'برنزی' },
  { value: 'partner', label: 'همکار' },
  { value: 'media', label: 'رسانه‌ای' },
];
const SPONSORS: CrudConfig = {
  list: '/admin/sponsors',
  create: '/admin/sponsors',
  item: (id) => `/admin/sponsors/${id}`,
  reorder: '/admin/sponsors/order',
  noun: 'حامی',
  empty: 'هنوز حامی‌ای اضافه نشده.',
  defaults: { isActive: true },
  canDelete: (r) => {
    const n = (r._count as { eventSponsors?: number } | undefined)?.eventSponsors ?? 0;
    return n ? `در ${faDigits(n)} رویداد آمده؛ به‌جای حذف غیرفعالش کن` : true;
  },
  columns: [
    {
      label: 'نام',
      render: (r) => (
        <span className={a.person}>
          <Cover src={str(r, 'logoUrl') || null} className={styles.logo} label="" />
          <strong>{str(r, 'nameFa')}</strong>
        </span>
      ),
    },
    { label: 'سطح', render: (r) => TIERS.find((t) => t.value === r.tier)?.label ?? '—' },
    { label: 'رویدادها', render: (r) => faDigits((r._count as { eventSponsors?: number } | undefined)?.eventSponsors ?? 0), className: a.num },
    { label: 'وضعیت', render: (r) => (r.isActive ? <Pill tone="ok">فعال</Pill> : <Pill tone="muted">غیرفعال</Pill>) },
  ],
  fields: [
    { key: 'nameFa', label: 'نام', type: 'text', required: true, max: 200 },
    { key: 'tier', label: 'سطح حمایت', type: 'select', options: TIERS },
    { key: 'logoUrl', label: 'لوگو', type: 'image', hint: 'پس‌زمینهٔ شفاف یا سفید' },
    { key: 'website', label: 'وب‌سایت', type: 'url' },
    { key: 'isActive', label: 'فعال (در صفحهٔ همکاری و پایین صفحهٔ اول دیده می‌شه)', type: 'switch' },
    { key: 'nameEn', label: 'Name', type: 'text', en: true, max: 200 },
  ],
};

const KINDS = [
  { value: 'deadline', label: 'مهلت (شمارش معکوس)' },
  { value: 'live', label: 'در جریان' },
  { value: 'release', label: 'انتشار' },
];
const STATE: Record<string, [string, Tone]> = {
  showing: ['در حال نمایش', 'ok'],
  queued: ['در صف', 'brand'],
  scheduled: ['زمان‌بندی‌شده', 'copper'],
  ended: ['تمام‌شده', 'muted'],
  inactive: ['غیرفعال', 'muted'],
};
const hasCountdown = (d: Draft) => d.kind !== 'release';
const LINK = /^(https?:\/\/\S+|\/\S*)$/;
const BANNERS: CrudConfig = {
  list: '/admin/banners',
  create: '/admin/banners',
  item: (id) => `/admin/banners/${id}`,
  noun: 'بنر',
  empty: 'بنری نیست. وقتی بنری فعال باشه، زیر سربرگ صفحهٔ اول دیده می‌شه.',
  defaults: { kind: 'deadline', isActive: true, priority: '100' },
  check: (b) => {
    for (const k of ['linkUrl', 'secondaryUrl']) if (b[k] && !LINK.test(b[k] as string)) return 'لینک باید آدرس کامل (https://…) یا مسیری مثل /events/... باشه';
    if (b.buttonLabelFa && !b.linkUrl) return 'دکمه لینک نداره';
    if (b.secondaryLabelFa && !b.secondaryUrl) return 'دکمهٔ دوم لینک نداره';
    if (b.showFrom && b.showUntil && Date.parse(b.showUntil as string) <= Date.parse(b.showFrom as string)) return 'پایان نمایش باید بعد از شروعش باشه';
    return null;
  },
  columns: [
    {
      label: 'عنوان',
      render: (r) => (
        <span className={styles.stack}>
          {r.tagFa ? <small>{str(r, 'tagFa')}</small> : null}
          <strong className={styles.clip}>{str(r, 'titleFa')}</strong>
        </span>
      ),
    },
    { label: 'نوع', render: (r) => KINDS.find((k) => k.value === r.kind)?.label.split(' (')[0] ?? str(r, 'kind') },
    {
      label: 'زمان',
      className: a.nowrap,
      render: (r) =>
        r.countdownTo
          ? `تا ${formatDateTime(r.countdownTo as string)}`
          : r.showUntil
            ? `تا ${dateShort(r.showUntil as string)}`
            : r.showFrom
              ? `از ${dateShort(r.showFrom as string)}`
              : 'همیشه',
    },
    { label: 'اولویت', render: (r) => faDigits(r.priority as number), className: a.num },
    {
      label: 'وضعیت',
      render: (r) => {
        const [l, t] = STATE[r.state as string] ?? ['—', 'muted'];
        return <Pill tone={t}>{l}</Pill>;
      },
    },
  ],
  fields: [
    { key: 'kind', label: 'نوع بنر', type: 'select', required: true, options: KINDS },
    { key: 'tagFa', label: 'برچسب کوچک', type: 'text', max: 150, hint: 'مثلاً «فراخوان، همایش AI»' },
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 300, wide: true },
    { key: 'bodyFa', label: 'متن', type: 'textarea', max: 500 },
    { key: 'buttonLabelFa', label: 'متن دکمه', type: 'text', max: 50 },
    { key: 'linkUrl', label: 'لینک دکمه', type: 'text', ltr: true, max: 500, hint: 'آدرس کامل یا مسیری مثل /events/ai-1405' },
    { key: 'secondaryLabelFa', label: 'متن دکمهٔ دوم', type: 'text', max: 50 },
    { key: 'secondaryUrl', label: 'لینک دکمهٔ دوم', type: 'text', ltr: true, max: 500 },
    { key: 'countdownTo', label: 'شمارش معکوس تا', type: 'datetime', showIf: hasCountdown, hint: 'وقتی به صفر برسه بنر خودش پنهان می‌شه' },
    { key: 'countdownLabelFa', label: 'متن کنار شمارش', type: 'text', max: 100, showIf: hasCountdown, hint: 'مثلاً «تا پایان مهلت ارسال»' },
    { key: 'showFrom', label: 'نمایش از', type: 'datetime', hint: 'خالی = از همین حالا' },
    { key: 'showUntil', label: 'نمایش تا', type: 'datetime', hint: 'خالی = تا وقتی غیرفعالش کنی' },
    { key: 'priority', label: 'اولویت', type: 'number', required: true, hint: 'هر بار فقط یک بنر نمایش داده می‌شه: کمترین عدد' },
    { key: 'imageUrl', label: 'تصویر', type: 'image', hint: 'خالی = تصویر پیش‌فرض نوع بنر' },
    { key: 'isActive', label: 'فعال', type: 'switch' },
    { key: 'tagEn', label: 'Tag', type: 'text', en: true, max: 150 },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 300, wide: true },
    { key: 'bodyEn', label: 'Text', type: 'textarea', en: true, max: 500 },
    { key: 'buttonLabelEn', label: 'Button', type: 'text', en: true, max: 50 },
    { key: 'secondaryLabelEn', label: 'Second button', type: 'text', en: true, max: 50 },
    { key: 'countdownLabelEn', label: 'Countdown label', type: 'text', en: true, max: 100, showIf: hasCountdown },
  ],
};

const FAQ_PAGES = [
  { value: 'about', label: 'دربارهٔ ما' },
  { value: 'courses', label: 'دوره‌ها' },
  { value: 'events', label: 'رویدادها' },
];
const FAQS: CrudConfig = {
  list: '/admin/faqs',
  create: '/admin/faqs',
  item: (id) => `/admin/faqs/${id}`,
  reorder: '/admin/faqs/order',
  noun: 'سؤال',
  empty: 'هنوز سؤالی نیست.',
  groupBy: { key: 'page', labels: Object.fromEntries(FAQ_PAGES.map((p) => [p.value, `صفحهٔ ${p.label}`])), order: FAQ_PAGES.map((p) => p.value) },
  defaults: { page: 'about', isPublished: true },
  columns: [
    { label: 'سؤال', render: (r) => <strong className={styles.clip}>{str(r, 'questionFa')}</strong> },
    { label: 'وضعیت', render: (r) => (r.isPublished ? <Pill tone="ok">روی سایت</Pill> : <Pill tone="muted">پنهان</Pill>) },
  ],
  fields: [
    { key: 'page', label: 'صفحه', type: 'select', required: true, options: FAQ_PAGES },
    { key: 'questionFa', label: 'سؤال', type: 'text', required: true, max: 300, wide: true, hint: 'همون‌طور که کاربر می‌پرسه، مثلاً «گواهی پایان دوره می‌دید؟»' },
    {
      key: 'answerFa',
      label: 'جواب',
      type: 'textarea',
      required: true,
      max: 3000,
      hint: 'جملهٔ اول خودش جواب باشه، بعد توضیح. کوتاه و دقیق؛ موتورهای جستجو و دستیارهای هوش مصنوعی همین رو نقل می‌کنن. خط خالی = پاراگراف جدید',
    },
    { key: 'isPublished', label: 'روی سایت نمایش داده بشه', type: 'switch' },
    { key: 'questionEn', label: 'Question', type: 'text', en: true, max: 300, wide: true },
    { key: 'answerEn', label: 'Answer', type: 'textarea', en: true, max: 3000 },
  ],
};

const TABS = [
  { key: 'team', label: 'تیم', config: null, note: 'صفحهٔ «درباره‌ی ما»، بخش به بخش. ترتیب اعضا و بخش‌ها با فلش‌ها.' },
  { key: 'achievements', label: 'افتخارات', config: ACHIEVEMENTS, note: 'صفحهٔ «افتخارات»؛ موارد ویژه در صفحهٔ اول هم میان.' },
  { key: 'sponsors', label: 'حامیان', config: SPONSORS, note: 'حامی‌ای که توی رویدادی آمده حذف نمی‌شه؛ غیرفعالش کن تا از سایت برداشته بشه.' },
  { key: 'banners', label: 'بنر صفحهٔ اول', config: BANNERS, note: 'از بین بنرهای فعالی که زمانشون رسیده، اونی که اولویتش کمتره نمایش داده می‌شه.' },
  { key: 'faqs', label: 'سؤال‌های پرتکرار', config: FAQS, note: 'پایین صفحه‌های «دربارهٔ ما»، «دوره‌ها» و «رویدادها» میان. ترتیب هر صفحه با فلش‌ها.' },
] as const;

/** «صفحه‌های سایت»: the team, achievements, sponsors, the home-page banner and the frequently asked questions. */
export function SiteContent() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0];
  return (
    <>
      <AdminHead title="صفحه‌های سایت" crumbs={[{ label: 'صفحه‌های سایت' }]} />
      <div className={a.page}>
        <div className={a.tabs} role="group" aria-label="بخش">
          {TABS.map((t) => (
            <button key={t.key} type="button" aria-pressed={tab.key === t.key} onClick={() => router.replace(t.key === 'team' ? path : `${path}?tab=${t.key}`, { scroll: false })}>
              {t.label}
            </button>
          ))}
        </div>
        <p className={a.small}>{tab.note}</p>
        {tab.config ? <Crud key={tab.key} config={tab.config} title={<h2>{tab.label}</h2>} /> : <TeamTab />}
      </div>
    </>
  );
}
