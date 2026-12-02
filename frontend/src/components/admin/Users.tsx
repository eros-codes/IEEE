'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { fullName, useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { MEMBERSHIP_SHORT, MEMBERSHIP_TONE, has, isSuper } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, formatJalali, jalaliToIso, jalaliYearNow, timeAgo, type JDate } from '@/lib/fa';
import { STUDENT_STATUS_LABEL, type MembershipStatus, type Profile } from '@/lib/types';
import { Avatar } from '../layout/Avatar';
import { Pagination } from '../site/Pagination';
import { Button } from '../ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, JalaliDateSelect, Select } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead } from './AdminShell';
import { Failed } from './Failed';
import a from './admin.module.css';

export interface RoleRow {
  id: string;
  roleKey: string;
  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}
interface UserRow {
  id: string;
  phone: string;
  email: string | null;
  firstNameFa: string;
  lastNameFa: string;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  membership: { status: MembershipStatus } | null;
  userRoles: { expiresAt: string | null; role: { roleKey: string; nameFa: string } }[];
  userEducation: { studentStatus: string; studentId: string | null; major: { nameFa: string } | null } | null;
}
interface Page {
  items: UserRow[];
  total: number;
  page: number;
  pages: number;
}
type Detail = Profile & {
  roles: { expiresAt: string | null; grantedAt: string; role: { roleKey: string; nameFa: string } }[];
  membership: { id: string; status: MembershipStatus } | null;
};

const live = (r: { expiresAt: string | null }) => !r.expiresAt || new Date(r.expiresAt).getTime() > Date.now();

