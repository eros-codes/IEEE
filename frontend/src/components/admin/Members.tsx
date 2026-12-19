'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { MEMBERSHIP_SHORT, MEMBERSHIP_TONE, downloadCsv, has } from '@/lib/admin';
import { api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, formatJalali, timeAgo, toLatinDigits, toman } from '@/lib/fa';
import { EducationFix } from './EducationFix';
import { MembershipFees } from './MembershipFees';
import { MemberTier } from './MemberTier';
import { TierDiscounts } from './TierDiscounts';
import { TIERS, TIER_LABEL, type Tier } from '@/lib/tiers';
import { TierBadge } from '../ui/TierBadge';
import { DEGREE_LABEL, RESIDENCY_LABEL, STUDENT_STATUS_LABEL, type MembershipStatus, type Profile } from '@/lib/types';
import { Avatar } from '../layout/Avatar';
import { Pagination } from '../site/Pagination';
import { Button } from '../ui/Button';
import { Field, FormError, Input, Select, Textarea } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Pill } from '../ui/Pill';
import { Loading } from '../ui/Spinner';
import { AdminHead, useBadges } from './AdminShell';
import { Failed } from './Failed';
import a from './admin.module.css';
import { useSetQuery, useSearchBox } from '@/lib/hooks';
import { useApi } from '@/lib/query';

interface Applicant {
  id: string;
  firstNameFa: string;
  lastNameFa: string;
  phone: string;
  email: string | null;
  avatarUrl: string | null;
  userEducation: {
    studentStatus: string;
    studentId: string | null;
    degreeLevel: string | null;
    universityName: string | null;
    faculty: { nameFa: string } | null;
    major: { nameFa: string } | null;
  } | null;
}
interface Row {
  id: string;
  userId: string;
  status: MembershipStatus;
  applicantNote: string | null;
  interests: string | null;
  ieeeMemberNumber: string | null;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  fee: string | null;
  charityPercent: number | null;
  paidAt: string | null;
  cardUid: string | null;
  cardIssuedAt: string | null;
  tier: Tier;
  user: Applicant;
  reviewedBy2: { firstNameFa: string; lastNameFa: string } | null;
}
export interface Page {
  items: Row[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<MembershipStatus, number>>;
}
export type UserDetail = Profile & { membership: unknown };

const STATUSES: MembershipStatus[] = ['pending', 'awaiting_payment', 'approved', 'rejected', 'cancelled'];
const name = (u: { firstNameFa: string; lastNameFa: string }) => `${u.firstNameFa} ${u.lastNameFa}`;
const uni = (e: Applicant['userEducation']) =>
  !e ? '—' : e.studentStatus === 'tabriz' ? 'دانشگاه تبریز' : e.universityName || STUDENT_STATUS_LABEL[e.studentStatus as keyof typeof STUDENT_STATUS_LABEL] || '—';

/** «درخواست‌های عضویت»: the queue (oldest first), each applicant's full profile, approve or reject with a reason. */
export function Members() {
  const params = useSearchParams();
  const path = usePathname();
  const status = (STATUSES.includes(params.get('status') as MembershipStatus) ? params.get('status') : 'pending') as MembershipStatus;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const selected = params.get('id');
  // members only (approved): filter by tier
  const tier = status === 'approved' && TIERS.includes(params.get('tier') as Tier) ? (params.get('tier') as Tier) : null;

  const setQuery = useSetQuery();

  const {
    data,
    failed,
    reload: load,
  } = useApi<Page>(`/admin/memberships?status=${status}&page=${page}&pageSize=20${tier ? `&tier=${tier}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { keep: true });
  const commitSearch = useCallback((v: string) => setQuery({ q: v || null, page: null, id: null }), [setQuery]);
  const [text, setText] = useSearchBox(q, commitSearch);

  // a link from the dashboard points at one request: show it even when it isn't on this page of the list
  const offPage = !!selected && !!data && !data.items.some((r) => r.id === selected);
  const extra = useApi<Row>(offPage ? `/admin/memberships/${selected}` : null).data ?? null;
  const current = data?.items.find((r) => r.id === selected) ?? (extra?.id === selected ? extra : null) ?? (selected ? null : (data?.items[0] ?? null));

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('id');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `${path}?${s}`;
  };

