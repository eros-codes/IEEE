'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, isEmail, toLatinDigits } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Checkbox, Field, FormError, Input, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { Crud, type CrudConfig, type Row } from '../crud/Crud';
import styles from './Settings.module.css';
import { useAdopt, useApi } from '@/lib/query';

export type Stored = Record<string, { fa: string | null; en: string | null; updatedAt?: string; updatedBy?: string | null }>;
type Lang = 'fa' | 'en';
interface SettingField {
  key: string;
  lang: Lang;
  label: string;
  kind?: 'text' | 'textarea' | 'url' | 'email' | 'number';
  hint?: string;
  /** stored in both languages (numbers, links) */
  both?: boolean;
}
const GROUPS: { title: string; note?: string; fields: SettingField[] }[] = [
  {
    title: 'تماس',
    fields: [
      { key: 'site.email', lang: 'fa', label: 'ایمیل انجمن', kind: 'email', both: true },
      {
        key: 'contact.notify_email',
        lang: 'fa',
        label: 'ایمیل اطلاع از پیام تازه',
        kind: 'email',
        both: true,
        hint: 'روی سایت نمایش داده نمی‌شه؛ برای هر پیام فرم تماس یه ایمیل اینجا می‌ره',
      },
      { key: 'site.address', lang: 'fa', label: 'نشانی', kind: 'textarea' },
      { key: 'site.address', lang: 'en', label: 'Address (English)', kind: 'textarea' },
      { key: 'site.office_hours', lang: 'fa', label: 'ساعت حضور در دفتر' },
      { key: 'site.office_hours', lang: 'en', label: 'Office hours (English)' },
    ],
  },
  {
    title: 'شبکه‌های اجتماعی',
    note: 'نشانی کامل با https؛ هر کدوم خالی بمونه از سایت برداشته می‌شه.',
    fields: [
      { key: 'site.telegram', lang: 'fa', label: 'تلگرام', kind: 'url', both: true },
      { key: 'site.instagram', lang: 'fa', label: 'اینستاگرام', kind: 'url', both: true },
      { key: 'site.linkedin', lang: 'fa', label: 'لینکدین', kind: 'url', both: true },
      { key: 'site.youtube', lang: 'fa', label: 'یوتیوب', kind: 'url', both: true },
      {
        key: 'site.ieee_url',
        lang: 'fa',
        label: 'صفحهٔ شاخه در سایت IEEE',
        kind: 'url',
        both: true,
        hint: 'مثلاً صفحهٔ شاخه در ieee.org یا vTools؛ روی سایت نمایش داده نمی‌شه، فقط به موتورهای جستجو می‌گه این صفحه‌ها مال یه سازمانن',
      },
    ],
  },
  {
    title: 'معرفی انجمن',
    note: 'موتورهای جستجو و دستیارهای هوش مصنوعی (ChatGPT، Gemini، Perplexity…) انجمن رو با همین‌ها معرفی می‌کنن. کوتاه و دقیق بنویس.',
    fields: [
      {
        key: 'site.description',
        lang: 'fa',
        label: 'معرفی در یکی دو جمله',
        kind: 'textarea',
        hint: 'خالی بمونه، یه متن پیش‌فرض استفاده می‌شه',
      },
      { key: 'site.description', lang: 'en', label: 'Description (English)', kind: 'textarea' },
      { key: 'site.advisor', lang: 'fa', label: 'استاد مشاور', hint: 'مثلاً «دکتر …»؛ توی صفحهٔ دربارهٔ ما هم میاد' },
      { key: 'site.advisor', lang: 'en', label: 'Faculty advisor (English)' },
    ],
  },
  {
    title: 'آمار صفحهٔ اول',
    note: 'تعداد رویدادها و افتخارات خالی بمونه، خودش از سایت شمرده می‌شه. تعداد اعضا خالی بمونه، نمایشگر برد صفحهٔ اول صفحهٔ MEMBERS رو نشون نمی‌ده.',
    fields: [
      { key: 'site.founded_year', lang: 'fa', label: 'سال تأسیس (شمسی)', kind: 'number', both: true },
      { key: 'home.stat_members', lang: 'fa', label: 'تعداد اعضا', kind: 'number', both: true },
      { key: 'home.stat_events', lang: 'fa', label: 'تعداد رویدادها', kind: 'number', both: true },
      { key: 'home.stat_awards', lang: 'fa', label: 'تعداد افتخارات', kind: 'number', both: true },
    ],
  },
  {
    title: 'صفحهٔ همکاری',
    fields: [
      { key: 'partnership.proposal_url', lang: 'fa', label: 'فایل پروپوزال حمایت (لینک)', kind: 'url', both: true },
      { key: 'partnership.stat_followers', lang: 'fa', label: 'تعداد دنبال‌کننده‌ها', kind: 'number', both: true },
      { key: 'partnership.stat_attendees', lang: 'fa', label: 'تعداد شرکت‌کننده‌های رویدادها', kind: 'number', both: true },
    ],
  },
];
const id = (f: SettingField) => `${f.key}:${f.lang}`;

