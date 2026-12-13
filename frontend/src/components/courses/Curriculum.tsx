'use client';

import { useState } from 'react';
import type { CourseDetail } from '@/lib/content-types';
import { clock } from '@/lib/courses';
import { faDigits } from '@/lib/fa';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { VideoPlayer } from './VideoPlayer';
import styles from './Curriculum.module.css';

/**
 * The course outline: sections that open and close, free previews that play in a dialog, the rest locked. `planned`:
 * a course still to come, titles only.
 */
export function Curriculum({ sections, planned }: { slug: string; sections: CourseDetail['sections']; planned?: boolean }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(sections[0] ? [sections[0].id] : []));
  const [preview, setPreview] = useState<{ id: string; title: string } | null>(null);
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <>
      <div className={styles.list}>
        {sections
          .filter((s) => s.lessons.length)
          .map((s, i) => {
            const isOpen = open.has(s.id);
            const total = s.lessons.reduce((a, l) => a + (l.durationSeconds ?? 0), 0);
            return (
              <div key={s.id} className={styles.section}>
                <button type="button" className={styles.head} aria-expanded={isOpen} aria-controls={`sec-${s.id}`} onClick={() => toggle(s.id)}>
                  <strong>
                    بخش {faDigits(i + 1)}: {s.titleFa}
                  </strong>
                  <span className={styles.count}>
                    {faDigits(s.lessons.length)} درس
                    {total > 0 && (
                      <span className="mono" dir="ltr">
                        {' '}
                        ، {clock(total)}
                      </span>
                    )}
                  </span>
                  <Icon name="chevronDown" size={18} className={styles.chev} />
                </button>
                <ul id={`sec-${s.id}`} hidden={!isOpen} className={styles.lessons}>
                  {s.lessons.map((l) => (
                    <li key={l.id}>
                      {planned ? (
                        <div className={styles.row}>
                          <span className={styles.bullet} aria-hidden="true" />
                          <span className={styles.title}>{l.titleFa}</span>
                        </div>
                      ) : l.isFreePreview ? (
                        <button type="button" className={styles.row} onClick={() => setPreview({ id: l.id, title: l.titleFa })}>
                          <Icon name="play" size={15} className={styles.icPlay} />
                          <span className={styles.title}>{l.titleFa}</span>
                          <span className={styles.free}>پیش‌نمایش رایگان</span>
                          <span className={`${styles.len} mono`} dir="ltr">
                            {clock(l.durationSeconds)}
                          </span>
                        </button>
                      ) : (
                        <div className={styles.row}>
                          <Icon name="lock" size={15} className={styles.icLock} />
                          <span className={styles.title}>{l.titleFa}</span>
                          <span className={`${styles.len} mono`} dir="ltr">
                            {clock(l.durationSeconds)}
                          </span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
      </div>
      {preview && (
        <Modal open wide title={preview.title} onClose={() => setPreview(null)}>
          <VideoPlayer lessonId={preview.id} title={preview.title} autoPlay />
        </Modal>
      )}
    </>
  );
}
