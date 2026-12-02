'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { LINK_KEYS, LINK_LABEL, type AdminPublication } from '@/lib/admin-content';
import { ApiError, api, errorText } from '@/lib/api';
import { duration, faDigits, formatJalali } from '@/lib/fa';
import { ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { Crud, type CrudConfig, type FieldDef, type Row } from '../crud/Crud';
import c from '../crud/Crud.module.css';
import { audioSeconds } from '../fields';
import styles from '../Content.module.css';

const LINK_FIELDS: FieldDef[] = LINK_KEYS.map((k) => ({ key: `link_${k}`, label: LINK_LABEL[k], type: 'url' }));
const count = (r: Row) => {
  const n = r._count as AdminPublication['_count'];
  return r.pubType === 'magazine' ? (n?.publicationIssues ?? 0) : (n?.podcastEpisodes ?? 0);
};

const PUBLICATIONS: CrudConfig = {
  list: '/admin/publications',
  create: '/admin/publications',
  item: (id) => `/admin/publications/${id}`,
  noun: 'نشریه',
  empty: 'هنوز نشریه یا پادکستی نساختی.',
  defaults: { pubType: 'magazine', sortOrder: '0' },
  canDelete: (r) => (count(r) ? (r.pubType === 'magazine' ? 'اول شماره‌هاش رو حذف کن' : 'اول قسمت‌هاش رو حذف کن') : true),
  mapRow: (r) => ({ ...r, ...Object.fromEntries(Object.entries((r.externalLinks as Record<string, string>) ?? {}).map(([k, v]) => [`link_${k}`, v])) }),
  mapBody: (b) => {
    const out: Record<string, unknown> = {};
    const links: Record<string, string> = {};
    for (const [k, v] of Object.entries(b)) {
      if (k.startsWith('link_')) {
        if (v) links[k.slice(5)] = v as string;
      } else if (k === 'slug') {
        if (v) out.slug = v;
      } else out[k] = v;
    }
    return { ...out, externalLinks: links };
  },
  columns: [
    {
      label: 'نام',
      render: (r) => (
        <Link href={`/admin/publications/${r.id}`} className={styles.titleCell}>
          <Cover src={(r.coverUrl as string | null) ?? null} className={c.thumb} label="" />
          <strong>{r.nameFa as string}</strong>
        </Link>
      ),
    },
    { label: 'نوع', render: (r) => <Pill tone="muted" dot={false}>{r.pubType === 'magazine' ? 'نشریه' : 'پادکست'}</Pill> },
    { label: 'محتوا', render: (r) => `${faDigits(count(r))} ${r.pubType === 'magazine' ? 'شماره' : 'قسمت'}`, className: a.nowrap },
    { label: 'لینک‌ها', render: (r) => Object.keys((r.externalLinks as object) ?? {}).map((k) => LINK_LABEL[k as keyof typeof LINK_LABEL] ?? k).join('، ') || '—' },
    {
      label: 'مدیریت',
      render: (r) => (
        <Link href={`/admin/publications/${r.id}`} className={a.rowBtn}>
          {r.pubType === 'magazine' ? 'شماره‌ها' : 'قسمت‌ها'}
        </Link>
      ),
    },
  ],
  fields: [
    { key: 'nameFa', label: 'نام', type: 'text', required: true, max: 200 },
    { key: 'pubType', label: 'نوع', type: 'select', required: true, options: [{ value: 'magazine', label: 'نشریه (PDF)' }, { value: 'podcast', label: 'پادکست (صوتی)' }], hint: 'وقتی محتوا داشته باشه دیگه عوض نمی‌شه' },
    { key: 'descriptionFa', label: 'معرفی', type: 'textarea', max: 5000 },
    { key: 'coverUrl', label: 'کاور', type: 'image', hint: 'مربعی یا عمودی' },
    { key: 'slug', label: 'نامک (slug)', type: 'text', ltr: true, max: 120, hint: 'خالی بذاری از نام ساخته می‌شه' },
    { key: 'sortOrder', label: 'ترتیب نمایش', type: 'number', required: true, hint: 'کمتر = جلوتر' },
    ...LINK_FIELDS,
    { key: 'nameEn', label: 'Name', type: 'text', en: true, max: 200 },
    { key: 'descriptionEn', label: 'Description', type: 'textarea', en: true, max: 5000 },
  ],
};

/** «نشریه و پادکست»: the magazines and podcasts; each one's issues or episodes are on its own page. */
export function Publications() {
  return (
    <>
      <AdminHead title="نشریه و پادکست" crumbs={[{ label: 'نشریه و پادکست' }]} />
      <div className={a.page}>
        <Crud config={PUBLICATIONS} title={<h2>نشریه‌ها و پادکست‌ها</h2>} />
      </div>
    </>
  );
}

/** No slug → the API makes one; an empty value would fail its check. */
function dropEmptySlug(b: Record<string, unknown>) {
  const { slug, ...rest } = b;
  return slug ? b : rest;
}
const STATUS = [
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'published', label: 'منتشرشده' },
];
const statusPill = (r: Row) =>
  r.status === 'draft' ? <Pill tone="muted">پیش‌نویس</Pill> : r.publishedAt && Date.parse(r.publishedAt as string) > Date.now() ? <Pill tone="brand">از {formatJalali(r.publishedAt as string)}</Pill> : <Pill tone="ok">منتشرشده</Pill>;

