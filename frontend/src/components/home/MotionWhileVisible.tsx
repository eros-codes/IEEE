'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A wrapper whose CSS animations run only while it's on screen: the hero's circuit keeps a few dozen SVG strokes
 * moving forever, and stroke animations are painted on the main thread every frame. Scrolled away (or in a
 * background tab), they pause; nothing changes for the eye.
 */
export function MotionWhileVisible({ className, style, children }: { className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setPaused(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} style={style} data-paused={paused ? '' : undefined}>
      {children}
    </div>
  );
}
