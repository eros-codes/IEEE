'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, formatJalali, maskMobile, normalizeMobile, timeAgo } from '@/lib/fa';
import type { AdminCourse } from '@/lib/teaching';
import { Button } from '../ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, Select, Textarea } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead } from './AdminShell';
import { Failed } from './Failed';
import { UsersTabs, type RoleRow } from './Users';
import a from './admin.module.css';
import { useAll, useApi } from '@/lib/query';

interface Invite {
  id: string;
  phone: string;
  fullNameFa: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  role: { roleKey: string; nameFa: string };
  speaker: { id: string; fullNameFa: string } | null;
  invitedBy2: { firstNameFa: string; lastNameFa: string } | null;
  acceptedUser: { firstNameFa: string; lastNameFa: string } | null;
}
export interface Page {
  items: Invite[];
  total: number;
  page: number;
  pages: number;
}

const state = (i: Invite): ['accepted' | 'pending' | 'expired', string, 'ok' | 'copper' | 'muted'] =>
  i.acceptedAt ? ['accepted', 'پذیرفته شد', 'ok'] : new Date(i.expiresAt).getTime() > Date.now() ? ['pending', 'در انتظار ورود', 'copper'] : ['expired', 'منقضی شده', 'muted'];

/**
 * «دعوت‌نامه‌ها»: invite an instructor or a team member by phone. They get a link by SMS (valid for 7 days),
 * sign in with that number and get the role; for an instructor, their speaker profile and courses come with it.
 */
