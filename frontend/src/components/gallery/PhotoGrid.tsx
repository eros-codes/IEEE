'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useToast } from '@/contexts/ToastContext';
import type { Photo } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { copyText } from '@/lib/hooks';
import { clockOf } from '@/lib/publications';
import { Icon } from '@/components/ui/Icon';
import styles from './PhotoGrid.module.css';

/**
 * The album: photos and videos in columns, each opening a full-screen viewer (arrows, swipe, Esc).
 * The address keeps ?photo=<id> so one item can be shared. A video plays in the viewer: our MP4 in <video>,
 * a video on Aparat in Aparat's own player.
 */
const noSubscribe = () => () => {};

const APARAT = (hash: string) => `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(hash)}/vt/frame`;
const isVideo = (p: Photo) => p.mediaType !== 'photo';
/** the player handles its own keys and drags (seek, volume): they don't move to the next item */
const inPlayer = (t: EventTarget | null) => t instanceof Element && !!t.closest('video, iframe');

const FA = {
  num: faDigits,
  copied: (video: boolean): string => (video ? 'لینک این ویدیو کپی شد' : 'لینک این عکس کپی شد'),
  open: (video: boolean): string => (video ? 'پخش ویدیو' : 'نمایش عکس'),
  item: (video: boolean): string => (video ? 'ویدیو' : 'عکس'),
  of: 'از',
  viewer: 'نمایش عکس',
  close: 'بستن',
  prev: 'قبلی',
  next: 'بعدی',
  aparat: 'ویدیو در آپارات',
  onAparat: 'در آپارات',
  download: 'دانلود',
  share: 'اشتراک',
  sep: ': ',
};
const EN: typeof FA = {
  num: (n) => String(n),
  copied: (video) => (video ? 'Link to this video copied' : 'Link to this photo copied'),
  open: (video) => (video ? 'Play video' : 'View photo'),
  item: (video) => (video ? 'Video' : 'Photo'),
  of: 'of',
  viewer: 'Photo viewer',
  close: 'Close',
  prev: 'Previous',
  next: 'Next',
  aparat: 'Video on Aparat',
  onAparat: 'On Aparat',
  download: 'Download',
  share: 'Share',
  sep: ': ',
};

