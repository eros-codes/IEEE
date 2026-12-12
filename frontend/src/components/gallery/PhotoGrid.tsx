'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useToast } from '@/contexts/ToastContext';
import type { Photo } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { copyText } from '@/lib/hooks';
import { Icon } from '@/components/ui/Icon';
import styles from './PhotoGrid.module.css';

/**
 * The album: photos in columns, each opening a full-screen viewer (arrows, swipe, Esc).
 * The address keeps ?photo=<id> so one photo can be shared.
 */
const noSubscribe = () => () => {};

export function PhotoGrid({ photos, title }: { photos: Photo[]; title: string }) {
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
      const img = new Image();
      img.src = n.urlMedium ?? n.urlOriginal;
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
    if (await copyText(url)) toast.ok('لینک این عکس کپی شد');
  };

  return (
    <>
      <ul className={styles.grid}>
        {photos.map((ph, i) => (
          <li key={ph.id}>
            <button
              type="button"
              className={styles.thumb}
              onClick={(e) => {
                opener.current = e.currentTarget;
                show(i);
              }}
              aria-label={`نمایش عکس ${faDigits(i + 1)}${ph.captionFa ? `: ${ph.captionFa}` : ''}`}
              style={ph.width && ph.height ? { aspectRatio: `${ph.width} / ${ph.height}` } : undefined}
            >
              <img
                src={ph.urlThumb ?? ph.urlMedium ?? ph.urlOriginal}
                alt={ph.captionFa ?? ''}
                loading={i < 6 ? 'eager' : 'lazy'}
                decoding="async"
                width={ph.width ?? undefined}
                height={ph.height ?? undefined}
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label={p ? `عکس ${faDigits((open ?? 0) + 1)} از ${faDigits(photos.length)}` : 'نمایش عکس'}
        onCancel={(e) => {
          e.preventDefault();
          show(null);
        }}
        onKeyDown={(e) => {
          // RTL: the next photo is to the left
          if (e.key === 'ArrowLeft') step(1);
          else if (e.key === 'ArrowRight') step(-1);
        }}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) step(dx > 0 ? 1 : -1);
        }}
      >
        {p && (
          <>
            <button type="button" className={styles.close} onClick={() => show(null)} aria-label="بستن">
              <Icon name="close" size={22} />
            </button>
            {photos.length > 1 && (
              <>
                <button type="button" className={`${styles.nav} ${styles.prev}`} onClick={() => step(-1)} aria-label="عکس قبلی">
                  <Icon name="arrowBack" size={22} />
                </button>
                <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => step(1)} aria-label="عکس بعدی">
                  <Icon name="arrowNext" size={22} />
                </button>
              </>
            )}
            <figure className={styles.figure}>
              <img key={p.id} src={p.urlMedium ?? p.urlOriginal} alt={p.captionFa ?? ''} />
              <figcaption>
                <span aria-live="polite">
                  {p.captionFa && `${p.captionFa} · `}
                  {faDigits((open ?? 0) + 1)} از {faDigits(photos.length)}
                </span>
                <span className={styles.actions}>
                  <a href={p.urlOriginal} download target="_blank" rel="noopener noreferrer">
                    <Icon name="download" size={16} />
                    دانلود
                  </a>
                  <button type="button" onClick={share}>
                    <Icon name="share" size={16} />
                    اشتراک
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
