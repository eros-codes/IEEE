'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { downloadCsv } from '@/lib/admin';
import { SUBMISSION_LABEL, SUBMISSION_TONE, type AdminEvent, type AdminSubmission, type SubmissionStatus } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import { dateShort, faDigits, formatDateTime, formatJalali, toLatinDigits } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Field, FormError, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { EventFrame } from './EventFrame';
import styles from './Submissions.module.css';
import { useAdopt, useApi } from '@/lib/query';

const TABS: { value: SubmissionStatus | ''; label: string }[] = [
  { value: '', label: 'همه' },
  { value: 'submitted', label: 'در انتظار' },
  { value: 'accepted', label: 'پذیرفته' },
  { value: 'rejected', label: 'رد شده' },
];

const submissionsPath = (eventId: string) => `/admin/events/${eventId}/submissions`;

export function Submissions({ id }: { id: string }) {
  // the same cached list the review below shows (one request), for the CSV button in the header
  const list = useApi<AdminSubmission[]>(submissionsPath(id)).data;
  return (
    <EventFrame
      id={id}
      tab="submissions"
      title="داوری آثار"
      actions={(e) => (
        <Button
          variant="secondary"
          size="sm"
          disabled={!list?.length}
          onClick={() =>
            list &&
            downloadCsv(`submissions-${e.slug}`, [
              ['عنوان', 'نویسنده‌ها', 'ارسال‌کننده', 'موبایل', 'ایمیل', 'تاریخ ارسال', 'وضعیت', 'یادداشت داوری', 'فایل'],
              ...list.map((s) => [
                s.title,
                s.authors,
                `${s.user.firstNameFa} ${s.user.lastNameFa}`,
                s.user.phone,
                s.user.email,
                toLatinDigits(formatJalali(s.createdAt)),
                SUBMISSION_LABEL[s.status],
                s.reviewNote,
                s.fileUrl,
              ]),
            ])
          }
        >
          <Icon name="download" size={15} />
          خروجی Excel
        </Button>
      )}
    >
      {(e) => <Review event={e} />}
    </EventFrame>
  );
}