/** `en`: English labels, English captions only (a Persian caption isn't shown), and left-to-right arrows and swipes. */
export function PhotoGrid({ photos: all, title, en }: { photos: Photo[]; title: string; en?: boolean }) {
  const T = en ? EN : FA;
  const photos = en ? all.map((ph) => ({ ...ph, captionFa: ph.captionEn?.trim() && !/[؀-ۿ]/.test(ph.captionEn) ? ph.captionEn.trim() : null })) : all;
  const toast = useToast();
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const show = useCallback(
    (i: number | null) => {
      setOpen(i);
      const url = new URL(window.location.href);
      if (i === null) url.searchParams.delete('photo');
      else url.searchParams.set('photo', photos[i].id);
      window.history.replaceState(window.history.state, '', url);
    },
    [photos],
  );

  // a shared link opens that photo: ?photo= is read in the browser (null on the server and while hydrating, so the
  // HTML matches) and used once
  const linked = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get('photo'),
    () => null,
  );
  const [linkUsed, setLinkUsed] = useState(false);
  if (linked && !linkUsed) {
    setLinkUsed(true);
    const i = photos.findIndex((p) => p.id === linked);
    if (i >= 0) setOpen(i);
  }

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open !== null && !d.open) {
      d.showModal();
      document.documentElement.style.overflow = 'hidden';
    }
    if (open === null && d.open) {
      d.close();
      document.documentElement.style.overflow = '';
      opener.current?.focus();
    }
  }, [open]);
  useEffect(() => () => void (document.documentElement.style.overflow = ''), []);

  const step = (by: number) => open !== null && show((open + by + photos.length) % photos.length);
  const p = open !== null ? photos[open] : null;

  // the photos either side load ahead, so the next one is already there
  useEffect(() => {
    if (open === null) return;
    for (const by of [1, -1]) {
      const n = photos[(open + by + photos.length) % photos.length];
      const src = n.urlMedium ?? n.urlOriginal;
      if (!src) continue;
      const img = new Image();
      img.src = src;
    }
  }, [open, photos]);

  const share = async () => {
    if (!p) return;
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    if (await copyText(url)) toast.ok(T.copied(isVideo(p)));
  };

  return (
    <>
      <ul className={styles.grid}>
        {photos.map((ph, i) => {
          const video = isVideo(ph);
          const thumb = ph.urlThumb ?? ph.urlMedium ?? ph.urlOriginal;
          const time = clockOf(ph.durationSeconds);
          return (
            <li key={ph.id}>
              <button
                type="button"
                className={`${styles.thumb} ${video ? styles.video : ''}`}
                onClick={(e) => {
                  opener.current = e.currentTarget;
                  show(i);
                }}
                aria-label={`${T.open(video)} ${T.num(i + 1)}${ph.captionFa ? `${T.sep}${ph.captionFa}` : ''}`}
                style={ph.width && ph.height ? { aspectRatio: `${ph.width} / ${ph.height}` } : video ? { aspectRatio: '16 / 9' } : undefined}
              >
                {thumb ? (
                  <img src={thumb} alt={ph.captionFa ?? ''} loading={i < 6 ? 'eager' : 'lazy'} decoding="async" width={ph.width ?? undefined} height={ph.height ?? undefined} />
                ) : (
                  <span className={styles.noPoster} aria-hidden="true" />
                )}
                {video && (
                  <span className={styles.badge} aria-hidden="true">
                    <Icon name="play" size={14} />
                    {time && <span className="ltr">{time}</span>}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label={p ? `${T.item(isVideo(p))} ${T.num((open ?? 0) + 1)} ${T.of} ${T.num(photos.length)}` : T.viewer}
        onCancel={(e) => {
          e.preventDefault();
          show(null);
        }}
        onKeyDown={(e) => {
          if (inPlayer(e.target)) return;
          // the next photo is to the left in Persian, to the right in English
          if (e.key === 'ArrowLeft') step(en ? -1 : 1);
          else if (e.key === 'ArrowRight') step(en ? 1 : -1);
        }}
        onTouchStart={(e) => (touch.current = inPlayer(e.target) ? null : e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) step(dx > 0 === !en ? 1 : -1);
        }}
      >
        {p && (
          <>
            <button type="button" className={styles.close} onClick={() => show(null)} aria-label={T.close}>
              <Icon name="close" size={22} />
            </button>
            {photos.length > 1 && (
              <>
                <button type="button" className={`${styles.nav} ${styles.prev}`} onClick={() => step(-1)} aria-label={T.prev}>
                  <Icon name={en ? 'arrowNext' : 'arrowBack'} size={22} />
                </button>
                <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => step(1)} aria-label={T.next}>
                  <Icon name={en ? 'arrowBack' : 'arrowNext'} size={22} />
                </button>
              </>
            )}
            <figure className={styles.figure}>
              {p.mediaType === 'video' && p.videoUrl ? (
                // key: moving to another item stops this one
                <video key={p.id} className={styles.player} src={p.videoUrl} poster={p.urlMedium ?? undefined} controls playsInline preload="metadata" />
              ) : p.mediaType === 'aparat' && p.aparatHash ? (
                <span key={p.id} className={styles.frame}>
                  <iframe src={APARAT(p.aparatHash)} title={p.captionFa ?? T.aparat} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen loading="lazy" />
                </span>
              ) : (
                <img key={p.id} src={p.urlMedium ?? p.urlOriginal ?? undefined} alt={p.captionFa ?? `${T.item(false)} ${T.num((open ?? 0) + 1)}`} />
              )}
              <figcaption>
                <span aria-live="polite">
                  {p.captionFa && `${p.captionFa} — `}
                  {T.num((open ?? 0) + 1)} {T.of} {T.num(photos.length)}
                </span>
                <span className={styles.actions}>
                  {p.mediaType === 'aparat' && p.aparatHash ? (
                    <a href={`https://www.aparat.com/v/${encodeURIComponent(p.aparatHash)}`} target="_blank" rel="noopener noreferrer">
                      <Icon name="link" size={16} />
                      {T.onAparat}
                    </a>
                  ) : (
                    <a href={(p.mediaType === 'video' ? p.videoUrl : p.urlOriginal) ?? undefined} download target="_blank" rel="noopener noreferrer">
                      <Icon name="download" size={16} />
                      {T.download}
                    </a>
                  )}
                  <button type="button" onClick={share}>
                    <Icon name="share" size={16} />
                    {T.share}
                  </button>
                </span>
              </figcaption>
            </figure>
          </>
        )}
      </dialog>
    </>
  );
}