/** Tabs shared by the three pages of «کاربران و نقش‌ها». */
export function UsersTabs() {
  const { user } = useAuth();
  const path = usePathname();
  if (!has(user, 'users.manage_roles')) return null;
  const tabs = [
    ['/admin/users', 'کاربران'],
    ['/admin/users/roles', 'نقش‌ها و دسترسی‌ها'],
    ['/admin/users/invites', 'دعوت‌نامه‌ها'],
  ] as const;
  return (
    <nav className={a.tabs} aria-label="بخش‌های کاربران">
      {tabs.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Everyone with an account: search, filter by membership / role, open one to manage roles and access. */
export function Users() {
  const { user: me } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const membership = params.get('membership') ?? '';
  const role = params.get('role') ?? '';
  const staff = params.get('staff') === '1';
  const selected = params.get('id');
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page | null>(null);
  const [roles, setRoles] = useState<RoleRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const manage = has(me, 'users.manage_roles');

  const setQuery = useCallback(
    (next: Record<string, string | null>, push = false) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      const url = s.size ? `${path}?${s}` : path;
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [params, path, router],
  );
  const load = useCallback(async () => {
    const s = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (q) s.set('q', q);
    if (membership) s.set('membership', membership);
    if (role) s.set('role', role);
    if (staff) s.set('staff', 'true');
    try {
      setFailed(null);
      setData(await api<Page>(`/admin/users?${s}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [page, q, membership, role, staff]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (manage) api<RoleRow[]>('/admin/roles').then(setRoles, () => {});
  }, [manage]);
  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => setQuery({ q: text.trim() || null, page: null }), 400);
    return () => clearTimeout(t);
  }, [text, q, setQuery]);

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('id');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `${path}?${s}`;
  };

  return (
    <>
      <AdminHead title="کاربران و نقش‌ها" crumbs={[{ label: 'دسترسی‌ها' }]} />
      <div className={a.page}>
        <UsersTabs />
        <div className={a.toolbar}>
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجو" placeholder="نام، موبایل، ایمیل، کد ملی یا کد دانشجویی" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          </div>
          <div style={{ width: 180 }}>
            <Select aria-label="عضویت" value={membership} onChange={(e) => setQuery({ membership: e.target.value || null, page: null })}>
              <option value="">همهٔ کاربرها</option>
              <option value="approved">عضو تأییدشده</option>
              <option value="pending">درخواست در انتظار</option>
              <option value="rejected">درخواست ردشده</option>
              <option value="none">بدون درخواست عضویت</option>
            </Select>
          </div>
          {roles && (
            <div style={{ width: 180 }}>
              <Select aria-label="نقش" value={role} onChange={(e) => setQuery({ role: e.target.value || null, page: null })}>
                <option value="">همهٔ نقش‌ها</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.roleKey}>
                    {r.nameFa}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <Checkbox checked={staff} onChange={(v) => setQuery({ staff: v ? '1' : null, page: null })}>
            فقط تیم شاخه (دارای نقش)
          </Checkbox>
        </div>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="users" size={28} />
            <p>کاربری با این فیلترها پیدا نشد.</p>
          </div>
        ) : (
          <div className={a.split}>
            <div>
              <div className={a.tableWrap}>
                <table className={a.table}>
                  <caption className="sr-only">کاربران</caption>
                  <thead>
                    <tr>
                      <th scope="col">نام</th>
                      <th scope="col">موبایل</th>
                      <th scope="col">عضویت</th>
                      <th scope="col">نقش‌ها</th>
                      <th scope="col">آخرین ورود</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((u) => {
                      const rs = u.userRoles.filter(live);
                      return (
                        <tr key={u.id} className={a.pick} aria-selected={selected === u.id} onClick={() => setQuery({ id: u.id })}>
                          <td>
                            <button type="button" className={a.rowBtn} onClick={(e) => (e.stopPropagation(), setQuery({ id: u.id }))} aria-label={`نمایش ${u.firstNameFa} ${u.lastNameFa}`}>
                              <span className={a.person}>
                                <Avatar user={u} size={32} />
                                <span>
                                  <strong>
                                    {u.firstNameFa} {u.lastNameFa}
                                    {!u.isActive && <span className={a.small}> (غیرفعال)</span>}
                                  </strong>
                                  {u.email && <small className="ltr">{u.email}</small>}
                                </span>
                              </span>
                            </button>
                          </td>
                          <td className="ltr mono" style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
                            {u.phone}
                          </td>
                          <td>{u.membership ? <Pill tone={MEMBERSHIP_TONE[u.membership.status]}>{MEMBERSHIP_SHORT[u.membership.status]}</Pill> : <span className={a.small}>—</span>}</td>
                          <td>
                            {rs.length ? (
                              <span className={a.chips}>
                                {rs.map((r) => (
                                  <span key={r.role.roleKey}>{r.role.nameFa}</span>
                                ))}
                              </span>
                            ) : (
                              <span className={a.small}>—</span>
                            )}
                          </td>
                          <td className={a.num}>{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'هرگز'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className={a.foot} style={{ paddingTop: 12 }}>
                <span>{faDigits(data.total)} کاربر</span>
                <Pagination page={data.page} pages={data.pages} href={href} />
              </div>
            </div>
            {selected ? (
              <UserDetail key={selected} id={selected} roles={roles} onChange={load} onClose={() => setQuery({ id: null })} />
            ) : (
              <aside className={`${a.box} ${a.detail}`}>
                <p className={a.small}>یه کاربر رو از جدول انتخاب کن تا جزئیات، نقش‌ها و دسترسی‌هاش رو ببینی.</p>
              </aside>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function UserDetail({ id, roles, onChange, onClose }: { id: string; roles: RoleRow[] | null; onChange: () => Promise<void>; onClose: () => void }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [grant, setGrant] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: 'revoke'; roleKey: string; label: string } | { kind: 'active'; on: boolean }>(null);
  const [busy, setBusy] = useState(false);
  const manage = has(me, 'users.manage_roles');

  const load = useCallback(async () => {
    try {
      setFailed(null);
      setD(await api<Detail>(`/admin/users/${id}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  const act = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'revoke') {
        await api(`/admin/users/${id}/roles/${confirm.roleKey}`, { method: 'DELETE' });
        toast.ok(`نقش «${confirm.label}» گرفته شد`);
      } else {
        await api(`/admin/users/${id}/active`, { method: 'PATCH', json: { isActive: confirm.on } });
        toast.ok(confirm.on ? 'حساب فعال شد' : 'حساب غیرفعال شد و از همهٔ دستگاه‌ها خارج شد');
      }
      setConfirm(null);
      await Promise.all([load(), onChange()]);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (failed)
    return (
      <aside className={`${a.box} ${a.detail}`}>
        <Failed text={failed} retry={load} />
      </aside>
    );
  if (!d)
    return (
      <aside className={`${a.box} ${a.detail}`}>
        <Loading />
      </aside>
    );
  const u = d.user;
  const e = d.education;
  const self = u.id === me?.id;
  const current = d.roles.filter(live);
  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={`${u.firstNameFa} ${u.lastNameFa}`}>
      <div className={a.boxHead}>
        <div className={a.person}>
          <Avatar user={u} size={48} />
          <span>
            <strong style={{ fontSize: 16 }}>{fullName(u)}</strong>
            <small>{u.isActive ? `عضو سایت از ${formatJalali(u.createdAt)}` : 'حساب غیرفعاله'}</small>
          </span>
        </div>
        <button type="button" className={a.iconBtn} aria-label="بستن" onClick={onClose}>
          <Icon name="x" size={16} />
        </button>
      </div>
      <dl className={a.dl}>
        <div>
          <dt>موبایل</dt>
          <dd className="ltr">{u.phone}</dd>
        </div>
        <div>
          <dt>ایمیل</dt>
          <dd className="ltr">{u.email ?? '—'}</dd>
        </div>
        <div>
          <dt>وضعیت تحصیل</dt>
          <dd>{e ? [STUDENT_STATUS_LABEL[e.studentStatus], e.major?.nameFa].filter(Boolean).join(' · ') : 'پروفایل تکمیل نشده'}</dd>
        </div>
        <div>
          <dt>عضویت</dt>
          <dd>
            {d.membership ? (
              <Link href={`/admin/members?status=${d.membership.status === 'pending' ? '' : d.membership.status}&id=${d.membership.id}`} style={{ color: 'var(--brand)' }}>
                {MEMBERSHIP_SHORT[d.membership.status]}
              </Link>
            ) : (
              'درخواست نداده'
            )}
          </dd>
        </div>
      </dl>
      <div className={a.boxHead}>
        <h2>نقش‌ها</h2>
        {manage && roles && (
          <Button variant="secondary" size="sm" onClick={() => setGrant(true)}>
            <Icon name="plus" size={14} />
            دادن نقش
          </Button>
        )}
      </div>
      {current.length === 0 ? (
        <p className={a.small}>نقشی نداره؛ یه کاربر عادیه.</p>
      ) : (
        <ul className={a.dl} style={{ listStyle: 'none', padding: 0 }}>
          {current.map((r) => (
            <li key={r.role.roleKey} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <span>
                <strong style={{ fontWeight: 600 }}>{r.role.nameFa}</strong>
                <span className={a.small}>
                  {' — '}
                  {r.expiresAt ? `تا ${formatJalali(r.expiresAt)}` : 'بدون تاریخ پایان'}
                </span>
              </span>
              {manage && (r.role.roleKey !== 'super_admin' || isSuper(me)) && (
                <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`گرفتن نقش ${r.role.nameFa}`} title="گرفتن نقش" onClick={() => setConfirm({ kind: 'revoke', roleKey: r.role.roleKey, label: r.role.nameFa })}>
                  <Icon name="x" size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {manage && !self && (
        <Button variant={u.isActive ? 'ghost' : 'secondary'} size="sm" onClick={() => setConfirm({ kind: 'active', on: !u.isActive })}>
          <Icon name={u.isActive ? 'lock' : 'check'} size={14} />
          {u.isActive ? 'غیرفعال کردن حساب' : 'فعال کردن حساب'}
        </Button>
      )}
      {grant && roles && <GrantModal userId={id} roles={roles.filter((r) => (r.roleKey !== 'super_admin' || isSuper(me)) && !current.some((c) => c.role.roleKey === r.roleKey))} onClose={() => setGrant(false)} onDone={async () => {
            setGrant(false);
            await Promise.all([load(), onChange()]);
          }} />}
      {confirm && (
        <Modal
          open
          busy={busy}
          onClose={() => setConfirm(null)}
          title={confirm.kind === 'revoke' ? `نقش «${confirm.label}» گرفته بشه؟` : confirm.on ? 'حساب فعال بشه؟' : 'حساب غیرفعال بشه؟'}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>
                برگشت
              </Button>
              <Button variant={confirm.kind === 'active' && confirm.on ? 'primary' : 'danger'} onClick={act} loading={busy}>
                {confirm.kind === 'revoke' ? 'گرفتن نقش' : confirm.on ? 'فعال کن' : 'غیرفعال کن'}
              </Button>
            </>
          }
        >
          <p>
            {confirm.kind === 'revoke'
              ? `${fullName(u)} دیگه به بخش‌هایی که این نقش باز می‌کرد دسترسی نداره.`
              : confirm.on
                ? `${fullName(u)} دوباره می‌تونه وارد سایت بشه.`
                : `${fullName(u)} از همهٔ دستگاه‌ها خارج می‌شه و تا وقتی دوباره فعال نشه نمی‌تونه وارد بشه.`}
          </p>
        </Modal>
      )}
    </aside>
  );
}

function GrantModal({ userId, roles, onClose, onDone }: { userId: string; roles: RoleRow[]; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [roleKey, setRoleKey] = useState(roles[0]?.roleKey ?? '');
  const [until, setUntil] = useState(false);
  const [date, setDate] = useState<Partial<JDate>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = jalaliYearNow();
  const save = async () => {
    let expiresAt: string | undefined;
    if (until) {
      const iso = date.y && date.m && date.d ? jalaliToIso(date as JDate) : null;
      if (!iso) return setErr('تاریخ پایان رو کامل انتخاب کن.');
      // the role ends at the end of that day, Tehran time
      expiresAt = new Date(`${iso}T23:59:59+03:30`).toISOString();
      if (new Date(expiresAt).getTime() <= Date.now()) return setErr('تاریخ پایان باید بعد از امروز باشه.');
    }
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/users/${userId}/roles`, { json: { roleKey, ...(expiresAt ? { expiresAt } : {}) } });
      toast.ok('نقش داده شد');
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const picked = roles.find((r) => r.roleKey === roleKey);
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title="دادن نقش"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button onClick={save} loading={busy} disabled={!roleKey}>
            دادن نقش
          </Button>
        </>
      }
    >
      {roles.length === 0 ? (
        <p>همهٔ نقش‌ها رو داره.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="نقش" hint={picked?.descriptionFa ?? undefined}>
            {({ id, describedBy }) => (
              <Select id={id} aria-describedby={describedBy} value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.roleKey}>
                    {r.nameFa}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Checkbox checked={until} onChange={setUntil}>
            تاریخ پایان داره (مثلاً پایان دورهٔ شورا)
          </Checkbox>
          {until && (
            <FieldSet label="تا تاریخ">
              <JalaliDateSelect value={date} onChange={setDate} fromYear={year} toYear={year + 3} idPrefix="role-until" />
            </FieldSet>
          )}
          <FormError>{err}</FormError>
        </div>
      )}
    </Modal>
  );
}