export function Invites() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [cancel, setCancel] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);

  const invitesQ = useApi<Page>(`/admin/invites?page=${page}&pageSize=20`, { keep: true });
  const rolesQ = useApi<RoleRow[]>('/admin/roles');
  const { failed, reload: load } = useAll(invitesQ, rolesQ);
  const data = invitesQ.data;
  const roles = rolesQ.data;

  const doCancel = async () => {
    if (!cancel) return;
    setBusy(true);
    try {
      await api(`/admin/invites/${cancel.id}`, { method: 'DELETE' });
      toast.ok('دعوت‌نامه لغو شد');
      setCancel(null);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminHead title="کاربران و نقش‌ها" crumbs={[{ href: '/admin/users', label: 'دسترسی‌ها' }, { label: 'دعوت‌نامه‌ها' }]}>
        <Button size="sm" onClick={() => setCreating(true)} disabled={!roles}>
          <Icon name="plus" size={15} />
          دعوت مدرس / عضو تیم
        </Button>
      </AdminHead>
      <div className={a.page}>
        <UsersTabs />
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="send" size={28} />
            <p>هنوز دعوت‌نامه‌ای نفرستادی. با «دعوت مدرس / عضو تیم» شروع کن.</p>
          </div>
        ) : (
          <>
            <div className={a.tableWrap}>
              <table className={a.table}>
                <caption className="sr-only">دعوت‌نامه‌ها</caption>
                <thead>
                  <tr>
                    <th scope="col">نام</th>
                    <th scope="col">موبایل</th>
                    <th scope="col">نقش</th>
                    <th scope="col">فرستاده‌شده</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">
                      <span className="sr-only">کارها</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((i) => {
                    const [k, label, tone] = state(i);
                    return (
                      <tr key={i.id}>
                        <td>
                          <strong style={{ fontWeight: 600 }}>{i.fullNameFa}</strong>
                          {i.speaker && <div className={a.small}>پروفایل مدرس: {i.speaker.fullNameFa}</div>}
                        </td>
                        <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                          {maskMobile(i.phone)}
                        </td>
                        <td>
                          <Pill tone="brand" dot={false}>
                            {i.role.nameFa}
                          </Pill>
                        </td>
                        <td className={a.num} title={formatDateTime(i.createdAt)}>
                          {timeAgo(i.createdAt)}
                          {i.invitedBy2 && (
                            <div className={a.small}>
                              توسط {i.invitedBy2.firstNameFa} {i.invitedBy2.lastNameFa}
                            </div>
                          )}
                        </td>
                        <td>
                          <Pill tone={tone}>{label}</Pill>
                          {k === 'pending' && <div className={a.small}>اعتبار تا {formatJalali(i.expiresAt)}</div>}
                        </td>
                        <td>
                          {k === 'pending' && (
                            <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`لغو دعوت ${i.fullNameFa}`} title="لغو دعوت" onClick={() => setCancel(i)}>
                              <Icon name="x" size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={a.foot}>
              <span>{faDigits(data.total)} دعوت‌نامه</span>
              {data.pages > 1 && (
                <span className={a.actions}>
                  <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    قبلی
                  </Button>
                  <Button variant="ghost" size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                    بعدی
                  </Button>
                </span>
              )}
            </div>
          </>
        )}
      </div>
      {creating && roles && <InviteModal roles={roles.filter((r) => r.roleKey !== 'super_admin')} onClose={() => setCreating(false)} onSent={load} />}
      {cancel && (
        <Modal
          open
          busy={busy}
          onClose={() => setCancel(null)}
          title={`دعوت ${cancel.fullNameFa} لغو بشه؟`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCancel(null)} disabled={busy}>
                برگشت
              </Button>
              <Button variant="danger" onClick={doCancel} loading={busy}>
                لغو دعوت
              </Button>
            </>
          }
        >
          <p>لینکی که براش فرستاده شده دیگه کار نمی‌کنه.</p>
        </Modal>
      )}
    </>
  );
}

function InviteModal({ roles, onClose, onSent }: { roles: RoleRow[]; onClose: () => void; onSent: () => Promise<void> }) {
  const { user } = useAuth();
  const toast = useToast();
  const [roleKey, setRoleKey] = useState(roles.find((r) => r.roleKey === 'instructor')?.roleKey ?? roles[0]?.roleKey ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bad, setBad] = useState<{ name?: string; phone?: string; headline?: string }>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const instructor = roleKey === 'instructor';
  const canSpeaker = has(user, 'events.manage', 'courses.manage', 'content.manage');
  const canCourses = has(user, 'courses.manage');

  // the courses an invited instructor can be put on (only for someone who manages courses); none if it fails
  const coursesQ = useApi<{ items: { id: string; titleFa: string }[] }>(instructor && canCourses ? '/admin/courses?pageSize=100' : null);
  const courses = coursesQ.failed ? [] : (coursesQ.data?.items ?? null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const mobile = normalizeMobile(phone);
    const b: typeof bad = {};
    if (name.trim().length < 3) b.name = 'نام و نام خانوادگی رو کامل بنویس';
    if (!mobile) b.phone = 'شمارهٔ موبایل معتبر نیست';
    if (instructor && canSpeaker && headline.trim().length > 200) b.headline = 'حداکثر ۲۰۰ حرف';
    setBad(b);
    if (Object.keys(b).length) return;
    setBusy(true);
    setErr(null);
    try {
      // an instructor gets a speaker profile now, so it shows on course pages as soon as they accept
      let speakerId: string | undefined;
      if (instructor && canSpeaker) {
        const sp = await api<{ id: string }>('/admin/speakers', { json: { fullNameFa: name.trim(), headlineFa: headline.trim() || null, bioFa: bio.trim() || null } });
        speakerId = sp.id;
        for (const id of picked) {
          const c = await api<AdminCourse>(`/admin/courses/${id}`);
          const items = c.courseInstructors.map((x) => ({ speakerId: x.speaker.id, canEdit: x.canEdit, revenueSharePercent: x.revenueSharePercent }));
          await api(`/admin/courses/${id}/instructors`, { method: 'PUT', json: { items: [...items, { speakerId, canEdit: true, revenueSharePercent: null }] } });
        }
      }
      const r = await api<{ link: string }>('/admin/invites', { json: { phone: mobile, fullNameFa: name.trim(), roleKey, ...(speakerId ? { speakerId } : {}) } });
      setLink(r.link);
      toast.ok('دعوت‌نامه با پیامک فرستاده شد');
      await onSent();
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  if (link)
    return (
      <Modal open onClose={onClose} title="دعوت‌نامه فرستاده شد" footer={<Button onClick={onClose}>باشه</Button>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p>لینک با پیامک به {name} رسید. اگه پیامک نرسید، همین لینک رو خودت براش بفرست؛ فقط همین یک بار نشون داده می‌شه و ۷ روز اعتبار داره.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input ltr readOnly value={link} aria-label="لینک دعوت" onFocus={(e) => e.target.select()} />
            <Button
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(link).then(
                  () => toast.ok('لینک کپی شد'),
                  () => {},
                );
              }}
            >
              <Icon name="copy" size={15} />
              کپی
            </Button>
          </div>
        </div>
      </Modal>
    );

  return (
    <Modal
      open
      wide
      busy={busy}
      onClose={onClose}
      title="دعوت مدرس / عضو تیم"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button type="submit" form="invite-form" loading={busy}>
            <Icon name="send" size={15} />
            ارسال دعوت
          </Button>
        </>
      }
    >
      <form id="invite-form" onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <Field label="نام و نام خانوادگی" required error={bad.name}>
            {({ id, invalid }) => <Input id={id} invalid={invalid} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="شمارهٔ موبایل" required error={bad.phone} hint="لینک دعوت با پیامک ارسال می‌شه">
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                ltr
                inputMode="tel"
                placeholder="0912 000 0000"
                aria-describedby={describedBy}
                invalid={invalid}
                value={phone}
                maxLength={14}
                onChange={(e) => setPhone(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="نقش" required>
          {({ id }) => (
            <Select id={id} value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.roleKey}>
                  {r.nameFa}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {instructor && canSpeaker && (
          <>
            <Field label="عنوان نمایشی" hint="زیر اسم مدرس توی صفحهٔ دوره؛ مثلاً «عضو هیئت علمی دانشکدهٔ برق»" error={bad.headline}>
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} value={headline} maxLength={200} onChange={(e) => setHeadline(e.target.value)} />}
            </Field>
            <Field label="بیوگرافی کوتاه">{({ id }) => <Textarea id={id} rows={3} maxLength={5000} value={bio} onChange={(e) => setBio(e.target.value)} />}</Field>
            {canCourses && (
              <FieldSet label="دوره‌هایی که می‌تونه ویرایش کنه" hint="بعداً از صفحهٔ هر دوره هم قابل تغییره">
                {!courses ? (
                  <Loading />
                ) : courses.length === 0 ? (
                  <p className={a.small}>هنوز دوره‌ای نیست؛ مدرس می‌تونه خودش از پنل مدرس دوره بسازه.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                    {courses.map((c) => (
                      <Checkbox
                        key={c.id}
                        checked={picked.has(c.id)}
                        onChange={(v) =>
                          setPicked((s) => {
                            const n = new Set(s);
                            if (v) n.add(c.id);
                            else n.delete(c.id);
                            return n;
                          })
                        }
                      >
                        {c.titleFa}
                      </Checkbox>
                    ))}
                  </div>
                )}
              </FieldSet>
            )}
            <p className={a.note}>
              <Icon name="shield" size={18} />
              <span>مدرس با همین شماره و کد پیامکی وارد می‌شه و فقط «پنل مدرس» رو می‌بینه. لینک دعوت ۷ روز اعتبار داره.</span>
            </p>
          </>
        )}
        <FormError>{err}</FormError>
      </form>
    </Modal>
  );
}