  return (
    <>
      <AdminHead title="درخواست‌های عضویت" crumbs={[{ label: 'اعضا' }]}>
        <ExportButton status={status} tier={tier} q={q} disabled={!data?.total} />
      </AdminHead>
      <div className={a.page}>
        <MembershipFees />
        <TierDiscounts />
        <div className={a.toolbar}>
          <div className={a.tabs} role="tablist" aria-label="وضعیت درخواست">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={status === s}
                onClick={() => setQuery({ status: s === 'pending' ? null : s, page: null, id: null, tier: null }, true)}
              >
                {MEMBERSHIP_SHORT[s]}
                {data?.counts[s] ? <b>{faDigits(data.counts[s]!)}</b> : null}
              </button>
            ))}
          </div>
          <span className={a.grow} />
          {status === 'approved' && (
            <Select aria-label="سطح" value={tier ?? ''} onChange={(e) => setQuery({ tier: e.target.value || null, page: null, id: null })} style={{ width: 'auto' }}>
              <option value="">همهٔ سطح‌ها</option>
              {TIERS.map((t) => (
                <option key={t} value={t}>
                  {TIER_LABEL[t]}
                </option>
              ))}
            </Select>
          )}
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجوی نام یا موبایل" placeholder="جستجوی نام یا موبایل" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 && !current ? (
          <div className={a.empty}>
            <Icon name="users" size={28} />
            <p>{q ? `درخواستی با «${q}» پیدا نشد.` : status === 'pending' ? 'درخواستی در انتظار بررسی نیست.' : 'موردی نیست.'}</p>
          </div>
        ) : (
          <div className={a.split}>
            <div className={a.box} style={{ padding: 0, gap: 0, border: 0, background: 'none' }}>
              <div className={a.tableWrap}>
                <table className={a.table}>
                  <caption className="sr-only">درخواست‌های عضویت — {MEMBERSHIP_SHORT[status]}</caption>
                  <thead>
                    <tr>
                      <th scope="col">نام</th>
                      <th scope="col">دانشگاه</th>
                      <th scope="col">رشته</th>
                      <th scope="col">کد دانشجویی</th>
                      <th scope="col">تاریخ درخواست</th>
                      <th scope="col">وضعیت</th>
                      {status === 'approved' && <th scope="col">سطح</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <tr key={r.id} className={a.pick} aria-selected={current?.id === r.id} onClick={() => setQuery({ id: r.id, reject: null })}>
                        <td>
                          <button type="button" className={a.rowBtn} onClick={(e) => (e.stopPropagation(), setQuery({ id: r.id, reject: null }))}>
                            <span className={a.person}>
                              <Avatar user={r.user} size={32} />
                              <span>
                                {/* the name a screen reader hears is the visible one, with what the button does before it */}
                                <span className="sr-only">نمایش درخواست </span>
                                <strong>{name(r.user)}</strong>
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className={a.nowrap}>{uni(r.user.userEducation)}</td>
                        <td className={a.nowrap}>{r.user.userEducation?.major?.nameFa ?? '—'}</td>
                        <td className={`${a.num} mono`}>{r.user.userEducation?.studentId ? faDigits(r.user.userEducation.studentId) : '—'}</td>
                        <td className={a.num} title={formatDateTime(r.createdAt)}>
                          {timeAgo(r.createdAt)}
                        </td>
                        <td>
                          <Pill tone={MEMBERSHIP_TONE[r.status]}>{MEMBERSHIP_SHORT[r.status]}</Pill>
                        </td>
                        {status === 'approved' && (
                          <td>
                            <TierBadge tier={r.tier} prefix="" />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={a.foot} style={{ paddingTop: 12 }}>
                <span>{faDigits(data.total)} درخواست</span>
                <Pagination page={data.page} pages={data.pages} href={href} />
              </div>
            </div>
            {current && (
              <Detail
                key={current.id}
                row={current}
                rejecting={params.get('reject') === '1'}
                onRefresh={load}
                onDone={async () => {
                  setQuery({ id: null, reject: null });
                  await load();
                }}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** One applicant: everything they filled in, and the decision. */
function Detail({ row, rejecting, onDone, onRefresh }: { row: Row; rejecting: boolean; onDone: () => Promise<void>; onRefresh: () => Promise<unknown> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const { refresh } = useBadges();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [showId, setShowId] = useState(false);
  const [fixEdu, setFixEdu] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const canReview = has(me, 'members.review') && row.status === 'pending';

  const pQ = useApi<UserDetail>(`/admin/users/${row.userId}`);
  const p = pQ.data ?? null;
  const pFailed = !!pQ.failed;
  useEffect(() => {
    if (rejecting) noteRef.current?.focus();
  }, [rejecting]);

  const decide = async (what: 'approve' | 'reject') => {
    if (what === 'reject' && note.trim().length < 3) {
      setErr('برای رد، دلیل رو بنویس؛ به متقاضی نشون داده می‌شه.');
      return noteRef.current?.focus();
    }
    setBusy(what);
    setErr(null);
    try {
      await api(`/admin/memberships/${row.id}/${what}`, { method: 'POST', json: note.trim() ? { adminNote: note.trim() } : {} });
      toast.ok(what === 'approve' ? `عضویت ${name(row.user)} تأیید شد و پیامک فرستاده شد` : `درخواست ${name(row.user)} رد شد`);
      refresh();
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const e = p?.education;
  const r = p?.residence;
  const id = p?.user.nationalCode ?? p?.user.foreignId ?? null;
  const interests = row.interests ? row.interests.split(',').filter(Boolean) : [];
  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={`درخواست ${name(row.user)}`}>
      <div className={a.person}>
        <Avatar user={row.user} size={52} />
        <span>
          <strong style={{ fontSize: 17 }}>{name(row.user)}</strong>
          <small>{[e?.major?.nameFa, e?.specialization?.nameFa].filter(Boolean).join('، ') || '—'}</small>
        </span>
      </div>
      {!p && !pFailed ? (
        <Loading />
      ) : (
        <dl className={a.dl}>
          <div>
            <dt>موبایل</dt>
            <dd className="ltr">
              {row.user.phone}
              {p?.user.phoneVerifiedAt ? ' ✓' : ''}
            </dd>
          </div>
          {row.user.email && (
            <div>
              <dt>ایمیل</dt>
              <dd className="ltr">{row.user.email}</dd>
            </div>
          )}
          {p && (
            <div>
              <dt>{p.user.foreignId ? 'شمارهٔ اتباع' : 'کد ملی'}</dt>
              <dd className="mono">
                {id ? (showId ? faDigits(id) : `${faDigits(id.slice(0, 2))} ••••••••`) : '—'}
                {id && (
                  <button type="button" className={a.reveal} onClick={() => setShowId((v) => !v)}>
                    {showId ? 'پنهان' : 'نمایش'}
                  </button>
                )}
              </dd>
            </div>
          )}
          {p?.user.birthDate && (
            <div>
              <dt>تاریخ تولد</dt>
              <dd>{formatJalali(p.user.birthDate)}</dd>
            </div>
          )}
          <div>
            <dt>دانشگاه</dt>
            <dd>{uni(row.user.userEducation)}</dd>
          </div>
          {(e?.faculty || e?.facultyName) && (
            <div>
              <dt>دانشکده</dt>
              <dd>{e.faculty?.nameFa ?? e.facultyName}</dd>
            </div>
          )}
          <div>
            <dt>رشته و گرایش</dt>
            <dd>{[e?.major?.nameFa, e?.specialization?.nameFa].filter(Boolean).join('، ') || '—'}</dd>
          </div>
          {(e?.degreeLevel || e?.entryYear) && (
            <div>
              <dt>مقطع</dt>
              <dd>{[e.degreeLevel && DEGREE_LABEL[e.degreeLevel], e.entryYear && `ورودی ${faDigits(e.entryYear)}`].filter(Boolean).join('، ')}</dd>
            </div>
          )}
          {e?.studentId && (
            <div>
              <dt>کد دانشجویی</dt>
              <dd className="mono">{faDigits(e.studentId)}</dd>
            </div>
          )}
          {r && (
            <div>
              <dt>استان / شهر</dt>
              <dd>
                {r.province.nameFa} / {r.city.nameFa}
              </dd>
            </div>
          )}
          {r && (r.residency || r.dormitory || r.dormitoryOther) && (
            <div>
              <dt>سکونت</dt>
              <dd>{[r.residency && RESIDENCY_LABEL[r.residency], r.dormitory?.nameFa ?? r.dormitoryOther].filter(Boolean).join('، ')}</dd>
            </div>
          )}
          {r?.poBox && (
            <div>
              <dt>صندوق پستی</dt>
              <dd className="mono">{faDigits(r.poBox)}</dd>
            </div>
          )}
          {row.ieeeMemberNumber && (
            <div>
              <dt>شمارهٔ عضویت IEEE</dt>
              <dd className="mono">{row.ieeeMemberNumber}</dd>
            </div>
          )}
          <div>
            <dt>تاریخ درخواست</dt>
            <dd>{formatDateTime(row.createdAt)}</dd>
          </div>
        </dl>
      )}
      {pFailed && <p className={a.small}>جزئیات پروفایل بار نشد؛ اطلاعات اصلی بالا هست.</p>}
      {p && row.status !== 'pending' && row.status !== 'rejected' && has(me, 'members.review') && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setFixEdu(true)}>
            <Icon name="edit" size={14} />
            اصلاح اطلاعات تحصیلی
          </Button>
          <p className={a.small}>بعد از تأیید، خود عضو دانشکده، رشته، کد دانشجویی و سال ورود رو عوض نمی‌کنه؛ انتخابات با همین‌ها رأی‌دهنده‌ها رو مشخص می‌کنه.</p>
        </div>
      )}
      {fixEdu && p && (
        <EducationFix
          userId={row.userId}
          name={name(row.user)}
          education={p.education}
          onClose={() => setFixEdu(false)}
          onDone={async () => {
            setFixEdu(false);
            await Promise.all([pQ.reload(), onDone()]);
          }}
        />
      )}
      {row.applicantNote && (
        <blockquote className={a.note} style={{ margin: 0 }}>
          «{row.applicantNote}»
        </blockquote>
      )}
      {interests.length > 0 && (
        <div className={a.chips} aria-label="علاقه‌ها">
          {interests.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      )}
      {row.status !== 'pending' && (
        <p className={a.small}>
          {row.status === 'rejected' ? 'رد' : 'تأیید'} شده
          {row.reviewedBy2 ? ` توسط ${name(row.reviewedBy2)}` : ''}
          {row.reviewedAt ? ` — ${formatDateTime(row.reviewedAt)}` : ''}
          {row.adminNote ? `. یادداشت: ${row.adminNote}` : ''}
        </p>
      )}
      {row.fee && (
        <p className={a.small}>
          حق عضویت {toman(row.fee)}
          {row.charityPercent ? ` (${faDigits(row.charityPercent)}٪ خیریه)` : ''}
          {row.paidAt ? ` — پرداخت ${formatDateTime(row.paidAt)}` : row.status === 'awaiting_payment' ? ' — هنوز پرداخت نشده' : ''}
        </p>
      )}
      {row.status === 'approved' && (
        <MemberTier
          membershipId={row.id}
          canEdit={has(me, 'members.review')}
          graduate={!!e?.verifiedAt && (e.degreeLevel === 'master' || e.degreeLevel === 'phd')}
          onChanged={onRefresh}
        />
      )}
      {row.status === 'approved' && <Card key={row.cardUid ?? ''} row={row} canEdit={has(me, 'members.review')} onDone={onDone} />}
      {canReview && (
        <>
          <Field label="یادداشت" hint="موقع تأیید فقط ادمین‌ها می‌بینن؛ موقع رد، به‌عنوان دلیل برای متقاضی نمایش داده می‌شه">
            {({ id: fid, describedBy }) => (
              <Textarea ref={noteRef} id={fid} rows={3} maxLength={2000} aria-describedby={describedBy} value={note} onChange={(ev) => (setNote(ev.target.value), setErr(null))} />
            )}
          </Field>
          <FormError>{err}</FormError>
          <div className={a.toolbar}>
            <Button onClick={() => void decide('approve')} loading={busy === 'approve'} disabled={busy !== null} className={a.grow}>
              <Icon name="check" size={16} />
              تأیید عضویت
            </Button>
            <Button variant="danger" onClick={() => void decide('reject')} loading={busy === 'reject'} disabled={busy !== null} className={a.grow}>
              <Icon name="x" size={16} />
              رد درخواست
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}

/** The member's RFID card: its UID as the reader shows it (e.g. from the door lock's log). */
function Card({ row, canEdit, onDone }: { row: Row; canEdit: boolean; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [uid, setUid] = useState(row.cardUid ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (value: string | null) => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/memberships/${row.id}/card`, { method: 'PUT', json: { uid: value } });
      toast.ok(value ? 'کارت ثبت شد' : 'کارت پس گرفته شد');
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <Field label="کارت عضویت (UID کارت RFID)" hint={row.cardIssuedAt ? `تحویل: ${formatDateTime(row.cardIssuedAt)}` : 'هنوز کارتی تحویل داده نشده'}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            ltr
            aria-describedby={describedBy}
            maxLength={30}
            placeholder="04A1B2C3D4"
            value={uid}
            disabled={!canEdit}
            onChange={(e) => (setUid(e.target.value), setErr(null))}
          />
        )}
      </Field>
      <p className={a.small}>
        عکس، صدور و فایل چاپی کارت: <Link href={`/admin/cards?id=${row.id}`}>کارت‌های عضویت</Link>
      </p>
      <FormError>{err}</FormError>
      {canEdit && (
        <div className={a.toolbar}>
          <Button size="sm" loading={busy} disabled={!uid.trim() || uid.trim() === row.cardUid} onClick={() => void save(uid.trim())}>
            ثبت کارت
          </Button>
          {row.cardUid && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void save(null)}>
              پس گرفتن کارت
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** The current tab as a CSV (all pages). */
function ExportButton({ status, tier, q, disabled }: { status: MembershipStatus; tier: Tier | null; q: string; disabled: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const all: Row[] = [];
      for (let p = 1; ; p++) {
        const r = await api<Page>(`/admin/memberships?status=${status}&page=${p}&pageSize=100${tier ? `&tier=${tier}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`);
        all.push(...r.items);
        if (p >= r.pages) break;
      }
      downloadCsv(`memberships-${status}`, [
        ['نام', 'موبایل', 'ایمیل', 'دانشگاه', 'رشته', 'کد دانشجویی', 'تاریخ درخواست', 'وضعیت', 'سطح'],
        ...all.map((r) => [
          name(r.user),
          r.user.phone,
          r.user.email,
          uni(r.user.userEducation),
          r.user.userEducation?.major?.nameFa,
          r.user.userEducation?.studentId,
          toLatinDigits(formatJalali(r.createdAt)),
          MEMBERSHIP_SHORT[r.status],
          r.status === 'approved' ? TIER_LABEL[r.tier] : '',
        ]),
      ]);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={run} loading={busy} disabled={disabled}>
      <Icon name="download" size={15} />
      خروجی Excel
    </Button>
  );
}