const issues = (pubId: string): CrudConfig => ({
  list: `/admin/publications/${pubId}/issues`,
  create: '/admin/issues',
  item: (id) => `/admin/issues/${id}`,
  extra: { publicationId: pubId },
  noun: 'شماره',
  empty: 'هنوز شماره‌ای اضافه نشده.',
  defaults: { status: 'draft' },
  mapBody: dropEmptySlug,
  columns: [
    {
      label: 'شماره',
      render: (r) => (
        <span className={a.person}>
          <Cover src={(r.coverUrl as string | null) ?? null} className={c.thumb} label="" />
          <span className={c.stack}>
            <strong>شمارهٔ {faDigits(r.issueNumber as number)}</strong>
            <small className={c.clip}>{r.titleFa as string}</small>
          </span>
        </span>
      ),
    },
    { label: 'تاریخ', render: (r) => (r.publishedAt ? formatJalali(r.publishedAt as string) : '—'), className: a.nowrap },
    { label: 'صفحه', render: (r) => (r.pageCount ? faDigits(r.pageCount as number) : '—'), className: a.num },
    { label: 'دانلود', render: (r) => faDigits((r.downloadCount as number) ?? 0), className: a.num },
    { label: 'وضعیت', render: statusPill },
  ],
  fields: [
    { key: 'issueNumber', label: 'شمارهٔ نشریه', type: 'number', required: true },
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 300 },
    { key: 'pdfUrl', label: 'فایل PDF', type: 'pdf', required: true },
    { key: 'coverUrl', label: 'کاور', type: 'image' },
    { key: 'descriptionFa', label: 'توضیح', type: 'textarea', max: 5000 },
    { key: 'pageCount', label: 'تعداد صفحه', type: 'number' },
    { key: 'publishedAt', label: 'تاریخ انتشار', type: 'date', hint: 'خالی و منتشرشده = امروز' },
    { key: 'status', label: 'وضعیت', type: 'select', required: true, options: STATUS },
    { key: 'slug', label: 'نامک (slug)', type: 'text', ltr: true, max: 120, hint: 'خالی بذاری خودش ساخته می‌شه' },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 300 },
    { key: 'descriptionEn', label: 'Description', type: 'textarea', en: true, max: 5000 },
  ],
});