/** Abstracts and posters sent through the event's call: read each one, accept or reject it (the author gets an SMS). */
function Review({ event }: { event: AdminEvent }) {
  const toast = useToast();
  const [tab, setTab] = useState<SubmissionStatus | ''>('submitted');
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'accepted' | 'rejected' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: all, failed, reload: load } = useApi<AdminSubmission[]>(submissionsPath(event.id));

  const visible = (all ?? []).filter((s) => (tab ? s.status === tab : s.status !== 'withdrawn'));
  const current = visible.find((s) => s.id === sel) ?? visible[0] ?? null;
  // the note box shows the chosen submission's saved note: again when another one is chosen or the note changed
  // (a string key: it changes exactly when the chosen id or its saved note does)
  useAdopt(JSON.stringify([current?.id ?? null, current?.reviewNote ?? null]), () => {
    setNote(current?.reviewNote ?? '');
    setErr(null);
  });

  const decide = async (status: 'accepted' | 'rejected') => {
    if (!current) return;
    setBusy(status);
    setErr(null);
    try {
      await api(`/admin/submissions/${current.id}/review`, { method: 'POST', json: { status, reviewNote: note.trim() || null } });
      toast.ok(status === 'accepted' ? 'اثر پذیرفته شد و به نویسنده پیامک رفت' : 'اثر رد شد و به نویسنده پیامک رفت');
      // move on to the next one waiting
      const next = visible.find((s) => s.id !== current.id && s.status === 'submitted');
      setSel(next?.id ?? current.id);
      await load();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!all) return <Loading />;
  const count = (s: SubmissionStatus | '') => (s ? all.filter((x) => x.status === s).length : all.filter((x) => x.status !== 'withdrawn').length);
  return (
    <>
      <p className={a.small}>
        مهلت ارسال: {event.submissionsCloseAt ? formatDateTime(event.submissionsCloseAt) : '—'}
        {event.submissionsCloseAt && new Date(event.submissionsCloseAt) < new Date() ? ' (تموم شده)' : ''}
      </p>
      {all.length === 0 ? (
        <div className={a.empty}>
          <Icon name="file" size={28} />
          <p>هنوز اثری ارسال نشده.</p>
        </div>
      ) : (
        <div className={styles.layout}>
          <div className={`${a.box} ${styles.listBox}`}>
            <div className={a.tabs} role="group" aria-label="وضعیت">
              {TABS.map((t) => (
                <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => (setTab(t.value), setSel(null))}>
                  {t.label}
                  <b>{faDigits(count(t.value))}</b>
                </button>
              ))}
            </div>
            {visible.length === 0 ? (
              <p className={a.small}>موردی نیست.</p>
            ) : (
              <ul className={styles.list}>
                {visible.map((s) => (
                  <li key={s.id}>
                    <button type="button" className={styles.item} aria-current={current?.id === s.id ? 'true' : undefined} onClick={() => setSel(s.id)}>
                      <span>
                        <strong>{s.title}</strong>
                        <small>
                          {s.authors || `${s.user.firstNameFa} ${s.user.lastNameFa}`} · {dateShort(s.createdAt)}
                        </small>
                      </span>
                      <Pill tone={SUBMISSION_TONE[s.status]}>{SUBMISSION_LABEL[s.status]}</Pill>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {current && (
            <article className={a.box} aria-labelledby="sub-t">
              <div className={styles.head}>
                <div>
                  <h2 id="sub-t">{current.title}</h2>
                  <p className={a.small}>
                    {current.authors ? `${current.authors} · ` : ''}ارسال {current.user.firstNameFa} {current.user.lastNameFa} (<span className="ltr">{current.user.phone}</span>) ·{' '}
                    {formatDateTime(current.createdAt)}
                  </p>
                </div>
                <Pill tone={SUBMISSION_TONE[current.status]}>{SUBMISSION_LABEL[current.status]}</Pill>
              </div>
              <h3 className={styles.h3}>چکیده</h3>
              <p className={styles.abstract} dir="auto">
                {current.abstract}
              </p>
              {current.fileUrl && (
                <a href={current.fileUrl} target="_blank" rel="noopener noreferrer" className={styles.file}>
                  <Icon name="file" size={18} />
                  <span>فایل ضمیمه (PDF)</span>
                  <strong>دانلود</strong>
                </a>
              )}
              {current.status === 'withdrawn' ? (
                <p className={a.small}>نویسنده این اثر رو پس گرفته.</p>
              ) : (
                <>
                  {current.reviewedAt && (
                    <p className={a.small}>
                      {current.status === 'accepted' ? 'پذیرفته' : 'رد'} شده
                      {current.reviewedBy2 ? ` توسط ${current.reviewedBy2.firstNameFa} ${current.reviewedBy2.lastNameFa}` : ''} — {formatDateTime(current.reviewedAt)}. می‌تونی
                      تصمیم رو عوض کنی؛ پیامک دوباره فرستاده می‌شه.
                    </p>
                  )}
                  <Field label="یادداشت داوری" hint="برای نویسنده توی پنل کاربریش نشون داده می‌شه (اختیاری)">
                    {({ id, describedBy }) => <Textarea id={id} rows={3} maxLength={500} aria-describedby={describedBy} value={note} onChange={(e) => setNote(e.target.value)} />}
                  </Field>
                  <FormError>{err}</FormError>
                  <div className={a.toolbar}>
                    <Button onClick={() => void decide('accepted')} loading={busy === 'accepted'} disabled={!!busy}>
                      <Icon name="check" size={16} />
                      پذیرش
                    </Button>
                    <Button variant="danger" onClick={() => void decide('rejected')} loading={busy === 'rejected'} disabled={!!busy}>
                      <Icon name="x" size={16} />
                      رد
                    </Button>
                  </div>
                </>
              )}
            </article>
          )}
        </div>
      )}
    </>
  );
}
