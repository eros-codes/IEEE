'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { type AdminEvent } from '@/lib/admin-events';
import { api, errorText } from '@/lib/api';
import { Button } from '../../ui/Button';
import { Field, FormError, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import a from '../admin.module.css';
import styles from './Events.module.css';

/** Publish / back to draft / cancel. Unsaved changes are saved first, so what goes live is what's on screen. */
export function StatusActions({ event, dirty, save, onChange }: { event: AdminEvent; dirty: boolean; save: () => Promise<AdminEvent | null>; onChange: (e: AdminEvent) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const defaultMsg = useMemo(
    () => `رویداد «${event.titleFa}» لغو شد. ${BigInt(event.price) > 0n ? 'برای بازگشت وجه با ما در تماس باشید.' : ''}`.trim(),
    [event.titleFa, event.price],
  );

  const go = async (status: 'published' | 'draft' | 'cancelled') => {
    setBusy(status);
    setErr(null);
    try {
      const cur = dirty ? await save() : event;
      if (!cur) return;
      await api(`/admin/events/${cur.id}/status`, { method: 'POST', json: { status, ...(status === 'cancelled' ? { message: msg.trim() || null } : {}) } });
      onChange(await api<AdminEvent>(`/admin/events/${cur.id}`));
      setCancelOpen(false);
      toast.ok(status === 'published' ? 'رویداد منتشر شد' : status === 'draft' ? 'رویداد به پیش‌نویس برگشت' : 'رویداد لغو شد و به ثبت‌نامی‌ها پیامک رفت');
    } catch (e) {
      if (status === 'cancelled') setErr(errorText(e));
      else toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  if (event.status === 'cancelled') return null;
  return (
    <>
      <div className={styles.statusBtns}>
        {event.status === 'draft' ? (
          <Button variant="secondary" onClick={() => void go('published')} loading={busy === 'published'} disabled={!!busy} full>
            <Icon name="send" size={16} />
            {dirty ? 'ذخیره و انتشار' : 'انتشار'}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void go('draft')} loading={busy === 'draft'} disabled={!!busy} full>
            برگرداندن به پیش‌نویس
          </Button>
        )}
        <Button variant="ghost" className={styles.dangerText} onClick={() => (setMsg(defaultMsg), setCancelOpen(true))} disabled={!!busy} full>
          لغو رویداد
        </Button>
      </div>
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        busy={busy === 'cancelled'}
        title="لغو رویداد"
        footer={
          <>
            <Button variant="danger" onClick={() => void go('cancelled')} loading={busy === 'cancelled'}>
              لغو رویداد و ارسال پیامک
            </Button>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={busy === 'cancelled'}>
              منصرف شدم
            </Button>
          </>
        }
      >
        <p className={a.small}>
          این کار برنمی‌گرده. ثبت‌نام‌های در انتظار پرداخت و لیست انتظار لغو می‌شن؛ ثبت‌نام‌های پرداخت‌شده تا وقتی مالی بازگشت وجه بزنه قطعی می‌مونن. این پیامک برای همهٔ ثبت‌نامی‌ها
          فرستاده می‌شه:
        </p>
        <Field label="متن پیامک">{({ id }) => <Textarea id={id} rows={3} maxLength={300} value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field>
        <FormError>{err}</FormError>
      </Modal>
      {event.status === 'published' && (
        <p className={a.small}>
          <Link href={`/admin/events/${event.id}/registrations`}>ثبت‌نام‌ها</Link> · <Link href={`/admin/events/${event.id}/attendance`}>حضور و غیاب</Link>
        </p>
      )}
    </>
  );
}
