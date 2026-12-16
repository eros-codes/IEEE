'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { ARTICLE_LABEL, ARTICLE_TONE, type ArticleStatus, type MyArticle } from '@/lib/content-types';
import { faDigits, formatDateTime, timeAgo } from '@/lib/fa';
import { useSetQuery } from '@/lib/hooks';
import { useApi } from '@/lib/query';
import { Pagination } from '../site/Pagination';
import { Button } from '../ui/Button';
import { Field, FormError, Select, Textarea } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead, useBadges } from './AdminShell';
import { Failed } from './Failed';
import a from './admin.module.css';

interface Row extends Omit<MyArticle, 'abstractFa'> {
  abstractFa?: string;
  issueId?: string | null;
  user: { id: string; firstNameFa: string; lastNameFa: string; phone: string; email?: string | null };
  reviewedBy2?: { firstNameFa: string; lastNameFa: string } | null;
}
interface Page {
  items: Row[];
  total: number;
  page: number;
  pages: number;
}
interface Pub {
  id: string;
  pubType: string;
  nameFa: string;
}
interface Issue {
  id: string;
  issueNumber: number;
  titleFa: string;
}

const TABS: ArticleStatus[] = ['received', 'reviewing', 'revision', 'accepted', 'rejected'];
const ACTIONS: { status: 'reviewing' | 'revision' | 'accepted' | 'rejected'; label: string; variant: 'primary' | 'secondary' | 'danger' }[] = [
  { status: 'reviewing', label: 'شروع داوری', variant: 'secondary' },
  { status: 'revision', label: 'درخواست اصلاح', variant: 'secondary' },
  { status: 'accepted', label: 'پذیرش', variant: 'primary' },
  { status: 'rejected', label: 'رد', variant: 'danger' },
];
const name = (u: { firstNameFa: string; lastNameFa: string }) => `${u.firstNameFa} ${u.lastNameFa}`;

/**
 * «مقاله‌های ارسالی»: articles any user sent to the publication. The reviewers open the file, move each one along
 * (the author is texted every time; a revision or a rejection carries a note for them) and place an accepted one in
 * an issue, where it is listed on the issue's page.
 */
