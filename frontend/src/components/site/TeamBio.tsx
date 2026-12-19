'use client';

import { useEffect, useRef, useState } from 'react';
import type { TeamMember } from '@/lib/content-types';
import { Modal } from '@/components/ui/Modal';
import styles from './TeamGrid.module.css';

/**
 * A member's introduction on their card: the first three lines, and «بیشتر» when the text runs longer, which opens
 * all of it. Whether it runs longer is measured, not guessed from its length: cards are narrower on a phone.
 */
export function TeamBio({ member, role, photo, en }: { member: TeamMember; role: React.ReactNode; photo: React.ReactNode; en?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [clipped, setClipped] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const measure = () => setClipped(p.scrollHeight > p.clientHeight + 1);
    measure();
    const o = new ResizeObserver(measure);
    o.observe(p);
    return () => o.disconnect();
  }, []);

  return (
    <>
      <p ref={ref} className={styles.bio}>
        {member.bioFa}
      </p>
      {clipped && (
        <button type="button" className={styles.more} onClick={() => setOpen(true)} aria-haspopup="dialog">
          {en ? 'More' : 'بیشتر'}
          <span className="sr-only">{en ? ` about ${member.fullNameFa}` : ` دربارهٔ ${member.fullNameFa}`}</span>
        </button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={member.fullNameFa}>
        <div className={styles.full}>
          {photo}
          <span className={styles.role}>{role}</span>
          <p>{member.bioFa}</p>
        </div>
      </Modal>
    </>
  );
}
