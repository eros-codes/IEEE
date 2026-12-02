'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { eventPill, taken, type AdminEventRow, type EventStatus } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import type { EventType } from '@/lib/content-types';
import { TYPE_FILTERS, TYPE_LABEL, eventHref } from '@/lib/events';
import { dateRange, faDigits, isFree, toman } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Events.module.css';

interface Page {
  items: AdminEventRow[];
  total: number;
  page: number;
  pages: number;
}
const STATUSES: { value: EventStatus | ''; label: string }[] = [
  { value: '', label: 'همه' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'published', label: 'منتشرشده' },
  { value: 'cancelled', label: 'لغوشده' },
];

/** «رویدادها»: every event this person may manage, newest first, with filters by status and type. */
export function EventsList() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const status = (STATUSES.some((s) => s.value === params.get('status')) ? params.get('status') : '') as EventStatus | '';
  const type = (TYPE_FILTERS.some((t) => t.value === params.get('type')) ? params.get('type') : '') as EventType | '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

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
      if (q) s.set('q', q);
      setData(await api<Page>(`/admin/events?${s}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [status, type, page, q]);
  useEffect(() => void load(), [load]);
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

  return (
    <>
      <AdminHead title="رویدادها" crumbs={[{ label: 'رویدادها' }]}>
        <ButtonLink href="/admin/events/new" size="sm">
          <Icon name="plus" size={16} />
          رویداد جدید
        </ButtonLink>
      </AdminHead>
      <div className={a.page}>
        <div className={a.toolbar}>
          <div className={a.tabs} role="group" aria-label="وضعیت">
            {STATUSES.map((s) => (
              <button key={s.value} type="button" aria-pressed={status === s.value} onClick={() => setQuery({ status: s.value || null, page: null })}>
                {s.label}
              </button>
            ))}
          </div>
          <div className={styles.typeFilter}>
            <Select aria-label="نوع رویداد" value={type} onChange={(e) => setQuery({ type: e.target.value || null, page: null })}>
              {TYPE_FILTERS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.value ? t.label : 'همهٔ نوع‌ها'}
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
            <Icon name="ticket" size={28} />
            <p>{q || status || type ? 'رویدادی با این فیلترها پیدا نشد.' : 'هنوز رویدادی نساختی.'}</p>
            {!q && !status && !type && (
              <ButtonLink href="/admin/events/new" size="sm">
                <Icon name="plus" size={16} />
                ساخت اولین رویداد
              </ButtonLink>
            )}
          </div>
        ) : (
          <>
            <div className={a.tableWrap}>
              <table className={a.table}>
                <caption className="sr-only">رویدادها</caption>
                <thead>
                  <tr>
                    <th scope="col">رویداد</th>
                    <th scope="col">نوع</th>
                    <th scope="col">تاریخ</th>
                    <th scope="col">ثبت‌نام</th>
                    <th scope="col">قیمت</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">
                      <span className="sr-only">کارها</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => {
                    const [label, tone] = eventPill(e);
                    const n = taken(e.registrations);
                    return (
                      <tr key={e.id}>
                        <td>
                          <Link href={`/admin/events/${e.id}`} className={styles.titleCell}>
                            <Cover src={e.coverUrl} className={styles.thumb} label="" />
                            <strong>{e.titleFa}</strong>
                          </Link>
                        </td>
                        <td className={a.nowrap}>
                          {TYPE_LABEL[e.eventType]}
                          {e.isTeamBased ? ' · تیمی' : ''}
                          {e.isOnline ? ' · آنلاین' : ''}
                        </td>
                        <td className={a.nowrap}>{dateRange(e.startsAt, e.endsAt, false)}</td>
                        <td className={a.num}>
                          {faDigits(n)}
                          {e.capacity ? `/${faDigits(e.capacity)}` : ''}
                          {e.registrations.waitlisted ? <small className={styles.wait}> +{faDigits(e.registrations.waitlisted)} انتظار</small> : null}
                        </td>
                        <td className={a.num}>{isFree(e.price) ? 'رایگان' : toman(e.price, false)}</td>
                        <td>
                          <Pill tone={tone}>{label}</Pill>
                        </td>
                        <td>
                          <span className={a.actions}>
                            <Link href={`/admin/events/${e.id}`} className={a.iconBtn} aria-label={`ویرایش ${e.titleFa}`} title="ویرایش">
                              <Icon name="edit" size={16} />
                            </Link>
                            <Link href={`/admin/events/${e.id}/registrations`} className={a.iconBtn} aria-label={`ثبت‌نام‌های ${e.titleFa}`} title="ثبت‌نام‌ها">
                              <Icon name="users" size={16} />
                            </Link>
                            {e.status !== 'draft' ? (
                              <a href={eventHref(e.slug)} target="_blank" rel="noopener" className={a.iconBtn} aria-label={`صفحهٔ عمومی ${e.titleFa}`} title="صفحهٔ عمومی">
                                <Icon name="eye" size={16} />
                              </a>
                            ) : (
                              <span className={a.iconBtn} aria-hidden="true" style={{ opacity: 0.35 }} title="پیش‌نویس صفحهٔ عمومی ندارد">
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
              <span>{faDigits(data.total)} رویداد · قیمت‌ها به تومان</span>
              <Pagination page={data.page} pages={data.pages} href={href} />
            </div>
          </>
        )}
      </div>
    </>
  );
}
