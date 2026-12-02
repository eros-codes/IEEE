'use client';

import { useEffect, useId, useRef } from 'react';
import { Icon } from './Icon';
import styles from './Modal.module.css';

/**
 * A modal on the native <dialog>: the browser keeps focus inside, makes the page behind inert and closes on Esc.
 * `busy` keeps it open while a request runs.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  busy,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  busy?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      if (!d.open) d.showModal();
      document.documentElement.style.overflow = 'hidden';
      return () => {
        document.documentElement.style.overflow = '';
      };
    }
    if (d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${wide ? styles.wide : ''}`}
      aria-labelledby={`${id}-t`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busyRef.current) onClose();
      }}
      onMouseDown={(e) => {
        // a press on the backdrop (the dialog element itself, outside the box) closes it
        if (e.target === ref.current && !busyRef.current) onClose();
      }}
    >
      {open && (
        <div className={styles.box}>
          <div className={styles.head}>
            <h2 id={`${id}-t`}>{title}</h2>
            <button type="button" className={styles.x} onClick={onClose} disabled={busy} aria-label="بستن">
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className={styles.body}>{children}</div>
          {footer && <div className={styles.foot}>{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
