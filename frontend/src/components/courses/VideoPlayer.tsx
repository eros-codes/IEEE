'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, api, errorText } from '@/lib/api';
import type { Playback } from '@/lib/content-types';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import styles from './VideoPlayer.module.css';
import { useApi } from '@/lib/query';

const HEARTBEAT_MS = 15_000;

export interface ProgressResult {
  watchedSeconds: number;
  completed: boolean;
  justCompleted: boolean;
}

/**
 * Plays one lesson from its signed link (GET /lessons/:id/play): MP4 directly, HLS natively or with hls.js,
 * or the provider's own player in a frame. With `track`, it reports progress every 15 s while playing and on
 * pause / end / leaving the page; the server counts only time that really passed, so seeking ahead doesn't count.
 */
export function VideoPlayer({
  lessonId,
  track,
  autoPlay,
  onProgress,
  onEnded,
  title,
}: {
  lessonId: string;
  track?: boolean;
  autoPlay?: boolean;
  onProgress?: (r: ProgressResult) => void;
  onEnded?: () => void;
  title: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  // the signed URL is per viewer and short-lived: a form-style entry (fetched fresh, never shared or kept)
  const play = useApi<Playback>(`/lessons/${lessonId}/play`, { manual: true });
  const pb = play.data ?? null;
  const loading = play.fetching;
  // the stream can fail after the URL was handed out (hls.js, an old browser); cleared for another lesson or a retry
  const [streamErr, setErr] = useState<{ text: string; code?: string; lessonId: string } | null>(null);
  const err = play.error
    ? { text: errorText(play.error), code: play.error instanceof ApiError ? play.error.code : undefined }
    : streamErr?.lessonId === lessonId
      ? streamErr
      : null;
  const watched = useRef(0); // seconds played since the last report
  const lastT = useRef<number | null>(null);
  const reported = useRef(0); // when progress was last sent (set when tracking starts)
  const busy = useRef(false);
  // the latest callbacks, for report() and the 'ended' listener; updated after render, never during it
  const cb = useRef({ onProgress, onEnded });
  useLayoutEffect(() => {
    cb.current = { onProgress, onEnded };
  });

  const { reload } = play;
  const load = useCallback(async () => {
    setErr(null);
    await reload();
  }, [reload]);

  // another lesson: nothing played of it yet
  useEffect(() => {
    watched.current = 0;
    lastT.current = null;
  }, [lessonId]);

  const report = useCallback(
    async (final = false) => {
      if (!track || busy.current) return;
      const v = video.current;
      const position = v ? Math.floor(v.currentTime) : 0;
      const delta = Math.round(watched.current);
      if (!final && delta < 1) return;
      busy.current = true;
      watched.current = 0;
      reported.current = Date.now();
      try {
        const r = await api<ProgressResult>(`/me/lessons/${lessonId}/progress`, { json: { positionSeconds: position, watchedDelta: Math.min(3600, delta) }, keepalive: final });
        cb.current.onProgress?.(r);
      } catch {
        watched.current += delta; // try again with the next beat
      } finally {
        busy.current = false;
      }
    },
    [lessonId, track],
  );

  // attach the source (HLS through hls.js where the browser can't play it itself)
  useEffect(() => {
    const v = video.current;
    if (!pb || pb.kind === 'player' || !v) return;
    let hls: { destroy(): void } | null = null;
    let off = false;
    const resume = () => {
      if (pb.resumeAt > 3 && (!v.duration || pb.resumeAt < v.duration - 5)) v.currentTime = pb.resumeAt;
    };
    v.addEventListener('loadedmetadata', resume, { once: true });
    if (pb.kind === 'mp4' || v.canPlayType('application/vnd.apple.mpegurl')) v.src = pb.url;
    else
      void import('hls.js').then(({ default: Hls }) => {
        if (off) return;
        if (!Hls.isSupported()) return setErr({ text: 'این مرورگر نمی‌تونه این ویدیو رو پخش کنه؛ مرورگر رو به‌روز کن.', lessonId });
        const h = new Hls({ maxBufferLength: 30 });
        h.loadSource(pb.url);
        h.attachMedia(v);
        h.on(Hls.Events.ERROR, (_e: unknown, d: { fatal?: boolean }) => d.fatal && setErr({ text: 'پخش ویدیو قطع شد.', code: 'stream', lessonId }));
        hls = h;
      });
    return () => {
      off = true;
      v.removeEventListener('loadedmetadata', resume);
      hls?.destroy();
      v.removeAttribute('src');
      v.load();
    };
  }, [pb, lessonId]);

  // count only real playback (small steps of timeupdate), not jumps made by seeking
  useEffect(() => {
    const v = video.current;
    if (!v || !track) return;
    reported.current = Date.now();
    const onTime = () => {
      const t = v.currentTime;
      if (lastT.current !== null && !v.paused) {
        const step = t - lastT.current;
        if (step > 0 && step < 2) watched.current += step / (v.playbackRate || 1);
      }
      lastT.current = t;
      if (Date.now() - reported.current >= HEARTBEAT_MS) void report();
    };
    const onSeek = () => (lastT.current = v.currentTime);
    const onPause = () => void report();
    const onEnd = () => {
      void report(true);
      cb.current.onEnded?.();
    };
    const onHide = () => document.visibilityState === 'hidden' && void report(true);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('seeked', onSeek);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', onEnd);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('seeked', onSeek);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('ended', onEnd);
      document.removeEventListener('visibilitychange', onHide);
      void report(true);
    };
  }, [track, report, pb]);

  // the provider's player in a frame gives no events: count visible time instead
  useEffect(() => {
    if (!track || pb?.kind !== 'player') return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        watched.current += HEARTBEAT_MS / 1000;
        void report();
      }
    }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [track, pb, report]);

  if (err)
    return (
      <div className={`${styles.box} ${styles.msg}`} role="alert">
        <Icon name={err.code === 'not_enrolled' ? 'shield' : 'alert'} size={26} />
        <p>{err.text}</p>
        {err.code !== 'not_enrolled' && (
          <button type="button" onClick={() => void load()}>
            <Icon name="refresh" size={16} />
            تلاش دوباره
          </button>
        )}
      </div>
    );
  return (
    <div className={styles.box}>
      {loading && (
        <div className={styles.wait} aria-label="در حال آماده‌سازی ویدیو">
          <Spinner size={28} />
        </div>
      )}
      {pb?.kind === 'player' ? (
        <iframe src={pb.url} title={title} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen className={styles.frame} />
      ) : (
        <video
          ref={video}
          className={styles.video}
          controls
          playsInline
          preload="metadata"
          autoPlay={autoPlay}
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          onError={() => pb && new Date(pb.expiresAt).getTime() < Date.now() + 60_000 && void load()}
          aria-label={title}
        />
      )}
    </div>
  );
}
