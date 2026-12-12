'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { Icon } from '@/components/ui/Icon';
import styles from './PodcastPlayer.module.css';

const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
};

const RATES = [1, 1.25, 1.5, 2, 0.75];

/**
 * An episode player: play / pause, a seek bar and the time (and, with `rates`, the speed). The audio loads only on
 * first play; with `slug`, that first play is counted for the episode.
 */
export function PodcastPlayer({
  src,
  duration,
  title,
  slug,
  rates,
  size,
  en,
}: {
  src: string;
  duration: number | null;
  title: string;
  slug?: string;
  rates?: boolean;
  size?: 'lg';
  en?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const counted = useRef(false);
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [len, setLen] = useState(duration ?? 0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const on = () => {
      setPlaying(true);
      if (slug && !counted.current) {
        counted.current = true;
        void api(`/episodes/${encodeURIComponent(slug)}/play`, { method: 'POST' }).catch(() => undefined);
      }
    };
    const off = () => setPlaying(false);
    const time = () => setT(a.currentTime);
    const meta = () => Number.isFinite(a.duration) && setLen(a.duration);
    const err = () => {
      setFailed(true);
      setPlaying(false);
    };
    a.addEventListener('play', on);
    a.addEventListener('pause', off);
    a.addEventListener('ended', off);
    a.addEventListener('timeupdate', time);
    a.addEventListener('loadedmetadata', meta);
    a.addEventListener('error', err);
    return () => {
      a.removeEventListener('play', on);
      a.removeEventListener('pause', off);
      a.removeEventListener('ended', off);
      a.removeEventListener('timeupdate', time);
      a.removeEventListener('loadedmetadata', meta);
      a.removeEventListener('error', err);
    };
  }, [slug]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      setFailed(false);
      void a.play().catch(() => setFailed(true));
    } else a.pause();
  };

  return (
    <div className={`${styles.player} ${size === 'lg' ? styles.lg : ''}`}>
      <audio ref={audio} src={src} preload="none" />
      <button type="button" className={styles.play} onClick={toggle} aria-label={en ? `${playing ? 'Pause' : 'Play'} “${title}”` : playing ? `توقف «${title}»` : `پخش «${title}»`}>
        <Icon name={playing ? 'pause' : 'play'} size={18} strokeWidth={2.4} />
      </button>
      <input
        type="range"
        className={styles.seek}
        min={0}
        max={Math.max(1, Math.round(len))}
        step={1}
        value={Math.round(t)}
        aria-label={en ? 'Position' : 'جای پخش'}
        aria-valuetext={en ? `${clock(t)} of ${clock(len)}` : faDigits(`${clock(t)} از ${clock(len)}`)}
        onChange={(e) => {
          const a = audio.current;
          if (a) a.currentTime = Number(e.target.value);
          setT(Number(e.target.value));
        }}
        style={{ ['--p' as string]: `${len ? (t / len) * 100 : 0}%` }}
      />
      <span className={`${styles.time} mono`} dir="ltr">
        {failed ? (en ? 'File unavailable' : 'فایل در دسترس نیست') : `${clock(t)} / ${clock(len)}`}
      </span>
      {rates && (
        <button
          type="button"
          className={styles.rate}
          aria-label={`سرعت پخش: ${faDigits(rate)} برابر`}
          onClick={() => {
            const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
            setRate(next);
            if (audio.current) audio.current.playbackRate = next;
          }}
        >
          {rate}x
        </button>
      )}
    </div>
  );
}