const TABS = [
  ['info', 'اطلاعات سایت'],
  ['links', 'لینک‌های مفید'],
  ['reference', 'داده‌های پایه'],
] as const;

/** «تنظیمات سایت»: contact info and numbers on the site, the footer links, and the lists the signup form uses. */
export function SiteSettings() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = TABS.find(([k]) => k === params.get('tab'))?.[0] ?? 'info';
  return (
    <>
      <AdminHead title="تنظیمات سایت" crumbs={[{ label: 'تنظیمات سایت' }]} />
      <div className={a.page}>
        <div className={a.tabs} role="group" aria-label="بخش">
          {TABS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => router.replace(k === 'info' ? path : `${path}?tab=${k}`, { scroll: false })}>
              {l}
            </button>
          ))}
        </div>
        {tab === 'info' ? <SiteInfo /> : tab === 'links' ? <Crud config={LINKS} title={<h2>لینک‌های مفید (پایین سایت)</h2>} /> : <Reference />}
      </div>
    </>
  );
}

function SiteInfo() {
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = useMemo(() => GROUPS.flatMap((g) => g.fields), []);
  const fromStored = useCallback((s: Stored) => Object.fromEntries(fields.map((f) => [id(f), s[f.key]?.[f.lang] ?? ''])), [fields]);
  const { data: stored, failed, reload: load, set: setStored } = useApi<Stored>('/admin/settings', { manual: true });
  useAdopt(stored, (s) => setVals(fromStored(s))); // the form shows what's stored: on load and after each save
  if (failed) return <Failed text={failed} retry={load} />;
  if (!stored) return <Loading />;
  const initial = fromStored(stored);
  const changed = fields.filter((f) => (vals[id(f)] ?? '').trim() !== (initial[id(f)] ?? '').trim());

  const save = async () => {
    const er: Record<string, string> = {};
    for (const f of fields) {
      const v = toLatinDigits((vals[id(f)] ?? '').trim());
      if (!v) continue;
      if (f.kind === 'email' && !isEmail(v)) er[id(f)] = 'ایمیل درست نیست';
      if (f.kind === 'url' && !/^https:\/\/\S+$/i.test(v)) er[id(f)] = 'نشانی کامل با https://';
      if (f.kind === 'number' && !/^\d{1,9}$/.test(v)) er[id(f)] = 'فقط عدد';
    }
    if (Object.keys(er).length) return setErrs(er);
    // a key's two languages go in one item: send both, the unchanged one as it is
    const keys = [...new Set(changed.map((f) => f.key))];
    const items = keys.map((k) => {
      const of = (l: Lang) => {
        const f = fields.find((x) => x.key === k && x.lang === l);
        const raw = f ? (vals[id(f)] ?? '').trim() : (stored[k]?.[l] ?? '');
        return raw ? (f?.kind === 'number' || f?.kind === 'email' || f?.kind === 'url' ? toLatinDigits(raw) : raw) : null;
      };
      const both = fields.find((x) => x.key === k)?.both;
      const fa = of('fa');
      return { key: k, valueFa: fa, valueEn: both ? fa : of('en') };
    });
    setBusy(true);
    setFormErr(null);
    try {
      setStored(await api<Stored>('/admin/settings', { method: 'PUT', json: { items } }));
      toast.ok('تنظیمات ذخیره شد');
    } catch (e) {
      setFormErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const last = Object.values(stored)
    .filter((x) => x.updatedAt)
    .sort((x, y) => Date.parse(y.updatedAt!) - Date.parse(x.updatedAt!))[0];

  return (
    <>
      <div className={styles.groups}>
        {GROUPS.map((g) => (
          <section key={g.title} className={a.box} aria-labelledby={`g-${g.title}`}>
            <h2 id={`g-${g.title}`} className={styles.h2}>
              {g.title}
            </h2>
            {g.note && <p className={a.small}>{g.note}</p>}
            <div className={styles.grid}>
              {g.fields.map((f) => (
                <Field key={id(f)} label={f.label} hint={f.hint} error={errs[id(f)] || null} className={f.kind === 'textarea' ? styles.wide : undefined}>
                  {({ id: fid, describedBy, invalid }) =>
                    f.kind === 'textarea' ? (
                      <Textarea
                        id={fid}
                        rows={2}
                        dir={f.lang === 'en' ? 'ltr' : undefined}
                        maxLength={1000}
                        value={vals[id(f)] ?? ''}
                        invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => (setVals({ ...vals, [id(f)]: e.target.value }), setErrs({}))}
                      />
                    ) : (
                      <Input
                        id={fid}
                        dir={f.lang === 'en' ? 'ltr' : undefined}
                        ltr={f.kind === 'url' || f.kind === 'email' || f.kind === 'number'}
                        inputMode={f.kind === 'number' ? 'numeric' : f.kind === 'email' ? 'email' : undefined}
                        maxLength={f.kind === 'number' ? 9 : 500}
                        value={vals[id(f)] ?? ''}
                        invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => (setVals({ ...vals, [id(f)]: e.target.value }), setErrs({}))}
                      />
                    )
                  }
                </Field>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className={styles.saveBar}>
        <Button onClick={() => void save()} loading={busy} disabled={!changed.length}>
          <Icon name="check" size={15} />
          ذخیرهٔ تغییرات{changed.length ? ` (${faDigits(changed.length)})` : ''}
        </Button>
        {changed.length > 0 && (
          <Button variant="ghost" onClick={() => (setVals(initial), setErrs({}))} disabled={busy}>
            برگردوندن
          </Button>
        )}
        <FormError>{formErr}</FormError>
        {last && (
          <span className={a.small}>
            آخرین تغییر: {formatDateTime(last.updatedAt!)}
            {last.updatedBy ? `، ${last.updatedBy}` : ''}
          </span>
        )}
      </div>
    </>
  );
}

const LINKS: CrudConfig = {
  list: '/useful-links',
  create: '/admin/useful-links',
  item: (lid) => `/admin/useful-links/${lid}`,
  reorder: '/admin/useful-links/order',
  noun: 'لینک',
  empty: 'لینکی نیست؛ پایین سایت لینک‌های پیش‌فرض (دانشگاه و IEEE) نمایش داده می‌شه.',
  groupBy: { key: 'linkGroup', labels: { university: 'دانشگاه', ieee: 'IEEE', other: 'سایر' } },
  defaults: { linkGroup: 'university' },
  columns: [
    { label: 'عنوان', render: (r) => <strong>{r.titleFa as string}</strong> },
    {
      label: 'نشانی',
      render: (r) => (
        <a href={r.url as string} target="_blank" rel="noopener" dir="ltr" className={styles.url}>
          {(r.url as string).replace(/^https?:\/\//, '')}
        </a>
      ),
    },
    { label: 'انگلیسی', render: (r) => (r.titleEn ? <Pill tone="ok">دارد</Pill> : <Pill tone="muted">ندارد</Pill>) },
  ],
  fields: [
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 200 },
    {
      key: 'linkGroup',
      label: 'دسته',
      type: 'select',
      required: true,
      options: [
        { value: 'university', label: 'دانشگاه' },
        { value: 'ieee', label: 'IEEE' },
        { value: 'other', label: 'سایر' },
      ],
    },
    { key: 'url', label: 'نشانی', type: 'url', required: true, wide: true },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 200 },
  ],
};

// ── reference data ──
const named = (extra: CrudConfig['fields'] = [], max = 200): CrudConfig['fields'] => [
  { key: 'nameFa', label: 'نام', type: 'text', required: true, max },
  ...extra,
  { key: 'nameEn', label: 'Name', type: 'text', en: true, max },
];
const SORT = { key: 'sortOrder', label: 'ترتیب', type: 'number' as const, required: true, hint: 'کمتر = بالاتر در فهرست' };
const ACTIVE = { key: 'isActive', label: 'فعال (در فرم‌ها دیده می‌شه)', type: 'switch' as const };
const nameCol = { label: 'نام', render: (r: Row) => <strong>{r.nameFa as string}</strong> };
const enCol = { label: 'انگلیسی', render: (r: Row) => (r.nameEn as string) || '—' };
const activeCol = { label: 'وضعیت', render: (r: Row) => (r.isActive ? <Pill tone="ok">فعال</Pill> : <Pill tone="muted">غیرفعال</Pill>) };
const KEEP = () => 'حذف نمی‌شه چون روی پروفایل‌های قدیمی هست؛ غیرفعالش کن';

const REF = [
  ['provinces', 'استان‌ها و شهرها'],
  ['faculties', 'دانشکده‌ها'],
  ['majors', 'رشته‌ها و گرایش‌ها'],
  ['dormitories', 'خوابگاه‌ها'],
] as const;

function Reference() {
  const [part, setPart] = useState<(typeof REF)[number][0]>('provinces');
  const [province, setProvince] = useState<Row | null>(null);
  const [major, setMajor] = useState<Row | null>(null);
  const [faculty, setFaculty] = useState<Row | null>(null);
  const [facKey, setFacKey] = useState(0);

  const provinces: CrudConfig = {
    list: '/reference/provinces',
    create: '/admin/reference/provinces',
    item: (x) => `/admin/reference/provinces/${x}`,
    noun: 'استان',
    empty: 'استانی ثبت نشده.',
    defaults: { sortOrder: '0' },
    columns: [nameCol, enCol, { label: 'ترتیب', render: (r) => faDigits(r.sortOrder as number), className: a.num }],
    fields: named([SORT], 100),
    rowActions: (r) => (
      <button type="button" className={a.rowBtn} aria-pressed={province?.id === r.id} onClick={() => setProvince(province?.id === r.id ? null : r)}>
        شهرها
      </button>
    ),
  };
  const faculties: CrudConfig = {
    list: '/admin/reference/faculties',
    create: '/admin/reference/faculties',
    item: (x) => `/admin/reference/faculties/${x}`,
    noun: 'دانشکده',
    empty: 'دانشکده‌ای ثبت نشده.',
    defaults: { sortOrder: '0', isActive: true },
    canDelete: KEEP,
    columns: [nameCol, { label: 'رشته‌ها', render: (r) => faDigits((r.facultyMajors as unknown[] | undefined)?.length ?? 0), className: a.num }, activeCol],
    fields: named([SORT, ACTIVE]),
    rowActions: (r) => (
      <button type="button" className={a.rowBtn} onClick={() => setFaculty(r)}>
        رشته‌ها
      </button>
    ),
  };
  const majors: CrudConfig = {
    list: '/admin/reference/majors',
    create: '/admin/reference/majors',
    item: (x) => `/admin/reference/majors/${x}`,
    noun: 'رشته',
    empty: 'رشته‌ای ثبت نشده.',
    defaults: { isActive: true },
    canDelete: KEEP,
    columns: [nameCol, enCol, activeCol],
    fields: named([ACTIVE]),
    rowActions: (r) => (
      <button type="button" className={a.rowBtn} aria-pressed={major?.id === r.id} onClick={() => setMajor(major?.id === r.id ? null : r)}>
        گرایش‌ها
      </button>
    ),
  };
  const dorms: CrudConfig = {
    list: '/admin/reference/dormitories',
    create: '/admin/reference/dormitories',
    item: (x) => `/admin/reference/dormitories/${x}`,
    noun: 'خوابگاه',
    empty: 'خوابگاهی ثبت نشده.',
    defaults: { sortOrder: '0', isActive: true },
    canDelete: KEEP,
    columns: [nameCol, enCol, activeCol],
    fields: named([SORT, ACTIVE]),
  };
  return (
    <>
      <p className={a.small}>این فهرست‌ها توی فرم ثبت‌نام و پروفایل کاربرها استفاده می‌شن. موردی که روی پروفایل‌ها هست حذف نمی‌شه.</p>
      <div className={a.tabs} role="group" aria-label="فهرست">
        {REF.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>
            {l}
          </button>
        ))}
      </div>
      {part === 'provinces' && (
        <div className={styles.pair}>
          <Crud config={provinces} title={<h2>استان‌ها</h2>} />
          {province ? (
            <Crud
              key={province.id}
              config={{
                list: `/reference/provinces/${province.id}/cities`,
                create: '/admin/reference/cities',
                item: (x) => `/admin/reference/cities/${x}`,
                extra: { provinceId: province.id },
                noun: 'شهر',
                empty: 'این استان شهری نداره.',
                columns: [nameCol, enCol],
                fields: named([], 100),
              }}
              title={<h2>شهرهای {province.nameFa as string}</h2>}
            />
          ) : (
            <div className={`${a.box} ${styles.hint}`}>برای دیدن شهرها، کنار یک استان «شهرها» رو بزن.</div>
          )}
        </div>
      )}
      {part === 'faculties' && <Crud key={facKey} config={faculties} title={<h2>دانشکده‌های دانشگاه تبریز</h2>} />}
      {part === 'majors' && (
        <div className={styles.pair}>
          <Crud config={majors} title={<h2>رشته‌ها</h2>} />
          {major ? (
            <Crud
              key={major.id}
              config={{
                list: `/reference/majors/${major.id}/specializations`,
                create: '/admin/reference/specializations',
                item: (x) => `/admin/reference/specializations/${x}`,
                extra: { majorId: major.id },
                noun: 'گرایش',
                empty: 'این رشته گرایشی نداره.',
                defaults: { sortOrder: '0' },
                columns: [nameCol, enCol],
                fields: named([SORT]),
              }}
              title={<h2>گرایش‌های {major.nameFa as string}</h2>}
            />
          ) : (
            <div className={`${a.box} ${styles.hint}`}>برای دیدن گرایش‌ها، کنار یک رشته «گرایش‌ها» رو بزن.</div>
          )}
        </div>
      )}
      {part === 'dormitories' && <Crud config={dorms} title={<h2>خوابگاه‌ها</h2>} />}
      {faculty && <FacultyMajors faculty={faculty} onClose={() => setFaculty(null)} onSaved={() => (setFaculty(null), setFacKey((k) => k + 1))} />}
    </>
  );
}

function FacultyMajors({ faculty, onClose, onSaved }: { faculty: Row; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const majorsQ = useApi<{ id: string; nameFa: string; isActive: boolean }[]>('/admin/reference/majors');
  const majors = majorsQ.data ?? null;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(((faculty.facultyMajors as { majorId: string }[] | undefined) ?? []).map((m) => m.majorId)));
  const [filter, setFilter] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/admin/reference/faculties/${faculty.id}/majors`, { method: 'PUT', json: { majorIds: [...picked] } });
      toast.ok(`رشته‌های ${faculty.nameFa as string} ذخیره شد`);
      onSaved();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };
  const shown = (majors ?? []).filter((m) => m.nameFa.includes(filter.trim()));
  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={busy}
      title={`رشته‌های ${faculty.nameFa as string}`}
      footer={
        <>
          <Button onClick={() => void save()} loading={busy}>
            ذخیره ({faDigits(picked.size)} رشته)
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <p className={a.small}>دانشجوی این دانشکده موقع ثبت‌نام فقط بین این رشته‌ها انتخاب می‌کنه.</p>
      <Field label="جستجو">{({ id: fid }) => <Input id={fid} type="search" value={filter} maxLength={60} onChange={(e) => setFilter(e.target.value)} />}</Field>
      {!majors ? (
        <Loading />
      ) : (
        <div className={styles.checks}>
          {shown.map((m) => (
            <Checkbox key={m.id} checked={picked.has(m.id)} onChange={(v) => setPicked((s) => (v ? new Set([...s, m.id]) : new Set([...s].filter((x) => x !== m.id))))}>
              {m.nameFa}
              {!m.isActive ? ' (غیرفعال)' : ''}
            </Checkbox>
          ))}
        </div>
      )}
      <FormError>{err ?? majorsQ.failed}</FormError>
    </Modal>
  );
}
