'use client';

import { useEffect, type RefObject } from 'react';
import styles from './VideoPlayer.module.css';

/** Where the mark may sit (percent of the player), and how often it moves. */
const SPOTS = { minX: 4, maxX: 62, minY: 6, maxY: 78 };
const MOVE_MS = [6_000, 11_000] as const;
const CHECK_MS = 1_500;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * The viewer's name, part of their phone number and the playback's code over the video, moving to a new spot every
 * few seconds: a screen recording that leaks says whose account it came from (the code leads to the playback's
 * time and IP in the admin panel).
 *
 * It also watches itself: removed, hidden, emptied, shrunk or made transparent (the browser's dev tools, an
 * extension), it calls `onTamper` and the player stops. Not a lock a determined person can't pick, but the easy way
 * out (delete one element) doesn't work. The element is made here, outside React's tree, so removing it from the
 * page can't break the page when React later re-renders.
 */
export function Watermark({ lines, box, onTamper }: { lines: string[]; box: RefObject<HTMLDivElement | null>; onTamper: () => void }) {
  const text = lines.join('\n');
  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const parts = text.split('\n');
    const m = document.createElement('div');
    m.className = styles.mark;
    m.setAttribute('aria-hidden', 'true');
    m.dir = 'auto';
    for (const p of parts) {
      const s = document.createElement('span');
      s.textContent = p;
      m.append(s);
    }
    // a random spot where the whole mark fits inside the player (small players: less room to move)
    const place = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      const maxX = Math.max(SPOTS.minX, Math.min(SPOTS.maxX, 100 - (m.offsetWidth / w) * 100 - 3));
      const maxY = Math.max(SPOTS.minY, Math.min(SPOTS.maxY, 100 - (m.offsetHeight / h) * 100 - 22)); // above the controls
      m.style.insetInlineStart = `${rand(SPOTS.minX, maxX)}%`;
      m.style.top = `${rand(SPOTS.minY, maxY)}%`;
    };
    host.append(m);
    place();

    let fired = false;
    const expected = parts.join(' ');
    const check = () => {
      if (fired) return;
      const ok = (() => {
        if (!m.isConnected || !host.contains(m)) return false;
        if (m.innerText.replace(/\s+/g, ' ').trim() !== expected) return false;
        const cs = getComputedStyle(m);
        if (cs.display === 'none' || cs.visibility !== 'visible' || Number(cs.opacity) < 0.2) return false;
        if (cs.color === 'transparent' || /rgba\(.*,\s*0(\.0\d*)?\)$/.test(cs.color)) return false;
        const r = m.getBoundingClientRect();
        const h = host.getBoundingClientRect();
        if (r.width < 40 || r.height < 10) return false;
        // still on the player (not pushed off it)
        return r.right > h.left && r.left < h.right && r.bottom > h.top && r.top < h.bottom;
      })();
      if (!ok) {
        fired = true;
        onTamper();
      }
    };
    const obs = new MutationObserver(check);
    obs.observe(host, { childList: true, subtree: true, attributes: true, characterData: true });
    const iv = setInterval(check, CHECK_MS);
    let t: ReturnType<typeof setTimeout>;
    const move = () => {
      place();
      t = setTimeout(move, rand(...MOVE_MS));
    };
    t = setTimeout(move, rand(...MOVE_MS));
    return () => {
      obs.disconnect();
      clearInterval(iv);
      clearTimeout(t);
      m.remove();
    };
  }, [box, onTamper, text]);
  return null;
}
