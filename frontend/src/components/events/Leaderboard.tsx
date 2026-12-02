'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Leaderboard as Board } from '@/lib/content-types';
import { faDigits, time } from '@/lib/fa';
import styles from './Leaderboard.module.css';

const POLL_MS = 30_000;

/** "02:14" from milliseconds (a run's best time). */
const runTime = (ms: number | null) => {
  if (ms === null) return '—';
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** The scoreboard. While the competition runs it re-reads the scores every 30 seconds (only when the tab is visible). */
export function Leaderboard({ slug, initial, live }: { slug: string; initial: Board; live: boolean }) {
  const [board, setBoard] = useState(initial);
  const [at, setAt] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const b = await api<Board>(`/events/${encodeURIComponent(slug)}/leaderboard`);
        if (!stop) {
          setBoard(b);
          setAt(new Date().toISOString());
        }
      } catch {
        /* keep the last board; the next poll tries again */
      }
    };
    void load();
    const t = setInterval(load, POLL_MS);
    const onVis = () => !document.hidden && void load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [slug, live]);

  const rounds = board.rounds;
  return (
    <section className={styles.board} aria-labelledby="lb-title">
      <div className={styles.head}>
        <h2 id="lb-title">
          {live && <span className={styles.live} aria-hidden="true" />}
          {live ? 'نتایج زنده' : 'جدول نتایج'}
        </h2>
        <span className={styles.meta} aria-live="polite">
          {at && `به‌روزرسانی: ${time(at)}`}
          {at && rounds.length > 0 && ' · '}
          {rounds.length > 0 && `${faDigits(rounds.length)} راند`}
        </span>
      </div>
      {board.rows.length === 0 ? (
        <p className={styles.empty}>هنوز امتیازی ثبت نشده؛ با شروع راند اول، نتایج اینجا میاد.</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col" className={styles.rankCol}>
                  رتبه
                </th>
                <th scope="col">تیم</th>
                {rounds.map((r) => (
                  <th key={r.roundNo} scope="col" className={styles.num}>
                    {r.roundLabelFa || `راند ${faDigits(r.roundNo)}`}
                  </th>
                ))}
                <th scope="col" className={styles.num}>
                  امتیاز
                </th>
                <th scope="col" className={styles.num}>
                  بهترین زمان
                </th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((r) => (
                <tr key={r.key} className={r.disqualified ? styles.dq : r.rank === 1 ? styles.first : undefined}>
                  <td className={styles.rank} data-rank={r.rank ?? undefined}>
                    {r.rank ? faDigits(r.rank) : '—'}
                  </td>
                  <th scope="row" className={styles.team}>
                    <bdi>{r.name}</bdi>
                    {r.disqualified && <span className={styles.dqTag}>حذف شده</span>}
                  </th>
                  {rounds.map((x) => (
                    <td key={x.roundNo} className={styles.num}>
                      {r.rounds[String(x.roundNo)] !== undefined ? faDigits(r.rounds[String(x.roundNo)]) : '—'}
                    </td>
                  ))}
                  <td className={`${styles.num} ${styles.total}`}>{faDigits(r.total)}</td>
                  <td className={`${styles.num} mono`} dir="ltr">
                    {runTime(r.bestTimeMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
