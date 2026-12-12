'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { Button } from '../../ui/Button';
import { Field, FormError, Textarea } from '../../ui/Form';
import { Modal } from '../../ui/Modal';
import { useBadges } from '../AdminShell';
import a from '../admin.module.css';

/** The two review decisions, as buttons with their dialogs: publish (optional note) and send back for changes (a note is required, the instructor reads it). */
export function ReviewButtons({
  course,
  onDone,
  size = 'md',
  publishLabel = 'تأیید و انتشار',
}: {
  course: { id: string; titleFa: string; status: string };
  onDone: () => Promise<void> | void;
  size?: 'sm' | 'md';
  publishLabel?: string;
}) {
  const toast = useToast();
  const { refresh } = useBadges();
  const [open, setOpen] = useState<'approve' | 'request_changes' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    if (open === 'request_changes' && note.trim().length < 3) return setErr('بنویس چه چیزی باید اصلاح بشه؛ مدرس همین رو می‌بینه.');
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/courses/${course.id}/review`, { method: 'POST', json: { decision: open, note: note.trim() || null } });
      toast.ok(open === 'approve' ? `«${course.titleFa}» منتشر شد` : `درخواست اصلاح برای «${course.titleFa}» فرستاده شد`);
      setOpen(null);
      refresh();
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button size={size} onClick={() => (setNote(''), setErr(null), setOpen('approve'))}>
        {publishLabel}
      </Button>
      {course.status === 'in_review' && (
        <Button size={size} variant="danger" onClick={() => (setNote(''), setErr(null), setOpen('request_changes'))}>
          درخواست اصلاح
        </Button>
      )}
      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        busy={busy}
        title={open === 'approve' ? `انتشار «${course.titleFa}»` : `درخواست اصلاح «${course.titleFa}»`}
        footer={
          <>
            <Button variant={open === 'approve' ? 'primary' : 'danger'} onClick={() => void run()} loading={busy}>
              {open === 'approve' ? 'منتشر شود' : 'ارسال برای مدرس'}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(null)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p className={a.small}>
          {open === 'approve'
            ? 'دوره با قیمت فعلی روی سایت می‌آد و قابل خرید می‌شه. قبلش قیمت و سهم مدرس رو چک کن.'
            : 'دوره به مدرس برمی‌گرده تا اصلاحش کنه و دوباره بفرسته. تا اون موقع روی سایت نمی‌آد.'}
        </p>
        <Field label={open === 'approve' ? 'یادداشت (اختیاری)' : 'چه چیزی باید اصلاح بشه'} required={open === 'request_changes'}>
          {({ id }) => <Textarea id={id} rows={4} maxLength={5000} value={note} onChange={(e) => (setNote(e.target.value), setErr(null))} />}
        </Field>
        <FormError>{err}</FormError>
      </Modal>
    </>
  );
}