export function Articles() {
  const params = useSearchParams();
  const path = usePathname();
  const setQuery = useSetQuery();
  const status = (TABS.includes(params.get('status') as ArticleStatus) ? params.get('status') : 'received') as ArticleStatus;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('id');
  const { data, failed, reload } = useApi<Page>(`/admin/articles?status=${status}&page=${page}&pageSize=20`, { keep: true });
  const current = data?.items.find((r) => r.id === selected) ?? (selected ? null : (data?.items[0] ?? null));

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('id');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `${path}?${s}`;
  };

  return (
    <>
      <AdminHead title="مقاله‌های ارسالی" crumbs={[{ label: 'مقاله‌های ارسالی' }]} />
      <div className={a.page}>
        <div className={a.toolbar}>
          <div className={a.tabs} role="tablist" aria-label="وضعیت مقاله">
            {TABS.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={status === s} onClick={() => setQuery({ status: s === 'received' ? null : s, page: null, id: null }, true)}>
                {ARTICLE_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        {failed ? (
          <Failed text={failed} retry={reload} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="file" size={28} />
            <p>{status === 'received' ? 'مقالهٔ تازه‌ای نرسیده.' : 'موردی نیست.'}</p>
          </div>
        ) : (
          <div className={a.split}>
            <div>
              <div className={a.tableWrap}>
                <table className={a.table}>
                  <caption className="sr-only">مقاله‌ها — {ARTICLE_LABEL[status]}</caption>
                  <thead>
                    <tr>
                      <th scope="col">عنوان</th>
                      <th scope="col">فرستنده</th>
                      <th scope="col">ارسال</th>
                      <th scope="col">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <tr key={r.id} className={a.pick} aria-selected={current?.id === r.id} onClick={() => setQuery({ id: r.id })}>
                        <td>
                          <button type="button" className={a.rowBtn} onClick={(e) => (e.stopPropagation(), setQuery({ id: r.id }))}>
                            <strong>{r.titleFa}</strong>
                          </button>
                        </td>
                        <td className={a.nowrap}>{name(r.user)}</td>
                        <td className={a.num} title={formatDateTime(r.createdAt)}>
                          {timeAgo(r.createdAt)}
                        </td>
                        <td>
                          <Pill tone={ARTICLE_TONE[r.status]}>{ARTICLE_LABEL[r.status]}</Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={a.foot} style={{ paddingTop: 12 }}>
                <span>{faDigits(data.total)} مقاله</span>
                <Pagination page={data.page} pages={data.pages} href={href} />
              </div>
            </div>
            {current && <Detail key={current.id} id={current.id} onChanged={reload} />}
          </div>
        )}
      </div>
    </>
  );
}

function Detail({ id, onChanged }: { id: string; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const { refresh } = useBadges();
  const { data: r, reload } = useApi<Row>(`/admin/articles/${id}`);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!r) return <Loading />;
  const text = note ?? r.editorNote ?? '';
  const act = async (status: (typeof ACTIONS)[number]['status']) => {
    if ((status === 'revision' || status === 'rejected') && !text.trim()) return setErr('برای اصلاح یا رد، توضیحی برای نویسنده بنویس');
    setBusy(status);
    setErr(null);
    try {
      await api(`/admin/articles/${r.id}/status`, { json: { status, note: text.trim() || undefined } });
      toast.ok(`وضعیت: ${ARTICLE_LABEL[status]} (به نویسنده پیامک شد)`);
      refresh();
      await reload();
      await onChanged();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(null);
    }
  };

  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={r.titleFa}>
      <div className={a.boxHead}>
        <h2>{r.titleFa}</h2>
        <Pill tone={ARTICLE_TONE[r.status]}>{ARTICLE_LABEL[r.status]}</Pill>
      </div>
      <dl className={a.dl}>
        <div>
          <dt>نویسنده‌ها</dt>
          <dd>{r.authors}</dd>
        </div>
        <div>
          <dt>فرستنده</dt>
          <dd>
            {name(r.user)} · <span className="mono ltr">{r.user.phone}</span>
          </dd>
        </div>
        <div>
          <dt>ارسال / آخرین نسخه</dt>
          <dd>
            {formatDateTime(r.createdAt)} / {formatDateTime(r.updatedAt)}
          </dd>
        </div>
        {r.keywords && (
          <div>
            <dt>کلیدواژه‌ها</dt>
            <dd>{r.keywords}</dd>
          </div>
        )}
      </dl>
      <a href={r.fileUrl} target="_blank" rel="noopener noreferrer" className={a.small} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
        <Icon name="file" size={16} />
        <bdi>{r.fileName}</bdi> ({faDigits((r.fileSize / 1024 / 1024).toFixed(1))} مگابایت)
      </a>
      {r.abstractFa && (
        <blockquote className={a.note} style={{ margin: 0, whiteSpace: 'pre-line' }}>
          {r.abstractFa}
        </blockquote>
      )}
      {r.reviewedBy2 && r.reviewedAt && (
        <p className={a.small}>
          آخرین بررسی: {name(r.reviewedBy2)} — {formatDateTime(r.reviewedAt)}
        </p>
      )}
      <Field label="یادداشت برای نویسنده" hint="برای «درخواست اصلاح» و «رد» لازمه؛ در پنل نویسنده نمایش داده می‌شه">
        {({ id: fid, describedBy }) => (
          <Textarea id={fid} rows={3} maxLength={3000} aria-describedby={describedBy} value={text} onChange={(e) => (setNote(e.target.value), setErr(null))} />
        )}
      </Field>
      <FormError>{err}</FormError>
      <div className={a.toolbar} style={{ flexWrap: 'wrap' }}>
        {ACTIONS.filter((x) => x.status !== r.status).map((x) => (
          <Button key={x.status} size="sm" variant={x.variant} loading={busy === x.status} disabled={busy !== null} onClick={() => void act(x.status)}>
            {x.label}
          </Button>
        ))}
      </div>
      {r.status === 'accepted' && <IssuePick row={r} onDone={reload} />}
    </aside>
  );
}

/** Place an accepted article in an issue of one of the magazines (or take it out). */
function IssuePick({ row, onDone }: { row: Row; onDone: () => Promise<unknown> }) {
  const toast = useToast();
  const pubs = (useApi<Pub[]>('/admin/publications').data ?? []).filter((p) => p.pubType === 'magazine');
  const [pub, setPub] = useState<string>('');
  const pubId = pub || pubs[0]?.id || '';
  const issues = useApi<Issue[]>(pubId ? `/admin/publications/${pubId}/issues` : null).data ?? [];
  const [busy, setBusy] = useState(false);
  const save = async (issueId: string | null) => {
    setBusy(true);
    try {
      await api(`/admin/articles/${row.id}/issue`, { method: 'PUT', json: { issueId } });
      toast.ok(issueId ? 'مقاله در شماره قرار گرفت' : 'مقاله از شماره بیرون رفت');
      await onDone();
    } catch (x) {
      toast.error(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      {row.issue ? (
        <p className={a.small}>
          در {row.issue.publication.nameFa}، شمارهٔ {faDigits(row.issue.issueNumber)} ({row.issue.titleFa}){' '}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save(null)}>
            بیرون آوردن از شماره
          </Button>
        </p>
      ) : pubs.length === 0 ? (
        <p className={a.small}>هنوز نشریه‌ای (مجله) تعریف نشده.</p>
      ) : (
        <div className={a.toolbar} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          {pubs.length > 1 && (
            <Field label="نشریه">
              {({ id }) => (
                <Select id={id} value={pubId} onChange={(e) => setPub(e.target.value)}>
                  {pubs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameFa}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label="قرار دادن در شماره">
            {({ id }) => (
              <Select id={id} value="" disabled={busy || !issues.length} onChange={(e) => e.target.value && void save(e.target.value)}>
                <option value="">{issues.length ? 'انتخاب شماره…' : 'شماره‌ای نیست'}</option>
                {issues.map((i) => (
                  <option key={i.id} value={i.id}>
                    شمارهٔ {faDigits(i.issueNumber)} — {i.titleFa}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}
    </div>
  );
}
