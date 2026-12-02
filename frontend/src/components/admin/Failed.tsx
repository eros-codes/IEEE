'use client';

import { Button } from '../ui/Button';
import a from './admin.module.css';

/** A load that failed, with a retry. */
export function Failed({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div className={a.empty} role="alert">
      <p>{text}</p>
      <Button variant="secondary" onClick={retry}>
        تلاش دوباره
      </Button>
    </div>
  );
}
