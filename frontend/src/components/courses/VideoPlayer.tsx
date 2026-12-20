'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, api, errorText } from '@/lib/api';
import type { Playback } from '@/lib/content-types';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import styles from './VideoPlayer.module.css';
import { Watermark } from './Watermark';
import { useApi } from '@/lib/query';

const HEARTBEAT_MS = 15_000;

export interface ProgressResult {
  watchedSeconds: number;
  completed: boolean;
  justCompleted: boolean;
}

/** Why the player stopped on its own: another device took over, playback was blocked, or the watermark was removed. */
interface Stop {
  text: string;
  /** offer "play here" (takes the stream back from the other device) */
  takeOver: boolean;
}

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
type IosVideo = HTMLVideoElement & { webkitExitFullscreen?: () => void };

const fullscreenElement = () => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null;

/**
 * Plays one lesson from its signed link (GET /lessons/:id/play): MP4 directly, HLS natively or with hls.js,
 * or the provider's own player in a frame. With `track`, it reports progress every 15 s while playing and on
 * pause / end / leaving the page; the server counts only time that really passed, so seeking ahead doesn't count.
 *
 * A signed-in viewer's playback is a session on the server: one stream at a time per account (another device taking
 * over stops this one, with an offer to play here again), and a moving watermark with their name, part of their
 * phone number and the session's code. Full screen always takes the player's frame (so the watermark comes along),
 * never the bare video; picture-in-picture and casting are off for the same reason.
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
  const box = useRef<HTMLDivElement>(null);
  // the signed URL is per viewer and short-lived: a form-style entry (fetched fresh, never shared or kept)
  const play = useApi<Playback>(`/lessons/${lessonId}/play`, { manual: true });
  const pb = play.data ?? null;
  const loading = play.fetching;
  // the stream can fail after the URL was handed out (hls.js, an old browser); cleared for another lesson or a retry
  const [streamErr, setErr] = useState<{ text: string; code?: string; lessonId: string } | null>(null);
  const [stopped, setStop] = useState<(Stop & { lessonId: string }) | null>(null);
  const stop = stopped?.lessonId === lessonId ? stopped : null;
  // full screen drawn by the page itself (iPhone, where only the bare video could go full screen)
  const [cover, setCover] = useState(false);
  const [isFull, setFull] = useState(false);
  const err = play.error
    ? { text: errorText(play.error), code: play.error instanceof ApiError ? play.error.code : undefined }
    : streamErr?.lessonId === lessonId
      ? streamErr
      : null;
  const watched = useRef(0); // seconds played since the last report
  const lastT = useRef<number | null>(null);
  const reported = useRef(0); // when progress was last sent (set when tracking starts)
  const busy = useRef(false);
  const resumeAt = useRef<number | null>(null); // where to continue after fetching a fresh link
  const lastReload = useRef(0);
  // the latest callbacks, for report() and the 'ended' listener; updated after render, never during it
  const cb = useRef({ onProgress, onEnded });
  // the playback session now on screen: a last report from the previous one (sent as it's replaced by our own
  // "play here") is refused by the server, and that refusal mustn't stop the new playback
  const currentSid = useRef<string | null>(null);
  useLayoutEffect(() => {
    cb.current = { onProgress, onEnded };
    currentSid.current = pb?.session?.id ?? null;
  });

  const { reload } = play;
  const load = useCallback(
    async (keepPosition = false) => {
      setErr(null);
      setStop(null);
      resumeAt.current = keepPosition && video.current ? video.current.currentTime : null;
      lastReload.current = Date.now();
      await reload();
    },
    [reload],
  );

  const halt = useCallback(
    (s: Stop) => {
      video.current?.pause();
      setStop({ ...s, lessonId });
    },
    [lessonId],
  );

  // another lesson: nothing played of it yet
  useEffect(() => {
    watched.current = 0;
    lastT.current = null;
  }, [lessonId]);

  /** The server ended this playback (another device, an admin): stop here and say why. */
  const stoppedBy = useCallback(
    (e: unknown) => {
      if (!(e instanceof ApiError)) return false;
      if (e.code === 'playback_replaced') halt({ text: e.message, takeOver: true });
      else if (e.code === 'playback_revoked') halt({ text: e.message, takeOver: false });
      else return false;
      return true;
    },
    [halt],
  );

  const report = useCallback(
    async (final = false) => {
      if (!track || busy.current || stop) return;
      const v = video.current;
      const position = v ? Math.floor(v.currentTime) : 0;
      const delta = Math.round(watched.current);
      if (!final && delta < 1) return;
      busy.current = true;
      watched.current = 0;
      reported.current = Date.now();
      try {
        const r = await api<ProgressResult>(`/me/lessons/${lessonId}/progress`, {
          json: { positionSeconds: position, watchedDelta: Math.min(3600, delta), ...(pb?.session ? { sessionId: pb.session.id } : {}) },
          keepalive: final,
        });
        cb.current.onProgress?.(r);
      } catch (e) {
        const sid = pb?.session?.id ?? null;
        if (sid && sid !== currentSid.current) return; // an earlier playback's last word: not ours to act on
        if (!stoppedBy(e)) watched.current += delta; // try again with the next beat
      } finally {
        busy.current = false;
      }
    },
    [lessonId, track, pb, stop, stoppedBy],
  );

  /**
   * The stream failed. With a session, ask the server why: another device took over → stop and offer to play
   * here; otherwise (the link ran out) fetch a fresh one and continue where it was, at most every 10 s.
   */
  const onStreamError = useCallback(async () => {
    if (!pb || stop) return;
    if (pb.session) {
      try {
        const s = await api<{ state: string; message: string | null }>(`/me/playback/${pb.session.id}`);
        if (s.state === 'replaced') return halt({ text: s.message ?? '', takeOver: true });
        if (s.state === 'revoked') return halt({ text: s.message ?? '', takeOver: false });
      } catch {
        // can't tell: treat it as a link that ran out
      }
    } else if (new Date(pb.expiresAt).getTime() > Date.now() + 60_000) return; // not the link: the browser's own error shows
    if (Date.now() - lastReload.current > 10_000) void load(true);
  }, [pb, stop, halt, load]);

  // attach the source (HLS through hls.js where the browser can't play it itself)
  useEffect(() => {
    const v = video.current;
    if (!pb || pb.kind === 'player' || !v) return;
    let hls: { destroy(): void } | null = null;
    let off = false;
    const resume = () => {
      const at = resumeAt.current ?? pb.resumeAt;
      resumeAt.current = null;
      if (at > 3 && (!v.duration || at < v.duration - 5)) v.currentTime = at;
    };
    v.addEventListener('loadedmetadata', resume, { once: true });
    if (pb.kind === 'mp4' || v.canPlayType('application/vnd.apple.mpegurl')) v.src = pb.url;
    else
      void import('hls.js').then(({ default: Hls }) => {
        if (off) return;
        if (!Hls.isSupported()) return setErr({ text: 'این مرورگر قادر به پخش این ویدیو نیست؛ لطفاً مرورگر خود را به‌روزرسانی کنید.', lessonId });
        // no bigger picture than the player shows (less to download on a phone)
        const h = new Hls({ maxBufferLength: 30, capLevelToPlayerSize: true });
        h.loadSource(pb.url);
        h.attachMedia(v);
        h.on(Hls.Events.ERROR, (_e: unknown, d: { fatal?: boolean }) => {
          if (d.fatal) void onStreamError();
        });
        hls = h;
      });
    return () => {
      off = true;
      v.removeEventListener('loadedmetadata', resume);
      hls?.destroy();
      v.removeAttribute('src');
      v.load();
    };
    // onStreamError changes with `stop`; the source must not be re-attached for that
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // full screen: always the frame (video + watermark). The bare video or the provider's frame going full screen
  // (a browser's own button, a double click) is moved to the frame; picture-in-picture is left at once.
  useEffect(() => {
    const v = video.current as IosVideo | null;
    const onFs = () => {
      const el = fullscreenElement();
      setFull(!!el && el === box.current);
      if (el && el !== box.current && box.current?.contains(el)) {
        void (document.exitFullscreen?.() ?? Promise.resolve()).then(() => enterFull());
      }
    };
    const onIosFull = () => {
      // iPhone: only the bare video can go full screen there, without the watermark: use the page instead
      v?.webkitExitFullscreen?.();
      setCover(true);
    };
    const onPip = () => void document.exitPictureInPicture?.().catch(() => undefined);
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    v?.addEventListener('webkitbeginfullscreen', onIosFull);
    v?.addEventListener('enterpictureinpicture', onPip);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      v?.removeEventListener('webkitbeginfullscreen', onIosFull);
      v?.removeEventListener('enterpictureinpicture', onPip);
    };
  }, [pb]);

  // the page's own full screen closes with Escape
  useEffect(() => {
    if (!cover) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCover(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cover]);

  function enterFull() {
    const b = box.current as FsEl | null;
    if (!b) return;
    if (b.requestFullscreen) void b.requestFullscreen().catch(() => setCover(true));
    else if (b.webkitRequestFullscreen) b.webkitRequestFullscreen();
    else setCover(true);
  }
  function toggleFull() {
    if (cover) return setCover(false);
    if (fullscreenElement()) return void document.exitFullscreen?.();
    enterFull();
  }

  const onTamper = useCallback(() => halt({ text: 'برای پخش، نوشتهٔ روی ویدیو باید سر جای خود بماند. لطفاً صفحه را دوباره باز کنید.', takeOver: true }), [halt]);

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
  // the phone number kept left-to-right inside the Persian line (Unicode isolates)
  const marks = pb?.watermark ? [`${pb.watermark.name} · \u2066${pb.watermark.phone}\u2069`, pb.session?.code ?? ''].filter(Boolean) : null;
  return (
    <div ref={box} className={`${styles.box} ${cover ? styles.cover : ''}`} onContextMenu={(e) => e.preventDefault()}>
      {loading && (
        <div className={styles.wait} aria-label="در حال آماده‌سازی ویدیو">
          <Spinner size={28} />
        </div>
      )}
      {pb?.kind === 'player' ? (
        <iframe src={pb.url} title={title} allow="autoplay; encrypted-media" className={styles.frame} />
      ) : (
        <video
          ref={video}
          className={styles.video}
          controls
          playsInline
          preload="metadata"
          autoPlay={autoPlay}
          controlsList="nodownload nofullscreen noremoteplayback"
          disablePictureInPicture
          disableRemotePlayback
          onError={() => void onStreamError()}
          aria-label={title}
        />
      )}
      {pb && marks && !stop && <Watermark key={pb.session?.id ?? 'guest'} lines={marks} box={box} onTamper={onTamper} />}
      {pb && !stop && (
        <button type="button" className={styles.fullBtn} onClick={toggleFull} aria-label={isFull || cover ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}>
          <Icon name={isFull || cover ? 'shrink' : 'expand'} size={18} />
        </button>
      )}
      {stop && (
        <div className={`${styles.msg} ${styles.over}`} role="alert">
          <Icon name="shield" size={26} />
          <p>{stop.text}</p>
          {stop.takeOver && (
            <button type="button" onClick={() => void load(true)}>
              <Icon name="play" size={16} />
              پخش در این دستگاه
            </button>
          )}
        </div>
      )}
    </div>
  );
}
