'use client';

import { useToast } from '@/contexts/ToastContext';
import { copyText } from '@/lib/hooks';
import { Icon } from '@/components/ui/Icon';
import styles from './ShareButton.module.css';

/** The phone's share sheet where there is one; otherwise copies the link. */
export function ShareButton({ title, en }: { title: string; en?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const url = window.location.href.split('#')[0].split('?')[0];
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    if (await copyText(url)) toast.ok(en ? 'Link copied' : 'لینک مطلب کپی شد');
    else toast.error(en ? 'Could not copy the link' : 'کپی نشد');
  };
  return (
    <button type="button" className={styles.btn} onClick={share}>
      <Icon name="share" size={16} />
      {en ? 'Share' : 'اشتراک‌گذاری'}
    </button>
  );
}