const episodes = (pubId: string): CrudConfig => ({
  list: `/admin/publications/${pubId}/episodes`,
  create: '/admin/episodes',
  item: (id) => `/admin/episodes/${id}`,
  extra: { publicationId: pubId },
  noun: 'قسمت',
  empty: 'هنوز قسمتی اضافه نشده.',
  defaults: { status: 'draft' },
  mapBody: dropEmptySlug,
  columns: [
    {
      label: 'قسمت',
      render: (r) => (
        <span className={a.person}>
          <Cover src={(r.coverUrl as string | null) ?? null} className={c.thumb} label="" />
          <span className={c.stack}>
            <strong>{r.isSpecial ? `ویژه · قسمت ${faDigits(r.episodeNumber as number)}` : `قسمت ${faDigits(r.episodeNumber as number)}`}</strong>
            <small className={c.clip}>{r.titleFa as string}</small>
          </span>
        </span>
      ),
    },
    { label: 'تاریخ', render: (r) => (r.publishedAt ? formatJalali(r.publishedAt as string) : '—'), className: a.nowrap },
    { label: 'مدت', render: (r) => (r.durationSeconds ? duration(r.durationSeconds as number) : '—'), className: a.nowrap },
    { label: 'پخش', render: (r) => faDigits((r.playCount as number) ?? 0), className: a.num },
    { label: 'وضعیت', render: statusPill },
  ],
  fields: [
    { key: 'episodeNumber', label: 'شمارهٔ قسمت', type: 'number', required: true },
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 300 },
    {
      key: 'audioUrl',
      label: 'فایل صوتی',
      type: 'audio',
      required: true,
      onFile: (file, set) => void audioSeconds(file).then((s) => s && set('durationSeconds', String(s))),
    },
    { key: 'durationSeconds', label: 'مدت (ثانیه)', type: 'number', hint: 'با آپلود فایل خودش پر می‌شه' },
    { key: 'coverUrl', label: 'کاور', type: 'image', hint: 'خالی = کاور پادکست' },
    { key: 'guests', label: 'مهمان‌ها', type: 'text', max: 500 },
    { key: 'descriptionFa', label: 'توضیح', type: 'textarea', max: 5000 },
    { key: 'publishedAt', label: 'تاریخ انتشار', type: 'date', hint: 'خالی و منتشرشده = امروز' },
    { key: 'status', label: 'وضعیت', type: 'select', required: true, options: STATUS },
    { key: 'isSpecial', label: 'قسمت ویژه (ویژه‌نامه)', type: 'switch' },
    { key: 'slug', label: 'نامک (slug)', type: 'text', ltr: true, max: 120, hint: 'خالی بذاری خودش ساخته می‌شه' },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 300 },
    { key: 'descriptionEn', label: 'Description', type: 'textarea', en: true, max: 5000 },
  ],
});

/** One publication: its issues (magazine) or episodes (podcast). */
export function PublicationItems({ id }: { id: string }) {
  const [pub, setPub] = useState<AdminPublication | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const p = (await api<AdminPublication[]>('/admin/publications')).find((x) => x.id === id);
      if (!p) throw new ApiError(404, 'not_found', 'این نشریه پیدا نشد.');
      setPub(p);
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  if (failed) return <Failed text={failed} retry={load} />;
  if (!pub) return <Loading />;
  const mag = pub.pubType === 'magazine';
  return (
    <>
      <AdminHead title={pub.nameFa} crumbs={[{ href: '/admin/publications', label: 'نشریه و پادکست' }, { label: pub.nameFa }]}>
        <ButtonLink href={`/publications/${encodeURIComponent(pub.slug)}`} variant="secondary" size="sm" target="_blank">
          <Icon name="eye" size={15} />
          صفحهٔ عمومی
        </ButtonLink>
      </AdminHead>
      <div className={a.page}>
        <p className={a.small}>
          {mag ? 'شماره‌ها' : 'قسمت‌ها'} وقتی «منتشرشده» باشن و تاریخشون رسیده باشه روی سایت دیده می‌شن. {mag ? 'فایل PDF' : 'فایل صوتی'} مستقیم روی سرور سایت آپلود می‌شه.
        </p>
        <Crud config={mag ? issues(pub.id) : episodes(pub.id)} title={<h2>{mag ? 'شماره‌ها' : 'قسمت‌ها'}</h2>} />
      </div>
    </>
  );
}
