'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { ARTICLE_LABEL, ARTICLE_TONE, type MyArticle } from '@/lib/content-types';
import { faDigits, formatDateTime } from '@/lib/fa';
import { itemHref } from '@/lib/publications';
import { useApi } from '@/lib/query';
import { Button } from '@/components/ui/Button';
import { Field, FieldSet, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { PageHead, Panel } from './AccountShell';
import styles from './MyArticles.module.css';

const MAX = 20 * 1024 * 1024;
const OPEN = ['received', 'reviewing', 'revision'];
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const size = (n: number) => `${faDigits((n / 1024 / 1024).toFixed(1))} مگابایت`;

/**
 * «مقاله‌ها»: send an article to the publication (PDF or Word .docx), follow where it is, send a new version when the
 * editors ask for a revision, or withdraw it. An accepted article shows the issue it appears in.
 */
export function MyArticles() {
  const { data: list, failed, reload } = useApi<MyArticle[]>('/me/articles');
  const [editing, setEditing] = useState<MyArticle | 'new' | null>(null);
  const open = list?.filter((a) => OPEN.includes(a.status)).length ?? 0;

  return (
    <>
      <PageHead title="مقاله‌ها">
        <Button size="sm" onClick={() => setEditing('new')} disabled={open >= 3}>
          <Icon name="plus" size={16} />
          ارسال مقاله
        </Button>
      </PageHead>
      {failed ? (
        <Panel>
          <p>{failed}</p>
          <Button variant="secondary" onClick={reload}>
            تلاش دوباره
          </Button>
        </Panel>
      ) : !list ? (
        <Loading />
      ) : list.length === 0 ? (
        <Panel title="مقالهٔ خود را برای نشریه ارسال کنید">
          <p className={styles.lead}>
            مقاله‌های علمی، مروری یا تجربه‌های فنی خود را برای نشریهٔ IEEE دانشگاه تبریز ارسال کنید. تیم نشریه آن‌ها را داوری می‌کند، هر تغییر وضعیت پیامک می‌شود و مقالهٔ پذیرفته‌شده
            در یکی از شماره‌ها منتشر می‌شود.
          </p>
          <ul className={styles.rules}>
            <li>فایل PDF یا Word (‎.docx‎)، حداکثر ۲۰ مگابایت</li>
            <li>عنوان، نام نویسندگان و یک چکیدهٔ کوتاه</li>
            <li>فایل تنها برای خودتان و تیم داوری نشریه قابل مشاهده است</li>
          </ul>
          <div>
            <Button onClick={() => setEditing('new')}>ارسال اولین مقاله</Button>
          </div>
        </Panel>
      ) : (
        <div className={styles.list}>
          {open >= 3 && <p className={styles.small}>سه مقالهٔ در حال بررسی دارید؛ تا مشخص شدن نتیجهٔ یکی از آن‌ها، امکان ارسال مقالهٔ جدید وجود ندارد.</p>}
          {list.map((a) => (
            <Item key={a.id} a={a} onEdit={() => setEditing(a)} onChanged={reload} />
          ))}
        </div>
      )}
      {editing && (
        <ArticleForm
          current={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      )}
    </>
  );
}

function Item({ a, onEdit, onChanged }: { a: MyArticle; onEdit: () => void; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    setBusy(true);
    try {
      await api(`/me/articles/${a.id}`, { method: 'DELETE' });
      toast.ok('انصراف شما از ارسال مقاله ثبت شد');
      setConfirm(false);
      await onChanged();
    } catch (x) {
      toast.error(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title={a.titleFa} actions={<Pill tone={ARTICLE_TONE[a.status]}>{ARTICLE_LABEL[a.status]}</Pill>}>
      <p className={styles.meta}>
        {a.authors} · ارسال {formatDateTime(a.createdAt)}
        {a.reviewedAt ? ` · آخرین بررسی ${formatDateTime(a.reviewedAt)}` : ''}
      </p>
      <p className={styles.file}>
        <Icon name="file" size={16} />
        <a href={a.fileUrl} target="_blank" rel="noopener noreferrer">
          <bdi>{a.fileName}</bdi>
        </a>
        <small>{size(a.fileSize)}</small>
      </p>
      {a.editorNote && (a.status === 'revision' || a.status === 'rejected') && (
        <div className={styles.note} role="status">
          <strong>{a.status === 'revision' ? 'اصلاحاتی که تیم نشریه خواسته:' : 'نظر تیم نشریه:'}</strong>
          <p>{a.editorNote}</p>
        </div>
      )}
      {a.status === 'accepted' && (
        <p className={styles.small}>
          {a.issue ? (
            <>
              منتشرشده در{' '}
              <Link href={itemHref(a.issue.publication.slug, a.issue.slug)}>
                {a.issue.publication.nameFa}، شمارهٔ {faDigits(a.issue.issueNumber)}
              </Link>
            </>
          ) : (
            'مقالهٔ شما پذیرفته شد و در یکی از شماره‌های آینده منتشر می‌شود.'
          )}
        </p>
      )}
      {OPEN.includes(a.status) && (
        <div className={styles.acts}>
          {(a.status === 'revision' || a.status === 'received') && (
            <Button size="sm" variant={a.status === 'revision' ? 'primary' : 'secondary'} onClick={onEdit}>
              <Icon name="edit" size={15} />
              {a.status === 'revision' ? 'ارسال نسخهٔ اصلاح‌شده' : 'ویرایش'}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
            انصراف از ارسال
          </Button>
        </div>
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        busy={busy}
        title="انصراف از ارسال مقاله"
        footer={
          <>
            <Button variant="danger" loading={busy} onClick={() => void withdraw()}>
              انصراف می‌دهم
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>
              خیر، بماند
            </Button>
          </>
        }
      >
        <p>«{a.titleFa}» از صف داوری نشریه خارج می‌شود. بعداً می‌توانید دوباره آن را ارسال کنید.</p>
      </Modal>
    </Panel>
  );
}

function ArticleForm({ current, onClose, onSaved }: { current: MyArticle | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(current?.titleFa ?? '');
  const [authors, setAuthors] = useState(current?.authors ?? '');
  const [abstract, setAbstract] = useState(current?.abstractFa ?? '');
  const [keywords, setKeywords] = useState(current?.keywords ?? '');
  // a revision needs a new file
  const keep = current && current.status !== 'revision';
  const [file, setFile] = useState<{ url: string; name: string } | null>(keep ? { url: current.fileUrl, name: current.fileName } : null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setErrs((e) => ({ ...e, file: '' }));
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.doc') || lower.endsWith('.docm')) return setErrs((e) => ({ ...e, file: 'فایل Word را با پسوند ‎.docx‎ ذخیره کنید (بدون ماکرو)' }));
    if (!(f.type === 'application/pdf' || f.type === DOCX || lower.endsWith('.pdf') || lower.endsWith('.docx')))
      return setErrs((e) => ({ ...e, file: 'تنها PDF یا Word (‎.docx‎)' }));
    if (f.size > MAX) return setErrs((e) => ({ ...e, file: 'حداکثر حجم ۲۰ مگابایت' }));
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', f);
      const r = await api<{ url: string }>('/me/uploads/article', { method: 'POST', body });
      setFile({ url: r.url, name: f.name.slice(0, 200) });
    } catch (e) {
      setErrs((x) => ({ ...x, file: errorText(e) }));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = 'عنوان باید دست‌کم ۵ حرف باشد';
    if (authors.trim().length < 3) next.authors = 'نام نویسندگان را وارد کنید';
    if (abstract.trim().length < 50) next.abstract = 'چکیده باید دست‌کم ۵۰ حرف باشد';
    if (!file) next.file = current?.status === 'revision' ? 'نسخهٔ اصلاح‌شده را بارگذاری کنید' : 'فایل مقاله را بارگذاری کنید';
    setErrs(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    setErr(null);
    try {
      const json = {
        titleFa: title.trim(),
        authors: authors.trim(),
        abstractFa: abstract.trim(),
        keywords: keywords.trim() || undefined,
        fileUrl: file!.url,
        fileName: file!.name,
      };
      if (current) await api(`/me/articles/${current.id}`, { method: 'PUT', json });
      else await api('/me/articles', { json });
      toast.ok(current ? 'نسخهٔ جدید برای نشریه ارسال شد' : 'مقالهٔ شما برای نشریه ارسال شد');
      await onSaved();
    } catch (x) {
      setErr(errorText(x));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={busy}
      title={current ? (current.status === 'revision' ? 'ارسال نسخهٔ اصلاح‌شده' : 'ویرایش مقاله') : 'ارسال مقاله برای نشریه'}
      footer={
        <>
          <Button type="submit" form="article-form" loading={busy} disabled={uploading}>
            {current ? 'ارسال نسخهٔ جدید' : 'ارسال مقاله'}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <form id="article-form" className={styles.form} onSubmit={submit} noValidate>
        {current?.status === 'revision' && current.editorNote && (
          <div className={styles.note}>
            <strong>اصلاحات خواسته‌شده:</strong>
            <p>{current.editorNote}</p>
          </div>
        )}
        <Field label="عنوان مقاله" required error={errs.title}>
          {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="نویسندگان" required error={errs.authors} hint="همان‌گونه که باید چاپ شود؛ برای نمونه «سارا احمدی، علی رضایی»">
          {(p) => <Input id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} value={authors} maxLength={500} onChange={(e) => setAuthors(e.target.value)} />}
        </Field>
        <Field label="چکیده" required error={errs.abstract} hint={`${faDigits(abstract.trim().length)} از ۵٬۰۰۰ حرف`}>
          {(p) => (
            <Textarea id={p.id} aria-describedby={p.describedBy} invalid={p.invalid} rows={6} value={abstract} maxLength={5000} onChange={(e) => setAbstract(e.target.value)} />
          )}
        </Field>
        <Field label="کلیدواژه‌ها" hint="اختیاری">
          {(p) => <Input id={p.id} aria-describedby={p.describedBy} value={keywords} maxLength={300} onChange={(e) => setKeywords(e.target.value)} />}
        </Field>
        <FieldSet label="فایل مقاله" required hint="PDF یا Word (‎.docx‎) تا ۲۰ مگابایت؛ فایل دارای ماکرو پذیرفته نمی‌شود" error={errs.file}>
          <div className={styles.upload}>
            {file ? (
              <span className={styles.file}>
                <Icon name="file" size={18} />
                <bdi>{file.name}</bdi>
                <button type="button" onClick={() => setFile(null)}>
                  تعویض
                </button>
              </span>
            ) : (
              <Button variant="secondary" onClick={() => input.current?.click()} loading={uploading}>
                <Icon name="upload" size={17} />
                انتخاب فایل
              </Button>
            )}
            <input
              ref={input}
              type="file"
              accept={`application/pdf,.pdf,${DOCX},.docx`}
              hidden
              aria-label="فایل مقاله (PDF یا Word)"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
          </div>
        </FieldSet>
        <p className={styles.small}>
          با ارسال، تأیید می‌کنید که نوشته متعلق به خودتان (و نویسندگان همکار) است، حق دیگری را نقض نمی‌کند و اجازهٔ انتشار آن را در نشریه می‌دهید (
          <Link href="/terms#articles" target="_blank">
            قوانین نشریه
          </Link>
          ).
        </p>
        <FormError>{err}</FormError>
      </form>
    </Modal>
  );
}
