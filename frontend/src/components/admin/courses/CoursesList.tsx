'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { courseHref } from '@/lib/courses';
import { faDigits, timeAgo, tomanShort } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, type CourseStatus } from '@/lib/teaching';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Field, FormError, Input } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Courses.module.css';
import { ReviewButtons } from './Review';
import { useSetQuery, useSearchBox } from '@/lib/hooks';
import { useAll, useApi } from '@/lib/query';

export interface CourseRow {
  id: string;
  slug: string;
  titleFa: string;
  coverUrl: string | null;
  price: string;
  status: CourseStatus;
  submittedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
  instructors: { id: string; fullNameFa: string }[];
  lessons: number;
  seconds: number;
  students: number;
  revenue: string;
  announcedAt: string | null;
  delivery: 'video' | 'in_person';
  presale: boolean;
  startsOn: string | null;
  _count: { waitlist: number };
}
/** today in Tehran, as a pre-sale's promised day is written (YYYY-MM-DD) */
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());

export interface Page {
  items: CourseRow[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<CourseStatus, number>>;
}
const STATUSES: CourseStatus[] = ['in_review', 'published', 'draft', 'changes_requested', 'archived'];

/** «دوره‌ها»: the review queue on top (courses instructors sent in), then every course with its students and income. */
export function CoursesList() {
  const { user } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const status = (STATUSES.includes(params.get('status') as CourseStatus) ? params.get('status') : '') as CourseStatus | '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const [creating, setCreating] = useState(false);
  const canReview = has(user, 'courses.publish');

  const setQuery = useSetQuery();
  const s = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (status) s.set('status', status);
  if (q) s.set('q', q);
  const listQ = useApi<Page>(`/admin/courses?${s}`, { keep: true });
  const queueQ = useApi<Page>('/admin/courses?status=in_review&pageSize=50');
  const { failed, reload: load } = useAll(listQ, queueQ);
  const data = listQ.data;
  const queue = queueQ.data?.items;
  const commitSearch = useCallback((v: string) => setQuery({ q: v || null, page: null }), [setQuery]);
  const [text, setText] = useSearchBox(q, commitSearch);

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  const all = data ? Object.values(data.counts).reduce((x, y) => x + (y ?? 0), 0) : 0;

  return (
    <>
      <AdminHead title="دوره‌ها" crumbs={[{ label: 'دوره‌ها' }]}>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} />
          دورهٔ جدید
        </Button>
      </AdminHead>
      <div className={a.page}>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data || !queue ? (
          <Loading />
        ) : (
          <>
            {queue.length > 0 && (
              <section className={`${a.box} ${styles.queue}`} aria-labelledby="queue-t">
                <div className={a.boxHead}>
                  <h2 id="queue-t">
                    <Icon name="eye" size={18} /> صف بررسی — {faDigits(queue.length)} دوره منتظر تأیید
                  </h2>
                  <Pill tone="copper">در انتظار بررسی</Pill>
                </div>
                <ul className={styles.cards}>
                  {queue.map((c) => (
                    <li key={c.id} className={styles.card}>
                      <div className={styles.cardHead}>
                        <Cover src={c.coverUrl} className={styles.thumb} label="" />
                        <span>
                          <Link href={`/admin/courses/${c.id}`}>
                            <strong>{c.titleFa}</strong>
                          </Link>
                          <small>
                            {c.instructors.map((i) => i.fullNameFa).join('، ') || 'بدون مدرس'}
                            {c.submittedAt ? `، ارسال: ${timeAgo(c.submittedAt)}` : ''}
                          </small>
                        </span>
                      </div>
                      <div className={a.chips}>
                        <span>{faDigits(c.lessons)} درس آماده</span>
                        {c.seconds > 0 && <span>{faDigits(Math.round(c.seconds / 60))} دقیقه ویدیو</span>}
                        <span>{BigInt(c.price) === 0n ? 'رایگان' : `قیمت: ${tomanShort(c.price)} تومان`}</span>
                      </div>
                      <div className={styles.cardActions}>
                        {canReview && <ReviewButtons course={c} onDone={load} size="sm" />}
                        <Link href={`/admin/courses/${c.id}`} className={a.iconBtn} aria-label={`بررسی ${c.titleFa}`} title="باز کردن">
                          <Icon name="eye" size={16} />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className={a.toolbar}>
              <div className={a.tabs} role="group" aria-label="وضعیت">
                <button type="button" aria-pressed={!status} onClick={() => setQuery({ status: null, page: null })}>
                  همه
                  {all ? <b>{faDigits(all)}</b> : null}
                </button>
                {STATUSES.map((s) => (
                  <button key={s} type="button" aria-pressed={status === s} onClick={() => setQuery({ status: s, page: null })}>
                    {STATUS_LABEL[s]}
                    {data.counts[s] ? <b>{faDigits(data.counts[s]!)}</b> : null}
                  </button>
                ))}
              </div>
              <span className={a.grow} />
              <div className={a.search}>
                <Icon name="search" size={16} />
                <Input type="search" aria-label="جستجوی عنوان" placeholder="جستجوی عنوان" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
              </div>
            </div>
            {data.items.length === 0 ? (
              <div className={a.empty}>
                <Icon name="book" size={28} />
                <p>{q || status ? 'دوره‌ای با این فیلترها نیست.' : 'هنوز دوره‌ای ساخته نشده.'}</p>
              </div>
            ) : (
              <>
                <div className={a.tableWrap}>
                  <table className={a.table}>
                    <caption className="sr-only">دوره‌ها</caption>
                    <thead>
                      <tr>
                        <th scope="col">دوره</th>
                        <th scope="col">مدرس</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">دانشجو</th>
                        <th scope="col">درآمد (تومان)</th>
                        <th scope="col">
                          <span className="sr-only">کارها</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <Link href={`/admin/courses/${c.id}`} className={styles.titleCell}>
                              <Cover src={c.coverUrl} className={styles.thumbSm} label="" />
                              <strong>{c.titleFa}</strong>
                            </Link>
                          </td>
                          <td>{c.instructors.map((i) => i.fullNameFa).join('، ') || '—'}</td>
                          <td>
                            <Pill tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Pill>
                            {c.announcedAt && c.status !== 'published' && c.status !== 'archived' && (
                              <Pill tone="copper" dot={false} className={styles.soonPill}>
                                به‌زودی{c._count.waitlist ? ` · ${faDigits(c._count.waitlist)} منتظر` : ''}
                              </Pill>
                            )}
                            {c.presale && c.status !== 'published' && c.status !== 'archived' && (
                              // past its promised day and still not published: late
                              <Pill tone={c.startsOn && c.startsOn.slice(0, 10) < today ? 'danger' : 'copper'} dot={false} className={styles.soonPill}>
                                {c.startsOn && c.startsOn.slice(0, 10) < today ? 'پیش‌فروش، عقب افتاده' : 'پیش‌فروش'}
                              </Pill>
                            )}
                          </td>
                          <td className={a.num}>{c.students ? faDigits(c.students) : '—'}</td>
                          <td className={a.num}>{BigInt(c.revenue) > 0n ? tomanShort(c.revenue) : '—'}</td>
                          <td>
                            <span className={a.actions}>
                              <Link href={`/admin/courses/${c.id}`} className={a.iconBtn} aria-label={`مدیریت ${c.titleFa}`} title="مدیریت دوره">
                                <Icon name="edit" size={16} />
                              </Link>
                              <Link href={`/teach/students?course=${c.id}`} className={a.iconBtn} aria-label={`دانشجوهای ${c.titleFa}`} title="دانشجوها">
                                <Icon name="users" size={16} />
                              </Link>
                              {c.status === 'published' ? (
                                <a href={courseHref(c.slug)} target="_blank" rel="noopener" className={a.iconBtn} aria-label={`صفحهٔ عمومی ${c.titleFa}`} title="صفحهٔ عمومی">
                                  <Icon name="eye" size={16} />
                                </a>
                              ) : (
                                <span className={a.iconBtn} aria-hidden="true" style={{ opacity: 0.35 }}>
                                  <Icon name="eyeOff" size={16} />
                                </span>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={a.foot}>
                  <span>{faDigits(data.total)} دوره</span>
                  <Pagination page={data.page} pages={data.pages} href={href} />
                </div>
              </>
            )}
          </>
        )}
      </div>
      <NewCourse open={creating} onClose={() => setCreating(false)} onCreated={(id) => router.push(`/admin/courses/${id}`)} />
    </>
  );
}

function NewCourse({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    if (title.trim().length < 3) return setErr('اسم دوره حداقل ۳ حرف باشه.');
    setBusy(true);
    try {
      const c = await api<{ id: string }>('/admin/courses', { method: 'POST', json: { titleFa: title.trim() } });
      onCreated(c.id);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      title="دورهٔ جدید"
      footer={
        <>
          <Button onClick={() => void create()} loading={busy}>
            ساخت پیش‌نویس
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <Field label="اسم دوره" required hint="بعد از ساخت، سرفصل‌ها، ویدیوها، قیمت و مدرس رو اضافه کن.">
        {({ id, describedBy }) => (
          <Input
            id={id}
            value={title}
            maxLength={300}
            autoFocus
            aria-describedby={describedBy}
            onChange={(e) => (setTitle(e.target.value), setErr(null))}
            onKeyDown={(e) => e.key === 'Enter' && void create()}
          />
        )}
      </Field>
      <FormError>{err}</FormError>
    </Modal>
  );
}
