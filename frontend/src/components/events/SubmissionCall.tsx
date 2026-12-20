'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { eventHref } from '@/lib/events';
import { dateLong, faDigits, untilText } from '@/lib/fa';
import { useNow } from '@/lib/hooks';
import { Button } from '@/components/ui/Button';
import { Field, FieldSet, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import styles from './SubmissionCall.module.css';
import { useApi } from '@/lib/query';

export interface Submission {
  id: string;
  title: string;
  authors: string | null;
  abstract: string;
  fileUrl: string | null;
  status: 'submitted' | 'accepted' | 'rejected' | 'withdrawn';
  reviewNote: string | null;
  event: { slug: string };
}

const STATUS: Record<Submission['status'], string> = {
  submitted: 'ارسال شد؛ در انتظار داوری',
  accepted: 'پذیرفته شد',
  rejected: 'پذیرفته نشد',
  withdrawn: 'پس گرفته شد',
};
const PDF_MAX = 20 * 1024 * 1024;

/** The call for abstracts / posters of a conference: deadline, and a form to send (or edit) one's own work. */
export function SubmissionCall({ slug, closesAt }: { slug: string; closesAt: string }) {
  const { status } = useAuth();
  const now = useNow(60_000);
  const subs = useApi<Submission[]>(status === 'user' ? '/me/submissions' : null);
  const [saved, setSaved] = useState<Submission | null>(null); // what the form just sent, until the list catches up
  const [open, setOpen] = useState(false);
  const closed = now !== null && new Date(closesAt).getTime() <= now;
  const left = now ? untilText(closesAt, now) : null;

  const mine = status !== 'user' ? null : (saved ?? subs.data?.find((x) => x.event.slug === slug && x.status !== 'withdrawn') ?? null);

  return (
    <section className={styles.call} id="call" aria-labelledby="call-title">
      <span className={styles.icon} aria-hidden="true">
        <Icon name="file" size={24} />
      </span>
      <div className={styles.text}>
        <h2 id="call-title">فراخوان ارسال مقاله و پوستر</h2>
        <p>
          {closed
            ? `مهلت ارسال ${dateLong(closesAt)} تمام شد.`
            : `خلاصهٔ اثر خود را تا ${dateLong(closesAt)} ارسال کنید${left ? ` (${left} دیگر)` : ''}؛ آثار برتر در همایش ارائه می‌شوند.`}
        </p>
        {mine && (
          <p className={styles.mine} data-status={mine.status}>
            <Icon name={mine.status === 'accepted' ? 'check' : 'info'} size={16} />«<bdi>{mine.title}</bdi>» — {STATUS[mine.status]}
            {mine.reviewNote && `: ${mine.reviewNote}`}
          </p>
        )}
      </div>
      {!closed &&
        (status === 'guest' ? (
          <Link href={`/login?next=${encodeURIComponent(`${eventHref(slug)}#call`)}`} className={styles.btn}>
            <Icon name="upload" size={17} />
            ورود و ارسال خلاصه
          </Link>
        ) : (
          (!mine || mine.status === 'submitted') && (
            <button type="button" className={styles.btn} onClick={() => setOpen(true)} disabled={status === 'loading'}>
              <Icon name={mine ? 'edit' : 'upload'} size={17} />
              {mine ? 'ویرایش اثر' : 'ارسال خلاصه'}
            </button>
          )
        ))}
      {open && <SubmitForm slug={slug} current={mine} onClose={() => setOpen(false)} onSaved={(s) => setSaved(s)} />}
    </section>
  );
}

function SubmitForm({ slug, current, onClose, onSaved }: { slug: string; current: Submission | null; onClose: () => void; onSaved: (s: Submission) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(current?.title ?? '');
  const [authors, setAuthors] = useState(current?.authors ?? '');
  const [abstract, setAbstract] = useState(current?.abstract ?? '');
  const [fileUrl, setFileUrl] = useState(current?.fileUrl ?? '');
  const [fileName, setFileName] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setErrs((e) => ({ ...e, file: '' }));
    if (f.type !== 'application/pdf') return setErrs((e) => ({ ...e, file: 'تنها فایل PDF' }));
    if (f.size > PDF_MAX) return setErrs((e) => ({ ...e, file: 'حداکثر حجم ۲۰ مگابایت' }));
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', f);
      const r = await api<{ url: string }>('/me/uploads/submission', { method: 'POST', body });
      setFileUrl(r.url);
      setFileName(f.name);
    } catch (e) {
      setErrs((x) => ({ ...x, file: errorText(e) }));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(null);
    const bad: Record<string, string> = {};
    if (title.trim().length < 5) bad.title = 'عنوان باید دست‌کم ۵ حرف باشد';
    if (abstract.trim().length < 50) bad.abstract = `چکیده باید دست‌کم ۵۰ حرف باشد (اکنون ${faDigits(abstract.trim().length)})`;
    setErrs(bad);
    if (Object.keys(bad).length) return document.getElementById(`sub-${Object.keys(bad)[0]}`)?.focus();
    setBusy(true);
    try {
      const json = { title: title.trim(), authors: authors.trim() || null, abstract: abstract.trim(), fileUrl: fileUrl || null };
      const s = current
        ? await api<Omit<Submission, 'event'>>(`/me/submissions/${current.id}`, { method: 'PATCH', json })
        : await api<Omit<Submission, 'event'>>(`/events/${encodeURIComponent(slug)}/submissions`, { json });
      onSaved({ ...s, event: { slug } });
      toast.ok(current ? 'تغییرات ذخیره شد' : 'اثر شما ارسال شد؛ نتیجهٔ داوری پیامک می‌شود');
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={current ? 'ویرایش اثر' : 'ارسال خلاصهٔ مقاله یا پوستر'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button type="submit" form="sub-form" loading={busy} disabled={uploading}>
            {current ? 'ذخیره' : 'ارسال'}
          </Button>
        </>
      }
    >
      <form id="sub-form" onSubmit={submit} noValidate className={styles.form}>
        <Field label="عنوان" required error={errs.title} id="sub-title">
          {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="نویسندگان" id="sub-authors" hint="با ویرگول جدا کنید؛ نام خود را نیز بنویسید.">
          {(p) => <Input id={p.id} aria-describedby={p.describedBy} value={authors} maxLength={500} onChange={(e) => setAuthors(e.target.value)} />}
        </Field>
        <Field label="چکیده" required error={errs.abstract} id="sub-abstract" hint={`${faDigits(abstract.trim().length)} از ۱۰٬۰۰۰ حرف`}>
          {(p) => (
            <Textarea id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} rows={7} value={abstract} maxLength={10000} onChange={(e) => setAbstract(e.target.value)} />
          )}
        </Field>
        <FieldSet label="فایل کامل یا پوستر (اختیاری)" hint="تنها PDF تا ۲۰ مگابایت" error={errs.file}>
          <div className={styles.file}>
            {fileUrl ? (
              <span className={styles.fileName}>
                <Icon name="file" size={18} />
                <bdi>{fileName || 'فایل پیوست شده'}</bdi>
                <button type="button" onClick={() => setFileUrl('')}>
                  حذف
                </button>
              </span>
            ) : (
              <Button variant="secondary" onClick={() => input.current?.click()} loading={uploading}>
                <Icon name="upload" size={17} />
                انتخاب PDF
              </Button>
            )}
            <input ref={input} type="file" accept="application/pdf,.pdf" hidden aria-label="فایل اثر (PDF)" onChange={(e) => void upload(e.target.files?.[0])} />
          </div>
        </FieldSet>
        <FormError>{err}</FormError>
      </form>
    </Modal>
  );
}
