'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { POST_TYPE_LABEL, SLUG_HINT, SLUG_RE, postLive, postPill, type AdminCategory, type AdminPost, type PostStatus, type PostType } from '@/lib/admin-content';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits, formatDateTime } from '@/lib/fa';
import { postHref } from '@/lib/posts';
import { Button, ButtonLink } from '../../ui/Button';
import { Field, FormError, Input, Select, Switch, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { RichEditor } from '../../ui/RichEditor';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { DateTimeField, UploadField, fromDateTime, toDateTime, type DateTime } from '../fields';
import styles from '../Content.module.css';
import { SaveBar } from '../SaveBar';
import { useAdopt, useApi } from '@/lib/query';

interface Form {
  postType: PostType;
  titleFa: string;
  titleEn: string;
  summaryFa: string;
  summaryEn: string;
  bodyFa: string;
  bodyEn: string;
  coverUrl: string | null;
  categoryId: string;
  relatedEventId: string;
  isFeatured: boolean;
  status: PostStatus;
  publishedAt: DateTime;
  tags: string[];
  slug: string;
}
const toForm = (p: AdminPost | null): Form => ({
  postType: p?.postType ?? 'news',
  titleFa: p?.titleFa ?? '',
  titleEn: p?.titleEn ?? '',
  summaryFa: p?.summaryFa ?? '',
  summaryEn: p?.summaryEn ?? '',
  bodyFa: p?.bodyFa ?? '',
  bodyEn: p?.bodyEn ?? '',
  coverUrl: p?.coverUrl ?? null,
  categoryId: p?.categoryId ?? '',
  relatedEventId: p?.relatedEventId ?? '',
  isFeatured: p?.isFeatured ?? false,
  status: p?.status ?? 'draft',
  publishedAt: toDateTime(p?.publishedAt),
  tags: p?.tags.map((t) => t.nameFa) ?? [],
  slug: p?.slug ?? '',
});
/** The editor's HTML is empty when it has no text and no picture. */
const emptyHtml = (h: string) => !h.replace(/<img\b[^>]*>/gi, 'x').replace(/<[^>]+>|&nbsp;|\s/g, '');

type EventOption = { id: string; titleFa: string; startsAt: string };

/** `/admin/posts/new` and `/admin/posts/:id`: one editor for news and blog posts. */
export function PostEditor({ id }: { id?: string }) {
  const toast = useToast();
  const router = useRouter();
  const [post, setPost] = useState<AdminPost | null>(null);
  const [f, setF] = useState<Form>(() => toForm(null));
  const [dirty, setDirty] = useState(false);
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const catsQ = useApi<AdminCategory[]>('/admin/post-categories');
  const eventsQ = useApi<{ items: EventOption[] }>('/events?when=all&pageSize=100');
  const cats = useMemo(() => catsQ.data ?? [], [catsQ.data]);
  const events = useMemo(() => [...(eventsQ.data?.items ?? [])].reverse(), [eventsQ.data]);
  const [tagText, setTagText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const reset = useCallback((p: AdminPost) => {
    setPost(p);
    setF(toForm(p));
    setDirty(false);
    setErrors({});
  }, []);
  const stored = useApi<AdminPost>(id ? `/admin/posts/${id}` : null, { manual: true, why: (e) => (e instanceof ApiError && e.status === 404 ? 'این مطلب پیدا نشد.' : null) });
  const { failed, reload: load } = stored;
  const loading = stored.loading;
  useAdopt(stored.data, reset); // the form starts from the stored post (and again after a reload)
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
    setErrors((e) => (e[k] ? { ...e, [k]: '' } : e));
    setFormErr(null);
  };
  const addTag = (raw: string) => {
    const names = raw
      .split(/[,،\n]/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    if (!names.length) return;
    const next = [...f.tags];
    for (const n of names) if (!next.includes(n) && n.length <= 100 && next.length < 15) next.push(n);
    set('tags', next);
    setTagText('');
  };

  const build = (): { body?: Record<string, unknown>; errors: Record<string, string> } => {
    const er: Record<string, string> = {};
    const title = f.titleFa.trim();
    if (title.length < 3) er.titleFa = 'عنوان حداقل سه حرف';
    if (emptyHtml(f.bodyFa)) er.bodyFa = 'متن مطلب خالیه';
    const slug = f.slug.trim();
    if (slug && !SLUG_RE.test(slug)) er.slug = SLUG_HINT;
    const at = fromDateTime(f.publishedAt);
    if (at === 'bad') er.publishedAt = 'تاریخ مثل ۱۴۰۵/۰۹/۱۴ و ساعت مثل ۱۸:۳۰';
    else if (f.status === 'scheduled' && (!at || Date.parse(at) <= Date.now())) er.publishedAt = 'برای زمان‌بندی یه زمان در آینده لازمه';
    else if (f.status === 'published' && at && Date.parse(at) > Date.now() + 60_000) er.publishedAt = 'این زمان هنوز نرسیده؛ وضعیت رو «زمان‌بندی‌شده» بذار یا زمان رو خالی کن';
    if (Object.keys(er).length) {
      if (er.titleFa || er.bodyFa) setLang('fa');
      return { errors: er };
    }
    const body: Record<string, unknown> = {
      postType: f.postType,
      titleFa: title,
      titleEn: f.titleEn.trim() || null,
      summaryFa: f.summaryFa.trim() || null,
      summaryEn: f.summaryEn.trim() || null,
      bodyFa: f.bodyFa,
      bodyEn: emptyHtml(f.bodyEn) ? null : f.bodyEn,
      coverUrl: f.coverUrl,
      categoryId: f.categoryId || null,
      relatedEventId: f.relatedEventId || null,
      isFeatured: f.isFeatured,
      status: f.status,
      publishedAt: at as string | null,
      tags: f.tags,
    };
    if (slug && slug !== post?.slug) body.slug = slug;
    return { body, errors: er };
  };

  const save = async () => {
    const { body, errors: er } = build();
    if (!body) {
      setErrors(er);
      setFormErr('چند مورد رو باید درست کنی؛ با رنگ قرمز مشخص شدن.');
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    setFormErr(null);
    try {
      const saved = await api<AdminPost>(post ? `/admin/posts/${post.id}` : '/admin/posts', { method: post ? 'PATCH' : 'POST', json: body });
      if (!post) window.history.replaceState(null, '', `/admin/posts/${saved.id}`);
      reset(saved);
      toast.ok(
        saved.status === 'draft'
          ? 'پیش‌نویس ذخیره شد'
          : saved.status === 'scheduled' && !postLive(saved)
            ? `زمان‌بندی شد برای ${formatDateTime(saved.publishedAt!)}`
            : post?.status === 'published'
              ? 'تغییرات ذخیره شد'
              : 'مطلب منتشر شد',
      );
    } catch (e) {
      if (e instanceof ApiError && e.code === 'slug_taken') setErrors({ slug: e.message });
      else if (e instanceof ApiError && (e.code === 'schedule_in_past' || e.code === 'publish_in_future')) setErrors({ publishedAt: e.message });
      setFormErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!post) return;
    setBusy(true);
    try {
      await api(`/admin/posts/${post.id}`, { method: 'DELETE' });
      setDirty(false);
      toast.ok('مطلب حذف شد');
      router.replace('/admin/posts');
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };

  const shownCats = useMemo(() => cats.filter((c) => c.postType === f.postType), [cats, f.postType]);
  if (loading) return <Loading />;
  if (failed) return <Failed text={failed} retry={load} />;

  const live = post ? postLive(post) : false;
  const [pill, tone] = post ? postPill(post) : ['جدید', 'muted' as const];
  const kind = POST_TYPE_LABEL[f.postType];
  const saveLabel = f.status === 'draft' ? 'ذخیرهٔ پیش‌نویس' : f.status === 'scheduled' ? 'ذخیره و زمان‌بندی' : post?.status === 'published' ? 'ذخیرهٔ تغییرات' : 'انتشار';
  const err = (k: string) => errors[k] || null;
  const shareTitle = f.titleFa.trim() || 'عنوان مطلب';
  const shareText =
    f.summaryFa.trim() ||
    f.bodyFa
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);

  return (
    <>
      <AdminHead title={post ? `ویرایش ${kind}` : 'نوشتهٔ جدید'} crumbs={[{ href: '/admin/posts', label: 'اخبار و وبلاگ' }, { label: post?.titleFa ?? 'نوشتهٔ جدید' }]}>
        {live && post && (
          <ButtonLink href={postHref(post.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            مشاهده در سایت
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        <div className={styles.editor}>
          <div className={styles.mainCol}>
            <section className={a.box} aria-labelledby="post-t">
              <div className={a.boxHead}>
                <h2 id="post-t">متن {kind}</h2>
                <div className={a.tabs} role="group" aria-label="زبان محتوا">
                  <button type="button" aria-pressed={lang === 'fa'} onClick={() => setLang('fa')}>
                    فارسی
                  </button>
                  <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
                    English
                  </button>
                </div>
              </div>
              {lang === 'fa' ? (
                <>
                  <Field label="عنوان" required error={err('titleFa')}>
                    {({ id: fid, invalid }) => (
                      <Input id={fid} className={styles.bigTitle} value={f.titleFa} maxLength={300} invalid={invalid} onChange={(e) => set('titleFa', e.target.value)} />
                    )}
                  </Field>
                  <Field label="خلاصه" hint="زیر عنوان و روی کارت مطلب؛ حداکثر ۵۰۰ حرف">
                    {({ id: fid, describedBy }) => (
                      <Textarea id={fid} rows={2} maxLength={500} aria-describedby={describedBy} value={f.summaryFa} onChange={(e) => set('summaryFa', e.target.value)} />
                    )}
                  </Field>
                  <div className={styles.fieldBlock}>
                    <span className={styles.label} id="body-fa">
                      متن <span className={styles.req}>*</span>
                    </span>
                    <RichEditor labelledBy="body-fa" value={f.bodyFa} invalid={!!err('bodyFa')} onChange={(v) => set('bodyFa', v)} placeholder="از اینجا بنویس…" />
                    {err('bodyFa') && (
                      <span className={styles.rowErr} role="alert">
                        {err('bodyFa')}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className={a.small}>اختیاری؛ برای نسخهٔ انگلیسی سایت. اگه خالی بمونه، مطلب اونجا نمایش داده نمی‌شه.</p>
                  <Field label="Title">
                    {({ id: fid }) => <Input id={fid} dir="ltr" className={styles.bigTitle} value={f.titleEn} maxLength={300} onChange={(e) => set('titleEn', e.target.value)} />}
                  </Field>
                  <Field label="Summary">
                    {({ id: fid }) => <Textarea id={fid} dir="ltr" rows={2} maxLength={500} value={f.summaryEn} onChange={(e) => set('summaryEn', e.target.value)} />}
                  </Field>
                  <div className={styles.fieldBlock}>
                    <span className={styles.label} id="body-en">
                      Text
                    </span>
                    <RichEditor labelledBy="body-en" dir="ltr" value={f.bodyEn} onChange={(v) => set('bodyEn', v)} />
                  </div>
                </>
              )}
              <UploadField kind="image" label="عکس کاور" hint="افقی، حداقل ۱۲۰۰ پیکسل عرض؛ روی کارت و بالای مطلب" value={f.coverUrl} onChange={(v) => set('coverUrl', v)} wide />
            </section>
          </div>

          {post && <SaveBar show={dirty} label={saveLabel} busy={busy} onSave={() => void save()} />}
          <div className={styles.sideCol}>
            <section className={a.box} aria-labelledby="pub-t">
              <div className={a.boxHead}>
                <h2 id="pub-t">انتشار</h2>
                <Pill tone={tone}>{pill}</Pill>
              </div>
              <Field label="نوع" required>
                {({ id: fid }) => (
                  <Select id={fid} value={f.postType} onChange={(e) => (set('postType', e.target.value as PostType), set('categoryId', ''))}>
                    <option value="news">خبر</option>
                    <option value="blog">وبلاگ</option>
                  </Select>
                )}
              </Field>
              <Field label="وضعیت" required>
                {({ id: fid }) => (
                  <Select id={fid} value={f.status} onChange={(e) => set('status', e.target.value as PostStatus)}>
                    <option value="draft">پیش‌نویس</option>
                    <option value="scheduled">زمان‌بندی‌شده</option>
                    <option value="published">منتشرشده</option>
                  </Select>
                )}
              </Field>
              <DateTimeField
                label="زمان انتشار"
                required={f.status === 'scheduled'}
                hint={f.status === 'scheduled' ? 'سر این ساعت خودش روی سایت میاد' : f.status === 'published' ? 'خالی = همین حالا' : 'اختیاری'}
                value={f.publishedAt}
                error={err('publishedAt')}
                onChange={(v) => set('publishedAt', v)}
              />
              <Field label="دسته‌بندی" hint={shownCats.length ? undefined : `برای ${kind} دسته‌بندی‌ای نساختی؛ از صفحهٔ فهرست «دسته‌بندی‌ها»`}>
                {({ id: fid, describedBy }) => (
                  <Select id={fid} value={f.categoryId} aria-describedby={describedBy} onChange={(e) => set('categoryId', e.target.value)}>
                    <option value="">بدون دسته‌بندی</option>
                    {shownCats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameFa}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="برچسب‌ها" hint="با Enter یا ویرگول اضافه کن؛ حداکثر ۱۵ تا">
                {({ id: fid, describedBy }) => (
                  <div className={styles.tagBox}>
                    {f.tags.map((t) => (
                      <span key={t} className={styles.tag}>
                        #{t}
                        <button
                          type="button"
                          aria-label={`حذف برچسب ${t}`}
                          onClick={() =>
                            set(
                              'tags',
                              f.tags.filter((x) => x !== t),
                            )
                          }
                        >
                          <Icon name="close" size={12} />
                        </button>
                      </span>
                    ))}
                    {f.tags.length < 15 && (
                      <input
                        id={fid}
                        aria-describedby={describedBy}
                        value={tagText}
                        maxLength={100}
                        placeholder={f.tags.length ? '' : 'مثلاً هوش مصنوعی'}
                        onChange={(e) => (/[,،]/.test(e.target.value) ? addTag(e.target.value) : setTagText(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag(tagText);
                          } else if (e.key === 'Backspace' && !tagText && f.tags.length) set('tags', f.tags.slice(0, -1));
                        }}
                        onBlur={() => addTag(tagText)}
                      />
                    )}
                  </div>
                )}
              </Field>
              <Field label="رویداد مرتبط">
                {({ id: fid }) => (
                  <Select id={fid} value={f.relatedEventId} onChange={(e) => set('relatedEventId', e.target.value)}>
                    <option value="">هیچ‌کدام</option>
                    {f.relatedEventId && !events.some((e) => e.id === f.relatedEventId) && <option value={f.relatedEventId}>رویداد شمارهٔ {faDigits(f.relatedEventId)}</option>}
                    {events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.titleFa}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Switch checked={f.isFeatured} onChange={(v) => set('isFeatured', v)} hint="بالای صفحهٔ اخبار و در صفحهٔ اول">
                {kind} ویژه
              </Switch>
              <FormError>{formErr}</FormError>
              <div className={styles.saveRow}>
                <Button onClick={() => void save()} loading={busy} disabled={!dirty && !!post}>
                  <Icon name="check" size={16} />
                  {saveLabel}
                </Button>
                {dirty && post && (
                  <Button variant="ghost" onClick={() => reset(post)} disabled={busy}>
                    برگردوندن تغییرات
                  </Button>
                )}
              </div>
              {dirty && <p className={styles.unsaved}>تغییرات ذخیره نشده</p>}
            </section>

            <section className={a.box} aria-labelledby="share-t">
              <h2 id="share-t" className={styles.h2}>
                پیش‌نمایش اشتراک‌گذاری
              </h2>
              <div className={styles.og}>
                <span className={styles.ogSite}>IEEE Tabriz Student Branch</span>
                <strong>{shareTitle}</strong>
                <span>{shareText || '—'}</span>
              </div>
              <div className={styles.serp}>
                <span dir="ltr">ieee-tabriz.ir › news › {f.slug || '…'}</span>
                <strong>{shareTitle}</strong>
                <span>{shareText || '—'}</span>
              </div>
              <Field label="نامک (slug)" hint={post ? 'نشانی صفحه؛ اگه عوضش کنی لینک‌های قبلی کار نمی‌کنن' : 'خالی بذاری از عنوان ساخته می‌شه'} error={err('slug')}>
                {({ id: fid, describedBy, invalid }) => (
                  <Input
                    id={fid}
                    ltr
                    value={f.slug}
                    maxLength={120}
                    invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                  />
                )}
              </Field>
            </section>

            {post && (
              <section className={a.box} aria-labelledby="more-t">
                <h2 id="more-t" className={styles.h2}>
                  مشخصات
                </h2>
                <dl className={a.dl}>
                  <div>
                    <dt>نویسنده</dt>
                    <dd>{post.author ? `${post.author.firstNameFa} ${post.author.lastNameFa}` : '—'}</dd>
                  </div>
                  <div>
                    <dt>آخرین ویرایش</dt>
                    <dd>{formatDateTime(post.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt>بازدید</dt>
                    <dd>{faDigits(post.viewCount)}</dd>
                  </div>
                  <div>
                    <dt>زمان مطالعه</dt>
                    <dd>{post.readingMinutes ? `${faDigits(post.readingMinutes)} دقیقه` : '—'}</dd>
                  </div>
                </dl>
                <Button variant="danger" size="sm" onClick={() => setDeleting(true)} disabled={busy}>
                  <Icon name="trash" size={15} />
                  حذف مطلب
                </Button>
              </section>
            )}
          </div>
        </div>
      </div>
      <Modal
        open={deleting}
        onClose={() => setDeleting(false)}
        busy={busy}
        title="حذف مطلب"
        footer={
          <>
            <Button variant="danger" onClick={() => void remove()} loading={busy}>
              حذف شود
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(false)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>
          «{post?.titleFa}» برای همیشه حذف می‌شه{live ? ' و از سایت برداشته می‌شه' : ''}. اگه فقط می‌خوای از سایت برداری، وضعیتش رو پیش‌نویس کن.
        </p>
      </Modal>
    </>
  );
}
