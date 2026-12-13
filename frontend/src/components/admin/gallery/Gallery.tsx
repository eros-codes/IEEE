'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { SLUG_HINT, SLUG_RE, type AdminAlbum, type AdminAlbumRow, type AdminPhoto } from '@/lib/admin-content';
import { ApiError, api, errorText, upload } from '@/lib/api';
import { faDigits, formatJalali } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { Button, ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Field, FormError, Input, Select, Switch } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading, Spinner } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { DateField, dayToText, textToDay, UploadField } from '../fields';
import styles from './Gallery.module.css';
import { mediaCount } from '@/lib/gallery';
import { clockOf } from '@/lib/publications';
import { useApi, useAdopt } from '@/lib/query';

type EventOption = { id: string; titleFa: string };
function useEvents() {
  const data = useApi<{ items: EventOption[] }>('/events?when=all&pageSize=100').data;
  return useMemo(() => [...(data?.items ?? [])].reverse(), [data]);
}
function EventSelect({
  value,
  onChange,
  events,
  current,
}: {
  value: string;
  onChange: (v: string) => void;
  events: EventOption[];
  current?: { id: string; titleFa: string } | null;
}) {
  return (
    <Field label="رویداد مرتبط" hint="آلبوم روی صفحهٔ رویداد هم نشون داده می‌شه">
      {({ id, describedBy }) => (
        <Select id={id} value={value} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)}>
          <option value="">هیچ‌کدام</option>
          {current && !events.some((e) => e.id === current.id) && <option value={current.id}>{current.titleFa}</option>}
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.titleFa}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export interface Page {
  items: AdminAlbumRow[];
  total: number;
  page: number;
  pages: number;
}

/** «گالری»: albums as cards; a new album opens straight in its page to add photos. */
export function Albums() {
  const router = useRouter();
  const toast = useToast();
  const events = useEvents();
  const page = Math.max(1, Number(useSearchParams().get('page')) || 1);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [eventId, setEventId] = useState('');
  const [day, setDay] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { data, failed, reload: load } = useApi<Page>(`/admin/gallery/albums?page=${page}&pageSize=24`, { keep: true });

  const create = async () => {
    const er: Record<string, string> = {};
    if (title.trim().length < 2) er.title = 'حداقل دو حرف';
    const takenAt = textToDay(day);
    if (takenAt === 'bad') er.day = 'تاریخ مثل ۱۴۰۵/۰۹/۱۴';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api<{ id: string }>('/admin/gallery/albums', { method: 'POST', json: { titleFa: title.trim(), eventId: eventId || null, takenAt, status: 'draft' } });
      toast.ok('آلبوم ساخته شد؛ حالا عکس‌ها رو اضافه کن');
      router.push(`/admin/gallery/${r.id}`);
    } catch (e) {
      setErr({ form: errorText(e) });
      setBusy(false);
    }
  };

  return (
    <>
      <AdminHead title="گالری" crumbs={[{ label: 'گالری' }]}>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} />
          آلبوم جدید
        </Button>
      </AdminHead>
      <div className={a.page}>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="image" size={28} />
            <p>هنوز آلبومی نساختی.</p>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />
              ساخت اولین آلبوم
            </Button>
          </div>
        ) : (
          <>
            <ul className={styles.albums}>
              {data.items.map((al) => {
                const busyN = al.notReady.processing ?? 0;
                const failedN = al.notReady.failed ?? 0;
                return (
                  <li key={al.id}>
                    <Link href={`/admin/gallery/${al.id}`} className={styles.album}>
                      <Cover src={al.thumbUrl} className={styles.albumCover} label="" />
                      <span className={styles.albumPill}>{al.status === 'published' ? <Pill tone="ok">منتشرشده</Pill> : <Pill tone="muted">پیش‌نویس</Pill>}</span>
                      <span className={styles.albumBody}>
                        <strong>{al.titleFa}</strong>
                        <small>
                          {mediaCount(al)}
                          {al.event ? `، ${al.event.titleFa}` : al.takenAt ? `، ${formatJalali(al.takenAt)}` : ''}
                          {busyN ? `، ${faDigits(busyN)} در حال پردازش` : ''}
                        </small>
                        {failedN > 0 && <small className={styles.bad}>{faDigits(failedN)} عکس خطا داره</small>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className={a.foot}>
              <span>{faDigits(data.total)} آلبوم</span>
              <Pagination page={data.page} pages={data.pages} href={(p) => (p > 1 ? `/admin/gallery?page=${p}` : '/admin/gallery')} />
            </div>
          </>
        )}
      </div>
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        busy={busy}
        title="آلبوم جدید"
        footer={
          <>
            <Button onClick={() => void create()} loading={busy}>
              ساخت و افزودن عکس
            </Button>
            <Button variant="secondary" onClick={() => setCreating(false)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <div className={styles.form}>
          <Field label="عنوان آلبوم" required error={err.title || null}>
            {({ id, invalid }) => <Input id={id} value={title} maxLength={300} invalid={invalid} onChange={(e) => (setTitle(e.target.value), setErr({}))} />}
          </Field>
          <EventSelect value={eventId} onChange={setEventId} events={events} />
          <DateField label="تاریخ" hint="روز گرفتن عکس‌ها" value={day} error={err.day || null} onChange={(v) => (setDay(v), setErr({}))} />
        </div>
        <FormError>{err.form ?? null}</FormError>
      </Modal>
    </>
  );
}

const MAX_BATCH = 30;
const MAX_BYTES = 25 * 1024 ** 2;
const TYPES = /^image\/(jpeg|png|webp)$/;
const REASON: Record<string, string> = { file_too_large: 'حجمش بیشتر از ۲۵ مگابایته', file_type: 'فرمتش JPG، PNG یا WebP نیست' };

/** One album: its details, the upload area, and the photos (order, captions, cover, delete, retry). */
export function AlbumPage({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  const events = useEvents();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<{ done: number; total: number; fraction: number } | null>(null);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [drag, setDrag] = useState(false);
  const [caption, setCaption] = useState<AdminPhoto | null>(null);
  const [addingVideo, setAddingVideo] = useState(false);
  const [confirm, setConfirm] = useState<'photos' | 'album' | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const {
    data: album,
    failed,
    reload: load,
    set: setAlbum,
  } = useApi<AdminAlbum>(`/admin/gallery/albums/${id}`, {
    why: (e) => (e instanceof ApiError && e.status === 404 ? 'این آلبوم پیدا نشد.' : null),
    // resizing happens in the background: check again every 3s until every photo is done
    refetchInterval: (d) => ((d as AdminAlbum | undefined)?.photos.some((p) => p.status === 'processing') ? 3000 : false),
  });
  // photos that are gone (deleted here or elsewhere) drop out of the selection
  useAdopt(album, (al) => setSelected((s) => new Set([...s].filter((x) => al.photos.some((p) => p.id === x)))));

  const send = async (list: FileList | File[]) => {
    const files = [...list];
    const bad: { name: string; reason: string }[] = [];
    const ok = files.filter((f) => {
      if (!TYPES.test(f.type)) return (bad.push({ name: f.name, reason: REASON.file_type }), false);
      if (f.size > MAX_BYTES) return (bad.push({ name: f.name, reason: REASON.file_too_large }), false);
      return true;
    });
    setRejected(bad);
    if (!ok.length) return;
    abort.current = new AbortController();
    let done = 0;
    let queued = 0;
    setProgress({ done: 0, total: ok.length, fraction: 0 });
    try {
      for (let i = 0; i < ok.length; i += MAX_BATCH) {
        const batch = ok.slice(i, i + MAX_BATCH);
        const r = await upload<{ queued: unknown[]; rejected: { name: string; reason: string }[] }>(`/admin/gallery/albums/${id}/photos`, batch, {
          signal: abort.current.signal,
          onProgress: (x) => setProgress({ done, total: ok.length, fraction: (done + x * batch.length) / ok.length }),
        });
        done += batch.length;
        queued += r.queued.length;
        if (r.rejected.length) setRejected((x) => [...x, ...r.rejected.map((j) => ({ name: j.name, reason: REASON[j.reason] ?? j.reason }))]);
        await load();
      }
      toast.ok(`${faDigits(queued)} عکس آپلود شد؛ تا چند ثانیهٔ دیگه آماده می‌شن`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') toast.ok(done ? `آپلود متوقف شد؛ ${faDigits(done)} عکس رسید` : 'آپلود لغو شد');
      else toast.error(errorText(e));
      await load();
    } finally {
      setProgress(null);
      abort.current = null;
      if (input.current) input.current.value = '';
    }
  };

  const move = async (i: number, d: -1 | 1) => {
    if (!album) return;
    const photos = [...album.photos];
    [photos[i], photos[i + d]] = [photos[i + d], photos[i]];
    setAlbum({ ...album, photos });
    try {
      await api(`/admin/gallery/albums/${id}/order`, { method: 'PUT', json: { photoIds: photos.map((p) => p.id) } });
    } catch (e) {
      toast.error(errorText(e));
      await load();
    }
  };
  const setCover = async (photoId: string) => {
    if (!album) return;
    try {
      await api(`/admin/gallery/albums/${id}`, { method: 'PATCH', json: { titleFa: album.titleFa, coverPhotoId: photoId } });
      toast.ok('کاور آلبوم عوض شد');
      setSelected(new Set());
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const retry = async (p: AdminPhoto) => {
    try {
      await api(`/admin/gallery/photos/${p.id}/retry`, { method: 'POST' });
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const removeSelected = async () => {
    setBusy(true);
    let n = 0;
    try {
      for (const pid of selected) {
        await api(`/admin/gallery/photos/${pid}`, { method: 'DELETE' });
        n++;
      }
      toast.ok(`${faDigits(n)} عکس حذف شد`);
      setSelected(new Set());
      setConfirm(null);
    } catch (e) {
      toast.error(n ? `${faDigits(n)} عکس حذف شد؛ بقیه نه: ${errorText(e)}` : errorText(e));
    } finally {
      setBusy(false);
      await load();
    }
  };
  const removeAlbum = async () => {
    setBusy(true);
    try {
      await api(`/admin/gallery/albums/${id}`, { method: 'DELETE' });
      toast.ok('آلبوم حذف شد');
      router.replace('/admin/gallery');
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!album) return <Loading />;
  const ready = album.photos.filter((p) => p.status === 'ready').length;
  const one = selected.size === 1 ? album.photos.find((p) => selected.has(p.id)) : undefined;
  const toggle = (pid: string) => setSelected((s) => (s.has(pid) ? new Set([...s].filter((x) => x !== pid)) : new Set([...s, pid])));

  return (
    <>
      <AdminHead title={album.titleFa} crumbs={[{ href: '/admin/gallery', label: 'گالری' }, { label: album.titleFa }]}>
        {album.status === 'published' && ready > 0 && (
          <ButtonLink href={`/gallery/${encodeURIComponent(album.slug)}`} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ عمومی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        <AlbumInfo album={album} events={events} onSaved={load} onDelete={() => setConfirm('album')} ready={ready} />

        <section className={a.box} aria-labelledby="photos-t">
          <div className={a.boxHead}>
            <h2 id="photos-t">عکس‌ها، {faDigits(album.photos.length)}</h2>
            <div className={a.actions}>
              <Button size="sm" variant="secondary" disabled={!one || one.status !== 'ready'} onClick={() => one && void setCover(one.id)} title="یک عکس آماده رو انتخاب کن">
                <Icon name="image" size={15} />
                تعیین کاور
              </Button>
              <Button size="sm" variant="secondary" disabled={!selected.size} onClick={() => setConfirm('photos')}>
                <Icon name="trash" size={15} />
                حذف انتخاب‌شده‌ها{selected.size ? ` (${faDigits(selected.size)})` : ''}
              </Button>
            </div>
          </div>
          <div
            className={styles.drop}
            data-drag={drag || undefined}
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (!progress && e.dataTransfer.files.length) void send(e.dataTransfer.files);
            }}
          >
            {progress ? (
              <div className={styles.progress}>
                <span>
                  در حال آپلود {faDigits(progress.done)} از {faDigits(progress.total)} عکس…
                </span>
                <span className={styles.bar} role="progressbar" aria-label="پیشرفت آپلود" aria-valuenow={Math.round(progress.fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
                </span>
                <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
                  توقف
                </Button>
              </div>
            ) : (
              <>
                <Icon name="upload" size={26} />
                <strong>عکس‌ها رو بکش و اینجا رها کن</strong>
                <span>JPG، PNG یا WebP تا ۲۵ مگابایت؛ سه اندازه (کوچک، متوسط، اصلی) خودکار ساخته می‌شه.</span>
                <span className={styles.pick}>
                  <Button size="sm" variant="secondary" onClick={() => input.current?.click()}>
                    انتخاب عکس‌ها
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAddingVideo(true)}>
                    <Icon name="play" size={15} />
                    افزودن ویدیو
                  </Button>
                </span>
              </>
            )}
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              aria-label="انتخاب عکس‌ها"
              onChange={(e) => e.target.files?.length && void send(e.target.files)}
            />
          </div>
          {rejected.length > 0 && (
            <div className={a.note} role="alert">
              <Icon name="alert" size={18} />
              <span>این‌ها آپلود نشدن: {rejected.map((r) => `${r.name} (${r.reason})`).join('، ')}</span>
            </div>
          )}
          {album.photos.length === 0 ? (
            <p className={a.small}>آلبوم هنوز عکس یا ویدیویی نداره.</p>
          ) : (
            <ul className={styles.grid}>
              {album.photos.map((p, i) => {
                const isCover = !!album.coverUrl && album.coverUrl === p.urlMedium;
                const sel = selected.has(p.id);
                return (
                  <li key={p.id} className={styles.photo} data-selected={sel || undefined}>
                    {p.status === 'ready' && p.mediaType !== 'photo' ? (
                      <span className={styles.videoTile}>
                        {p.urlThumb ? <img src={p.urlThumb} alt={p.captionFa ?? ''} loading="lazy" /> : <span className={styles.noPoster} aria-hidden="true" />}
                        <span className={styles.videoTag}>
                          <Icon name="play" size={12} />
                          {p.mediaType === 'aparat' ? 'آپارات' : 'ویدیو'}
                          {p.durationSeconds ? <span className="ltr"> {clockOf(p.durationSeconds)}</span> : null}
                        </span>
                      </span>
                    ) : p.status === 'ready' ? (
                      <img src={p.urlThumb ?? p.urlMedium ?? p.urlOriginal ?? undefined} alt={p.captionFa ?? ''} loading="lazy" />
                    ) : p.status === 'processing' ? (
                      <span className={styles.state}>
                        <Spinner size={20} />
                        در حال پردازش
                      </span>
                    ) : (
                      <span className={`${styles.state} ${styles.bad}`}>
                        <Icon name="alert" size={20} />
                        {p.error ?? 'خطا'}
                        <Button size="sm" variant="secondary" onClick={() => void retry(p)}>
                          تلاش دوباره
                        </Button>
                      </span>
                    )}
                    <label className={styles.check}>
                      <input type="checkbox" checked={sel} onChange={() => toggle(p.id)} aria-label={`انتخاب ${p.mediaType === 'photo' ? 'عکس' : 'ویدیو'} ${faDigits(i + 1)}`} />
                    </label>
                    {isCover && <span className={styles.coverTag}>کاور</span>}
                    <span className={styles.tools}>
                      <button type="button" aria-label="جلوتر" title="جلوتر" disabled={i === 0} onClick={() => void move(i, -1)}>
                        <Icon name="arrowBack" size={14} />
                      </button>
                      <button type="button" aria-label="عقب‌تر" title="عقب‌تر" disabled={i === album.photos.length - 1} onClick={() => void move(i, 1)}>
                        <Icon name="arrowNext" size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={p.mediaType === 'photo' ? `توضیح عکس ${faDigits(i + 1)}` : `توضیح و کاور ویدیو ${faDigits(i + 1)}`}
                        title={p.mediaType === 'photo' ? 'توضیح عکس' : 'توضیح و کاور'}
                        onClick={() => setCaption(p)}
                      >
                        <Icon name="edit" size={14} />
                      </button>
                    </span>
                    {p.captionFa && <span className={styles.caption}>{p.captionFa}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {caption && <CaptionDialog photo={caption} onClose={() => setCaption(null)} onSaved={async () => (setCaption(null), await load())} />}
      {addingVideo && (
        <VideoDialog albumId={album.id} onClose={() => setAddingVideo(false)} onSaved={async () => (setAddingVideo(false), toast.ok('ویدیو اضافه شد'), await load())} />
      )}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        busy={busy}
        title={confirm === 'album' ? 'حذف آلبوم' : 'حذف عکس‌ها'}
        footer={
          <>
            <Button variant="danger" onClick={() => void (confirm === 'album' ? removeAlbum() : removeSelected())} loading={busy}>
              حذف شود
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>
          {confirm === 'album'
            ? `آلبوم «${album.titleFa}» با همهٔ ${faDigits(album.photos.length)} عکسش برای همیشه حذف می‌شه.`
            : `${faDigits(selected.size)} عکس انتخاب‌شده برای همیشه حذف می‌شن.`}
        </p>
      </Modal>
    </>
  );
}

function AlbumInfo({ album, events, onSaved, onDelete, ready }: { album: AdminAlbum; events: EventOption[]; onSaved: () => Promise<void>; onDelete: () => void; ready: number }) {
  const toast = useToast();
  // only the album's own fields: the photo list reloads while photos process, and that mustn't wipe what's being typed
  const init = useMemo(
    () => ({
      titleFa: album.titleFa,
      titleEn: album.titleEn ?? '',
      eventId: album.eventId ?? '',
      day: dayToText(album.takenAt),
      slug: album.slug,
      published: album.status === 'published',
    }),
    [album.titleFa, album.titleEn, album.eventId, album.takenAt, album.slug, album.status],
  );
  const [f, setF] = useState(init);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useAdopt(init, setF); // the album was saved or reloaded: the form shows what's stored
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => (setF((x) => ({ ...x, [k]: v })), setErr({}));
  const save = async () => {
    const er: Record<string, string> = {};
    if (f.titleFa.trim().length < 2) er.titleFa = 'حداقل دو حرف';
    const takenAt = textToDay(f.day);
    if (takenAt === 'bad') er.day = 'تاریخ مثل ۱۴۰۵/۰۹/۱۴';
    if (!SLUG_RE.test(f.slug.trim())) er.slug = SLUG_HINT;
    if (Object.keys(er).length) return setErr(er);
    setBusy(true);
    try {
      await api(`/admin/gallery/albums/${album.id}`, {
        method: 'PATCH',
        json: {
          titleFa: f.titleFa.trim(),
          titleEn: f.titleEn.trim() || null,
          eventId: f.eventId || null,
          takenAt,
          slug: f.slug.trim(),
          status: f.published ? 'published' : 'draft',
        },
      });
      toast.ok(f.published && album.status !== 'published' ? 'آلبوم منتشر شد' : 'تغییرات ذخیره شد');
      await onSaved();
    } catch (e) {
      setErr({ form: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={a.box} aria-labelledby="info-t">
      <div className={a.boxHead}>
        <h2 id="info-t">مشخصات آلبوم</h2>
        {album.status === 'published' ? <Pill tone="ok">منتشرشده</Pill> : <Pill tone="muted">پیش‌نویس</Pill>}
      </div>
      <div className={styles.info}>
        <Field label="عنوان آلبوم" required error={err.titleFa || null}>
          {({ id, invalid }) => <Input id={id} value={f.titleFa} maxLength={300} invalid={invalid} onChange={(e) => set('titleFa', e.target.value)} />}
        </Field>
        <EventSelect value={f.eventId} onChange={(v) => set('eventId', v)} events={events} current={album.event} />
        <DateField label="تاریخ" value={f.day} error={err.day || null} onChange={(v) => set('day', v)} />
        <Field label="Title (English)">{({ id }) => <Input id={id} dir="ltr" value={f.titleEn} maxLength={300} onChange={(e) => set('titleEn', e.target.value)} />}</Field>
        <Field label="نامک (slug)" required error={err.slug || null}>
          {({ id, invalid }) => <Input id={id} ltr value={f.slug} maxLength={120} invalid={invalid} onChange={(e) => set('slug', e.target.value.toLowerCase())} />}
        </Field>
        <div className={styles.switchCell}>
          <Switch checked={f.published} onChange={(v) => set('published', v)} hint={ready ? undefined : 'تا عکس آماده‌ای نداشته باشه روی سایت دیده نمی‌شه'}>
            منتشر شده
          </Switch>
        </div>
      </div>
      <FormError>{err.form ?? null}</FormError>
      <div className={styles.infoFoot}>
        <Button size="sm" onClick={() => void save()} loading={busy} disabled={!dirty}>
          ذخیره
        </Button>
        <span className={styles.grow} />
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Icon name="trash" size={15} />
          حذف آلبوم
        </Button>
      </div>
    </section>
  );
}

function CaptionDialog({ photo, onClose, onSaved }: { photo: AdminPhoto; onClose: () => void; onSaved: () => Promise<void> }) {
  const video = photo.mediaType !== 'photo';
  const [fa, setFa] = useState(photo.captionFa ?? '');
  const [en, setEn] = useState(photo.captionEn ?? '');
  const [poster, setPoster] = useState(photo.urlMedium);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/admin/gallery/photos/${photo.id}`, {
        method: 'PATCH',
        json: { captionFa: fa.trim() || null, captionEn: en.trim() || null, ...(video ? { posterUrl: poster } : {}) },
      });
      await onSaved();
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
      title={video ? 'توضیح و کاور ویدیو' : 'توضیح عکس'}
      footer={
        <>
          <Button onClick={() => void save()} loading={busy}>
            ذخیره
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      {!video && photo.urlThumb && <img src={photo.urlMedium ?? photo.urlThumb} alt="" className={styles.captionImg} />}
      <div className={styles.form}>
        {video && (
          <UploadField kind="image" label="تصویر کاور" value={poster} onChange={setPoster} hint="توی آلبوم روی ویدیو میاد؛ بدونش یه کاشی تیره با علامت پخش نشون داده می‌شه" />
        )}
        <Field label="توضیح" hint={video ? 'زیر ویدیو در نمایش بزرگ' : 'زیر عکس در نمایش بزرگ؛ برای نابیناها هم خونده می‌شه'}>
          {({ id, describedBy }) => <Input id={id} value={fa} maxLength={300} aria-describedby={describedBy} onChange={(e) => setFa(e.target.value)} />}
        </Field>
        <Field label="Caption (English)">{({ id }) => <Input id={id} dir="ltr" value={en} maxLength={300} onChange={(e) => setEn(e.target.value)} />}</Field>
      </div>
      <FormError>{err}</FormError>
    </Modal>
  );
}

/**
 * A video for the album: an MP4 uploaded here (short clips; served by this site) or a video on Aparat (long ones;
 * Aparat streams it). An optional poster shows on its tile.
 */
function VideoDialog({ albumId, onClose, onSaved }: { albumId: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [source, setSource] = useState<'aparat' | 'upload'>('aparat');
  const [aparat, setAparat] = useState('');
  const [clip, setClip] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [fa, setFa] = useState('');
  const [en, setEn] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setErr(null);
    if (source === 'aparat' && !aparat.trim()) return setErr('لینک ویدیو در آپارات رو بده');
    if (source === 'upload' && !clip) return setErr('اول فایل ویدیو رو آپلود کن');
    setBusy(true);
    try {
      await api(`/admin/gallery/albums/${albumId}/videos`, {
        json: {
          ...(source === 'aparat' ? { aparatUrl: aparat.trim() } : { videoUrl: clip, durationSeconds: seconds }),
          posterUrl: poster,
          captionFa: fa.trim() || null,
          captionEn: en.trim() || null,
        },
      });
      await onSaved();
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
      title="افزودن ویدیو"
      footer={
        <>
          <Button onClick={() => void save()} loading={busy}>
            افزودن
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <div className={a.tabs} role="group" aria-label="منبع ویدیو">
          <button type="button" aria-pressed={source === 'aparat'} onClick={() => setSource('aparat')}>
            لینک آپارات
          </button>
          <button type="button" aria-pressed={source === 'upload'} onClick={() => setSource('upload')}>
            فایل MP4
          </button>
        </div>
        {source === 'aparat' ? (
          <Field label="لینک ویدیو در آپارات" required hint="مثلاً https://www.aparat.com/v/abc12 — ویدیو با پخش‌کنندهٔ خود آپارات نمایش داده می‌شه؛ برای ویدیوهای بلند بهترین راهه">
            {({ id, describedBy }) => <Input id={id} dir="ltr" value={aparat} aria-describedby={describedBy} onChange={(e) => setAparat(e.target.value)} />}
          </Field>
        ) : (
          <UploadField
            kind="clip"
            label="فایل ویدیو"
            required
            value={clip}
            onChange={(u) => (setClip(u), u || setSeconds(null))}
            onResult={(r) => setSeconds(r.durationSeconds ?? null)}
            hint="MP4 با کدک H.264 تا ۳۰۰ مگابایت؛ همون‌طور که هست پخش می‌شه، پس کلیپ‌های کوتاه. ویدیوی بلند رو توی آپارات بذار."
          />
        )}
        <UploadField kind="image" label="تصویر کاور" value={poster} onChange={setPoster} hint="اختیاری؛ توی آلبوم روی ویدیو میاد" />
        <Field label="توضیح">{({ id }) => <Input id={id} value={fa} maxLength={300} onChange={(e) => setFa(e.target.value)} />}</Field>
        <Field label="Caption (English)">{({ id }) => <Input id={id} dir="ltr" value={en} maxLength={300} onChange={(e) => setEn(e.target.value)} />}</Field>
      </div>
      <FormError>{err}</FormError>
    </Modal>
  );
}
