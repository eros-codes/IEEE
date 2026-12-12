'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { historyText, type AdminEvent } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import { formatDateTime } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { FormError } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import a from '../admin.module.css';
import styles from './Events.module.css';

/**
 * The two ways to take an event away. Delete: only while it has gathered nothing (no registrations, payments,
 * certificates…), and it's gone for good. Archive: for everything else that is over, cancelled or never published;
 * it disappears from the site and the list, keeps its history, and can be brought back.
 */
export function RemoveActions({ event, onChange }: { event: AdminEvent; onChange: (e: AdminEvent) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const why = historyText(event.history);
  const archived = !!event.archivedAt;

  const archive = async (on: boolean) => {
    setBusy('archive');
    try {
      await api(`/admin/events/${event.id}/archive`, { method: 'POST', json: { archived: on } });
      onChange(await api<AdminEvent>(`/admin/events/${event.id}`));
      toast.ok(on ? 'رویداد بایگانی شد و از سایت برداشته شد' : 'رویداد از بایگانی برگشت');
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    setErr(null);
    try {
      await api(`/admin/events/${event.id}`, { method: 'DELETE' });
      toast.ok('رویداد حذف شد');
      router.replace('/admin/events');
    } catch (e) {
      setErr(errorText(e));
      setBusy(null);
    }
  };

  return (
    <section className={a.box} aria-labelledby="remove-t">
      <div className={a.boxHead}>
        <h2 id="remove-t">بایگانی و حذف</h2>
      </div>

      {archived ? (
        <>
          <p className={a.small}>از {formatDateTime(event.archivedAt!)} بایگانی شده: روی سایت نیست و فقط توی برگهٔ «بایگانی» فهرست رویدادها دیده می‌شه.</p>
          <Button variant="secondary" onClick={() => void archive(false)} loading={busy === 'archive'} disabled={!!busy} full>
            خارج کردن از بایگانی
          </Button>
        </>
      ) : event.archivable ? (
        <>
          <Button variant="secondary" onClick={() => void archive(true)} loading={busy === 'archive'} disabled={!!busy} full>
            <Icon name="eyeOff" size={16} />
            بایگانی
          </Button>
          <p className={a.small}>از سایت و فهرست رویدادها برداشته می‌شه؛ ثبت‌نام‌ها، پرداخت‌ها و استعلام گواهی‌ها سالم می‌مونن و هر وقت بخوای برمی‌گرده.</p>
        </>
      ) : (
        <p className={a.small}>بایگانی بعد از برگزاری یا لغو رویداد ممکنه.</p>
      )}

      {event.deletable ? (
        <Button variant="ghost" className={styles.dangerText} onClick={() => (setErr(null), setConfirm(true))} disabled={!!busy} full>
          <Icon name="trash" size={16} />
          حذف رویداد
        </Button>
      ) : (
        <p className={a.small}>حذف نمی‌شه چون {why} داره؛ سابقه‌اش باید بمونه.</p>
      )}

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        busy={busy === 'delete'}
        title="حذف رویداد"
        footer={
          <>
            <Button variant="danger" onClick={() => void remove()} loading={busy === 'delete'}>
              حذف برای همیشه
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy === 'delete'}>
              منصرف شدم
            </Button>
          </>
        }
      >
        <p className={a.small}>
          «{event.titleFa}» با جلسه‌ها، فرم ثبت‌نام، سخنران‌ها، حامی‌ها، برگزارکننده‌ها و کدهای تخفیف خودش حذف می‌شه و برنمی‌گرده. خبرها و آلبوم‌هایی که بهش وصل بودن می‌مونن، فقط
          دیگه به این رویداد وصل نیستن.
        </p>
        <FormError>{err}</FormError>
      </Modal>
    </section>
  );
}
