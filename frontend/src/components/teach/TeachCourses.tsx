'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorText } from '@/lib/api';
import { faDigits, timeAgo } from '@/lib/fa';
import { STATUS_LABEL, STATUS_TONE, can, type AdminCourse } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Button } from '@/components/ui/Button';
import { Choices, Field, FieldSet, Input } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { Failed, Progress, useTeaching } from './TeachDashboard';
import t from './teach.module.css';

const LEVELS = [
  { value: 'beginner', label: 'مقدماتی' },
  { value: 'intermediate', label: 'متوسط' },
  { value: 'advanced', label: 'پیشرفته' },
] as const;

/** «دوره‌های من»: every course I teach with its state, and the way to start a new one. */
export function TeachCourses() {
  const { user } = useAuth();
  const sp = useSearchParams();
  const { data, failed, load } = useTeaching();
  const [creating, setCreating] = useState(false);
  const mayCreate = can(user, 'courses.manage_own');
  // ?new=1 (from the dashboard's button) opens the new-course form
  const wantNew = !!sp.get('new') && mayCreate;
  const [sawNew, setSawNew] = useState(false);
  if (wantNew !== sawNew) {
    setSawNew(wantNew);
    if (wantNew) setCreating(true);
  }

  if (failed) return <Failed text={failed} retry={load} />;
  if (!data) return <Loading />;
  return (
    <>
      <PageHead title="دوره‌های من">
        {mayCreate && data.speaker && (
          <Button onClick={() => setCreating(true)}>
            <Icon name="layers" size={17} />
            دورهٔ جدید
          </Button>
        )}
      </PageHead>
      {data.courses.length === 0 ? (
        <div className={t.empty}>
          <Icon name="book" size={28} />
          <h2>هنوز دوره‌ای نداری</h2>
          {mayCreate && data.speaker ? (
            <p>با «دورهٔ جدید» شروع کن؛ اسم دوره رو بنویس و بعد سرفصل‌ها و ویدیوها رو اضافه کن.</p>
          ) : (
            <p>وقتی ادمین تو رو مدرس یه دوره کنه، این‌جا میاد.</p>
          )}
        </div>
      ) : (
        <div className={t.tableWrap}>
          <table className={t.table}>
            <thead>
              <tr>
                <th scope="col">دوره</th>
                <th scope="col">وضعیت</th>
                <th scope="col">درس‌ها</th>
                <th scope="col">دانشجو</th>
                <th scope="col">میانگین پیشرفت</th>
                <th scope="col">آخرین تغییر</th>
                <th scope="col">
                  <span className="sr-only">کارها</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.courses.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/teach/courses/${c.id}`} style={{ fontWeight: 600 }}>
                      {c.titleFa}
                    </Link>
                  </td>
                  <td>
                    <Pill tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Pill>
                  </td>
                  <td>
                    {faDigits(c.readyLessons)} از {faDigits(c.lessons)}
                  </td>
                  <td>{faDigits(c.students)}</td>
                  <td>
                    <Progress value={c.avgProgress} />
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{timeAgo(c.updatedAt)}</td>
                  <td>
                    <Link href={`/teach/courses/${c.id}`} className={t.rowLink}>
                      {c.canEdit ? 'ویرایش' : 'مشاهده'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewCourse onClose={() => setCreating(false)} />}
    </>
  );
}

function NewCourse({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [titleFa, setTitleFa] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [level, setLevel] = useState<(typeof LEVELS)[number]['value'] | null>('beginner');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (titleFa.trim().length < 3) return setErr('اسم دوره رو بنویس (حداقل ۳ حرف)');
    setBusy(true);
    setErr(null);
    try {
      const c = await api<AdminCourse>('/admin/courses', { json: { titleFa: titleFa.trim(), titleEn: titleEn.trim() || null, level } });
      router.push(`/teach/courses/${c.id}`);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="دورهٔ جدید"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button onClick={create} loading={busy}>
            ساخت دوره
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="اسم دوره" required error={err}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              value={titleFa}
              maxLength={300}
              placeholder="مثلاً طراحی مدار چاپی با KiCad"
              onChange={(e) => (setTitleFa(e.target.value), setErr(null))}
            />
          )}
        </Field>
        <Field label="اسم انگلیسی" hint="برای آدرس صفحهٔ دوره؛ اختیاری">
          {({ id, describedBy }) => (
            <Input id={id} ltr aria-describedby={describedBy} value={titleEn} maxLength={300} placeholder="PCB Design with KiCad" onChange={(e) => setTitleEn(e.target.value)} />
          )}
        </Field>
        <FieldSet label="سطح">
          <Choices name="سطح" value={level} onChange={setLevel} options={[...LEVELS]} />
        </FieldSet>
        <p style={{ fontSize: 13, color: 'var(--muted)' }}>دوره به‌صورت پیش‌نویس ساخته می‌شه و تا ادمین تأییدش نکنه روی سایت نمیاد. قیمت رو ادمین تعیین می‌کنه.</p>
      </div>
    </Modal>
  );
}
