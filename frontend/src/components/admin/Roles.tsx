'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { Button } from '../ui/Button';
import { Field, FormError, Input, Textarea } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { Loading } from '../ui/Spinner';
import { AdminHead } from './AdminShell';
import { Failed } from './Failed';
import { UsersTabs, type RoleRow } from './Users';
import a from './admin.module.css';
import styles from './Roles.module.css';

interface Perm {
  id: string;
  permKey: string;
  groupKey: string;
  nameFa: string;
}
const GROUPS: Record<string, string> = {
  members: 'اعضا',
  users: 'کاربران و نقش‌ها',
  events: 'رویدادها',
  courses: 'دوره‌ها',
  content: 'محتوا',
  elections: 'انتخابات',
  certificates: 'گواهی‌ها',
  finance: 'پول',
  settings: 'تنظیمات و پیام‌ها',
  security: 'امنیت',
};
const ORDER = Object.keys(GROUPS);

/**
 * «نقش‌ها و دسترسی‌ها»: which role opens which part of the site, as a grid that can be edited in place.
 * The super admin always has everything; system roles can be edited but not deleted.
 */
export function Roles() {
  const toast = useToast();
  const [roles, setRoles] = useState<RoleRow[] | null>(null);
  const [perms, setPerms] = useState<Perm[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<RoleRow | 'new' | null>(null);
  const [remove, setRemove] = useState<RoleRow | null>(null);

  const load = useCallback(async () => {
    try {
      setFailed(null);
      const [r, p] = await Promise.all([api<RoleRow[]>('/admin/roles'), api<Perm[]>('/admin/permissions')]);
      setRoles(r);
      setPerms(p);
      setDraft(Object.fromEntries(r.map((x) => [x.id, new Set(x.permissions)])));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const dirty = useMemo(() => (roles ?? []).filter((r) => {
    const d = draft[r.id];
    return d && (d.size !== r.permissions.length || r.permissions.some((p) => !d.has(p)));
  }), [roles, draft]);

  useEffect(() => {
    if (!dirty.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty.length]);

  const toggle = (roleId: string, perm: string) =>
    setDraft((d) => {
      const next = new Set(d[roleId]);
      if (next.has(perm)) next.delete(perm);
      else next.add(perm);
      return { ...d, [roleId]: next };
    });

  const save = async () => {
    setSaving(true);
    try {
      for (const r of dirty) await api(`/admin/roles/${r.id}/permissions`, { method: 'PUT', json: { permissions: [...draft[r.id]].sort() } });
      toast.ok(dirty.length === 1 ? `دسترسی‌های «${dirty[0].nameFa}» ذخیره شد` : `دسترسی‌های ${faDigits(dirty.length)} نقش ذخیره شد`);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const groups = useMemo(() => {
    const by = new Map<string, Perm[]>();
    for (const p of perms ?? []) by.set(p.groupKey, [...(by.get(p.groupKey) ?? []), p]);
    return [...by.entries()].sort((x, y) => (ORDER.indexOf(x[0]) + 99) % 99 - (ORDER.indexOf(y[0]) + 99) % 99);
  }, [perms]);

  return (
    <>
      <AdminHead title="کاربران و نقش‌ها" crumbs={[{ href: '/admin/users', label: 'دسترسی‌ها' }, { label: 'نقش‌ها' }]}>
        <Button size="sm" variant="secondary" onClick={() => setEdit('new')}>
          <Icon name="plus" size={15} />
          نقش جدید
        </Button>
      </AdminHead>
      <div className={a.page}>
        <UsersTabs />
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !roles || !perms ? (
          <Loading />
        ) : (
          <>
            <p className={a.note}>
              <Icon name="info" size={18} />
              <span>
                هر خانه یعنی آن نقش این کار رو می‌تونه انجام بده. مدیر ارشد همیشه همه‌چیز رو داره. تغییرها بعد از «ذخیره» برای همهٔ کسانی که اون نقش رو دارن، همون لحظه اعمال می‌شه.
              </span>
            </p>
            <div className={a.tableWrap}>
              <table className={`${a.table} ${styles.matrix}`}>
                <caption className="sr-only">دسترسی هر نقش</caption>
                <thead>
                  <tr>
                    <th scope="col">دسترسی</th>
                    {roles.map((r) => (
                      <th key={r.id} scope="col">
                        <span className={styles.roleHead}>
                          <button type="button" className={styles.roleName} onClick={() => setEdit(r)} title="ویرایش نام و توضیح">
                            {r.nameFa}
                          </button>
                          <small>{faDigits(r.userCount)} نفر</small>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([g, list]) => (
                    <GroupRows key={g} title={GROUPS[g] ?? g} list={list} roles={roles} draft={draft} toggle={toggle} />
                  ))}
                </tbody>
              </table>
            </div>
            {dirty.length > 0 && (
            <div className={styles.saveBar} data-show>
              <span>تغییر ذخیره‌نشده در: {dirty.map((r) => r.nameFa).join('، ')}</span>
              <span className={a.actions}>
                <Button variant="ghost" size="sm" disabled={!dirty.length || saving} onClick={() => setDraft(Object.fromEntries(roles.map((x) => [x.id, new Set(x.permissions)])))}>
                  برگردوندن
                </Button>
                <Button size="sm" onClick={save} loading={saving} disabled={!dirty.length}>
                  ذخیرهٔ دسترسی‌ها
                </Button>
              </span>
            </div>
            )}
          </>
        )}
      </div>
      {edit && (
        <RoleModal
          role={edit === 'new' ? null : edit}
          onClose={() => setEdit(null)}
          onDelete={edit !== 'new' && !edit.isSystem ? () => (setRemove(edit), setEdit(null)) : undefined}
          onSaved={async () => {
            setEdit(null);
            await load();
          }}
        />
      )}
      {remove && <DeleteRole role={remove} onClose={() => setRemove(null)} onDone={async () => (setRemove(null), await load())} />}
    </>
  );
}

function GroupRows({ title, list, roles, draft, toggle }: { title: string; list: Perm[]; roles: RoleRow[]; draft: Record<string, Set<string>>; toggle: (role: string, perm: string) => void }) {
  return (
    <>
      <tr className={styles.group}>
        <th scope="rowgroup" colSpan={roles.length + 1}>
          {title}
        </th>
      </tr>
      {list.map((p) => (
        <tr key={p.permKey}>
          <th scope="row" className={styles.perm}>
            {p.nameFa}
            <small className="ltr">{p.permKey}</small>
          </th>
          {roles.map((r) => {
            const sup = r.roleKey === 'super_admin';
            const on = sup || !!draft[r.id]?.has(p.permKey);
            const changed = !sup && on !== r.permissions.includes(p.permKey);
            return (
              <td key={r.id} className={`${styles.cell} ${changed ? styles.changed : ''}`}>
                <input type="checkbox" checked={on} disabled={sup} onChange={() => toggle(r.id, p.permKey)} aria-label={`${r.nameFa}: ${p.nameFa}`} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

function RoleModal({ role, onClose, onSaved, onDelete }: { role: RoleRow | null; onClose: () => void; onSaved: () => Promise<void>; onDelete?: () => void }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [fa, setFa] = useState(role?.nameFa ?? '');
  const [enName, setEnName] = useState(role?.nameEn ?? '');
  const [desc, setDesc] = useState(role?.descriptionFa ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role && !/^[a-z][a-z0-9_]{2,39}$/.test(key)) return setErr('شناسه: با حرف کوچک لاتین شروع بشه و فقط حروف کوچک، عدد و _ داشته باشه (۳ تا ۴۰ حرف).');
    if (fa.trim().length < 2) return setErr('نام فارسی نقش رو بنویس.');
    if (enName.trim() && enName.trim().length < 2) return setErr('نام انگلیسی حداقل ۲ حرف باشه یا خالی بمونه.');
    setBusy(true);
    setErr(null);
    try {
      const body = { nameFa: fa.trim(), ...(enName.trim() ? { nameEn: enName.trim() } : {}), descriptionFa: desc.trim() };
      if (role) await api(`/admin/roles/${role.id}`, { method: 'PATCH', json: body });
      else await api('/admin/roles', { json: { roleKey: key, ...body } });
      toast.ok(role ? 'نقش ویرایش شد' : 'نقش ساخته شد؛ حالا دسترسی‌هاش رو توی جدول تیک بزن');
      await onSaved();
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={role ? `ویرایش «${role.nameFa}»` : 'نقش جدید'}
      footer={
        <>
          {onDelete && (
            <Button variant="ghost" onClick={onDelete} disabled={busy}>
              <Icon name="trash" size={15} />
              حذف نقش
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button type="submit" form="role-form" loading={busy}>
            ذخیره
          </Button>
        </>
      }
    >
      <form id="role-form" onSubmit={save} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!role && (
          <Field label="شناسه" required hint="انگلیسی، برای استفاده در سیستم؛ مثلاً council_member. بعداً عوض نمی‌شه.">
            {({ id, describedBy }) => <Input id={id} ltr aria-describedby={describedBy} value={key} maxLength={40} onChange={(e) => setKey(e.target.value.toLowerCase())} />}
          </Field>
        )}
        <Field label="نام فارسی" required>
          {({ id }) => <Input id={id} value={fa} maxLength={100} onChange={(e) => setFa(e.target.value)} />}
        </Field>
        <Field label="نام انگلیسی">
          {({ id }) => <Input id={id} ltr value={enName} maxLength={100} onChange={(e) => setEnName(e.target.value)} />}
        </Field>
        <Field label="توضیح" hint="موقع دادن نقش به کسی نشون داده می‌شه">
          {({ id, describedBy }) => <Textarea id={id} rows={2} maxLength={300} aria-describedby={describedBy} value={desc} onChange={(e) => setDesc(e.target.value)} />}
        </Field>
        {role?.isSystem && <p className={a.small}>این نقش سیستمیه؛ نام و دسترسی‌هاش قابل تغییره ولی حذف نمی‌شه.</p>}
        <FormError>{err}</FormError>
      </form>
    </Modal>
  );
}

function DeleteRole({ role, onClose, onDone }: { role: RoleRow; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await api(`/admin/roles/${role.id}`, { method: 'DELETE' });
      toast.ok(`نقش «${role.nameFa}» حذف شد`);
      await onDone();
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={`نقش «${role.nameFa}» حذف بشه؟`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            برگشت
          </Button>
          <Button variant="danger" onClick={run} loading={busy} disabled={role.userCount > 0}>
            حذف
          </Button>
        </>
      }
    >
      <p>{role.userCount > 0 ? `${faDigits(role.userCount)} نفر این نقش رو دارن؛ اول نقش رو از اون‌ها بگیر.` : 'این کار برگشت نداره.'}</p>
    </Modal>
  );
}
