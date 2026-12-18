'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { Education } from '@/lib/types';
import { EducationFields, eduDto, eduFrom, validateEdu, type EduErrors } from '../account/ProfileFields';
import { Button } from '../ui/Button';
import { FormError } from '../ui/Form';
import { Modal } from '../ui/Modal';

/**
 * An admin corrects a member's education. After the membership is approved the member can't change university,
 * faculty, major, student id or entry year themselves (elections decide who votes by them); this is the way to fix
 * a mistake. The change is logged and counts as reviewed.
 */
export function EducationFix({
  userId,
  name,
  education,
  onClose,
  onDone,
}: {
  userId: string;
  name: string;
  education: Education | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const toast = useToast();
  const [edu, setEdu] = useState(() => eduFrom(education));
  const [errors, setErrors] = useState<EduErrors>({});
  const [specsExist, setSpecsExist] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e = validateEdu(edu, specsExist);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/users/${userId}/education`, { method: 'PUT', json: eduDto(edu) });
      toast.ok(`اطلاعات تحصیلی ${name} اصلاح شد`);
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      wide
      busy={busy}
      onClose={onClose}
      title={`اصلاح اطلاعات تحصیلی ${name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            برگشت
          </Button>
          <Button onClick={save} loading={busy}>
            ذخیرهٔ اصلاح
          </Button>
        </>
      }
    >
      <EducationFields
        value={edu}
        onChange={(e) => {
          setEdu(e);
          setErrors({});
        }}
        errors={errors}
        onSpecsKnown={setSpecsExist}
        entryYear
      />
      <FormError>{err}</FormError>
    </Modal>
  );
}
