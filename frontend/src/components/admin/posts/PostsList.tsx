'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { POST_TYPE_LABEL, postLive, postPill, type AdminCategory, type AdminPostRow, type PostStatus, type PostType } from '@/lib/admin-content';
import { api, errorText } from '@/lib/api';
import { dateShort, faDigits } from '@/lib/fa';
import { postHref } from '@/lib/posts';
import { Pagination } from '../../site/Pagination';
import { Button, ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { Categories } from './Categories';
import styles from '../Content.module.css';

interface Page {
  items: AdminPostRow[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<PostStatus, number>>;
}
const STATUSES: { value: PostStatus | ''; label: string }[] = [
  { value: '', label: 'همه' },
  { value: 'published', label: 'منتشرشده' },
  { value: 'scheduled', label: 'زمان‌بندی‌شده' },
  { value: 'draft', label: 'پیش‌نویس' },
];

/** «اخبار و وبلاگ»: every post, newest edit first. */
export function PostsList() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const status = (STATUSES.some((s) => s.value === params.get('status')) ? params.get('status') : '') as PostStatus | '';
  const type = (params.get('type') === 'news' || params.get('type') === 'blog' ? params.get('type') : '') as PostType | '';
  const category = params.get('category') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page | null>(null);
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);

  const setQuery = useCallback(
    (next: Record<string, string | null>) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      router.replace(s.size ? `${path}?${s}` : path, { scroll: false });
    },
    [params, path, router],
  );
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const s = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (status) s.set('status', status);
      if (type) s.set('type', type);
      if (category) s.set('category', category);
      if (q) s.set('q', q);
      setData(await api<Page>(`/admin/posts?${s}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [status, type, category, page, q]);
  const loadCats = useCallback(() => api<AdminCategory[]>('/admin/post-categories').then(setCats, () => undefined), []);
  useEffect(() => void load(), [load]);
  useEffect(() => void loadCats(), [loadCats]);
  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => setQuery({ q: text.trim() || null, page: null }), 400);
    return () => clearTimeout(t);
  }, [text, q, setQuery]);

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  const all = data ? Object.values(data.counts).reduce((x, y) => x + (y ?? 0), 0) : null;
  const shownCats = cats.filter((c) => !type || c.postType === type);
  const filtered = !!(q || status || type || category);

  return (
    <>
      <AdminHead title="اخبار و وبلاگ" crumbs={[{ label: 'اخبار و وبلاگ' }]}>
        <Button variant="secondary" size="sm" onClick={() => setCatsOpen(true)}>
          <Icon name="layers" size={15} />
          دسته‌بندی‌ها
        </Button>
        <ButtonLink href="/admin/posts/new" size="sm">
          <Icon name="plus" size={16} />
          نوشتهٔ جدید
        </ButtonLink>
      </AdminHead>
      <div className={a.page}>
        <div className={a.toolbar}>
          <div className={a.tabs} role="group" aria-label="وضعیت">
            {STATUSES.map((s) => {
              const n = s.value ? data?.counts[s.value] : all;
              return (
                <button key={s.value} type="button" aria-pressed={status === s.value} onClick={() => setQuery({ status: s.value || null, page: null })}>
                  {s.label}
                  {n !== undefined && n !== null ? ` (${faDigits(n)})` : ''}
                </button>
              );
            })}
          </div>
          <div className={styles.filter}>
            <Select aria-label="نوع" value={type} onChange={(e) => setQuery({ type: e.target.value || null, category: null, page: null })}>
              <option value="">همهٔ نوع‌ها</option>
              <option value="news">خبر</option>
              <option value="blog">وبلاگ</option>
            </Select>
          </div>
          <div className={styles.filter}>
            <Select aria-label="دسته‌بندی" value={category} onChange={(e) => setQuery({ category: e.target.value || null, page: null })}>
              <option value="">همهٔ دسته‌ها</option>
              {shownCats.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.nameFa}
                  {type ? '' : ` (${POST_TYPE_LABEL[c.postType]})`}
                </option>
              ))}
            </Select>
          </div>
          <span className={a.grow} />
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجوی عنوان" placeholder="جستجوی عنوان" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="newspaper" size={28} />
            <p>{filtered ? 'مطلبی با این فیلترها پیدا نشد.' : 'هنوز مطلبی ننوشتی.'}</p>
            {!filtered && (
              <ButtonLink href="/admin/posts/new" size="sm">
                <Icon name="plus" size={16} />
                نوشتن اولین خبر
              </ButtonLink>
            )}
          </div>
        ) : (
          <>
            <div className={a.tableWrap}>
              <table className={a.table}>
                <caption className="sr-only">مطالب</caption>
                <thead>
                  <tr>
                    <th scope="col">عنوان</th>
                    <th scope="col">نوع</th>
                    <th scope="col">دسته</th>
                    <th scope="col">نویسنده</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">انتشار</th>
                    <th scope="col">بازدید</th>
                    <th scope="col">
                      <span className="sr-only">کارها</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const [label, tone] = postPill(p);
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link href={`/admin/posts/${p.id}`} className={styles.titleCell}>
                            <Cover src={p.coverUrl} className={styles.thumb} label="" />
                            <strong>{p.titleFa}</strong>
                            {p.isFeatured && (
                              <span className={styles.star} title="ویژه">
                                <Icon name="trophy" size={14} />
                                <span className="sr-only">ویژه</span>
                              </span>
                            )}
                          </Link>
                        </td>
                        <td>
                          <Pill tone="muted" dot={false}>
                            {POST_TYPE_LABEL[p.postType]}
                          </Pill>
                        </td>
                        <td className={a.nowrap}>{p.category?.nameFa ?? '—'}</td>
                        <td className={a.nowrap}>{p.author ? `${p.author.firstNameFa} ${p.author.lastNameFa}` : '—'}</td>
                        <td className={a.nowrap}>
                          <Pill tone={tone}>
                            {label}
                            {tone === 'brand' && p.publishedAt ? ` · ${dateShort(p.publishedAt)}` : ''}
                          </Pill>
                        </td>
                        <td className={a.nowrap}>{p.publishedAt && postLive(p) ? dateShort(p.publishedAt) : '—'}</td>
                        <td className={a.num}>{p.viewCount ? faDigits(p.viewCount.toLocaleString('en-US')) : '—'}</td>
                        <td>
                          <span className={a.actions}>
                            <Link href={`/admin/posts/${p.id}`} className={a.iconBtn} aria-label={`ویرایش ${p.titleFa}`} title="ویرایش">
                              <Icon name="edit" size={16} />
                            </Link>
                            {postLive(p) ? (
                              <a href={postHref(p.slug)} target="_blank" rel="noopener" className={a.iconBtn} aria-label={`صفحهٔ عمومی ${p.titleFa}`} title="صفحهٔ عمومی">
                                <Icon name="eye" size={16} />
                              </a>
                            ) : (
                              <span className={a.iconBtn} aria-hidden="true" style={{ opacity: 0.35 }} title="هنوز روی سایت نیست">
                                <Icon name="eyeOff" size={16} />
                              </span>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={a.foot}>
              <span>{faDigits(data.total)} مطلب</span>
              <Pagination page={data.page} pages={data.pages} href={href} />
            </div>
          </>
        )}
      </div>
      {catsOpen && (
        <Categories
          list={cats}
          onClose={() => setCatsOpen(false)}
          onChanged={async () => {
            await loadCats();
            await load();
          }}
        />
      )}
    </>
  );
}
