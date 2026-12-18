'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText, upload } from '@/lib/api';
import { attachmentHref } from '@/lib/courses';
import { faDigits } from '@/lib/fa';
import { VIDEO_LABEL, type AdminLesson } from '@/lib/teaching';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import styles from './CourseEditor.module.css';
import { VIDEO_MAX, ATTACH_MAX } from './course-model';

export function IconBtn({
  icon,
  label,
  onClick,
  disabled,
  danger,
  pressed,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${styles.iconBtn} ${danger ? styles.danger : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
    >
      <Icon name={icon} size={16} />
    </button>
  );
}

export function VideoBadge({ lesson }: { lesson?: AdminLesson }) {
  const s = lesson?.videoStatus ?? 'none';
  const tone = s === 'ready' ? 'ok' : s === 'processing' ? 'brand' : s === 'failed' ? 'danger' : 'muted';
  return (
    <Pill tone={tone} className={styles.vBadge}>
      {VIDEO_LABEL[s]}
    </Pill>
  );
}

/* ───────────────────────────── one lesson's video & files ───────────────────────────── */

export function LessonMedia({ lesson, editable, onChange, onPreview }: { lesson: AdminLesson; editable: boolean; onChange: () => Promise<void>; onPreview: () => void }) {
  const toast = useToast();
  const video = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [vErr, setVErr] = useState<string | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  // leaving mid-upload would lose it
  useEffect(() => {
    if (progress === null) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [progress]);

  const sendVideo = async (f: File) => {
    setVErr(null);
    if (!/\.(mp4|mov|m4v)$/i.test(f.name) && !['video/mp4', 'video/quicktime'].includes(f.type)) return setVErr('فقط فایل MP4 یا MOV');
    if (f.size > VIDEO_MAX) return setVErr('حجم ویدیو حداکثر ۴ گیگابایت');
    abort.current = new AbortController();
    setName(f.name);
    setProgress(0);
    try {
      await upload(`/admin/lessons/${lesson.id}/video`, f, { onProgress: setProgress, signal: abort.current.signal });
      toast.ok(`ویدیوی «${lesson.titleFa}» آپلود شد`);
      await onChange();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setVErr(errorText(e));
    } finally {
      setProgress(null);
      abort.current = null;
      if (video.current) video.current.value = '';
    }
  };

  const sendFile = async (f: File) => {
    if (!/\.(pdf|zip)$/i.test(f.name)) return toast.error('پیوست فقط PDF یا ZIP');
    if (f.size > ATTACH_MAX) return toast.error('حجم پیوست حداکثر ۱۰۰ مگابایت');
    setAttaching(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/attachment', f);
      await api(`/admin/lessons/${lesson.id}/attachments`, { json: { title: f.name.replace(/\.[^.]+$/, '').slice(0, 300) || 'پیوست', fileUrl: up.url } });
      toast.ok('پیوست اضافه شد');
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setAttaching(false);
      if (file.current) file.current.value = '';
    }
  };
  const removeFile = async (id: string, title: string) => {
    if (!window.confirm(`پیوست «${title}» حذف بشه؟`)) return;
    try {
      await api(`/admin/attachments/${id}`, { method: 'DELETE' });
      await onChange();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className={styles.media}>
      <div className={styles.mediaRow}>
        <strong>ویدیو</strong>
        {progress !== null ? (
          <span className={styles.uploading} aria-live="polite">
            <span className={styles.upName}>{name}</span>
            <span className={styles.upBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="پیشرفت آپلود">
              <i style={{ width: `${progress * 100}%` }} />
            </span>
            <span>{progress < 1 ? `${faDigits(Math.round(progress * 100))}٪` : 'در حال ثبت…'}</span>
            <IconBtn icon="x" label="لغو آپلود" onClick={() => abort.current?.abort()} danger />
          </span>
        ) : (
          <span className={styles.mediaActions}>
            {lesson.videoStatus === 'ready' && (
              <Button variant="secondary" size="sm" onClick={onPreview}>
                <Icon name="play" size={14} />
                دیدن ویدیو
              </Button>
            )}
            {editable && (
              <>
                <Button variant={lesson.videoStatus === 'none' ? 'primary' : 'secondary'} size="sm" onClick={() => video.current?.click()}>
                  <Icon name="upload" size={14} />
                  {lesson.videoStatus === 'none' ? 'آپلود ویدیو' : 'جایگزینی ویدیو'}
                </Button>
                <input
                  ref={video}
                  type="file"
                  accept="video/mp4,video/quicktime,.mp4,.mov,.m4v"
                  hidden
                  aria-label="ویدیوی درس"
                  onChange={(e) => e.target.files?.[0] && void sendVideo(e.target.files[0])}
                />
              </>
            )}
          </span>
        )}
      </div>
      {lesson.videoStatus === 'processing' && <p className={styles.small}>ویدیو در حال پردازشه؛ چند دقیقه بعد خودش آماده می‌شه (این صفحه خودش به‌روز می‌شه).</p>}
      {lesson.videoStatus === 'failed' && <p className={styles.errText}>پردازش ویدیو انجام نشد{lesson.videoError ? `: ${lesson.videoError}` : ''}. دوباره آپلود کن.</p>}
      {vErr && (
        <p className={styles.errText} role="alert">
          {vErr}
        </p>
      )}
      <p className={styles.small}>MP4 یا MOV، حداکثر ۴ گیگابایت. مدت ویدیو خودکار از فایل خونده می‌شه.</p>

      <div className={styles.mediaRow}>
        <strong>پیوست‌ها</strong>
        {editable && (
          <>
            <Button variant="secondary" size="sm" onClick={() => file.current?.click()} loading={attaching}>
              <Icon name="file" size={14} />
              افزودن پیوست
            </Button>
            <input
              ref={file}
              type="file"
              accept=".pdf,.zip,application/pdf,application/zip"
              hidden
              aria-label="فایل پیوست درس"
              onChange={(e) => e.target.files?.[0] && void sendFile(e.target.files[0])}
            />
          </>
        )}
      </div>
      {lesson.lessonAttachments.length ? (
        <ul className={styles.files}>
          {lesson.lessonAttachments.map((a) => (
            <li key={a.id}>
              <a href={attachmentHref(a.id)} download>
                <Icon name="download" size={14} />
                {a.title}
              </a>
              {editable && <IconBtn icon="x" label={`حذف پیوست ${a.title}`} onClick={() => void removeFile(a.id, a.title)} danger />}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.small}>پیوستی نداره (PDF یا ZIP، حداکثر ۱۰۰ مگابایت).</p>
      )}
    </div>
  );
}

/* ───────────────────────────── page text & cover ───────────────────────────── */
