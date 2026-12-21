'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { api, apiBlob, errorText, saveBlob } from '@/lib/api';
import { CARD_KIND_COLOR, CARD_KIND_LABEL, PHOTO_LABEL, useApiImage, type CardKind, type CardMember, type CardSettings, type CardsPage, type IssuedCard } from '@/lib/cards';
import { faDigits, formatDateTime, formatJalali, isoToJalali, jalaliToIso, jalaliYearNow, type JDate } from '@/lib/fa';
import { useSetQuery, useSearchBox } from '@/lib/hooks';
import { useApi } from '@/lib/query';
import { Avatar } from '../../layout/Avatar';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { Checkbox, Field, FieldSet, FormError, Input, JalaliDateSelect, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Cards.module.css';

type View = 'queue' | 'photos' | 'issued';
const VIEWS: { key: View; label: string }[] = [
  { key: 'queue', label: 'در صف صدور' },
  { key: 'photos', label: 'عکس‌های منتظر بررسی' },
  { key: 'issued', label: 'کارت‌های صادرشده' },
];
const name = (u: { firstNameFa: string; lastNameFa: string }) => `${u.firstNameFa} ${u.lastNameFa}`;

function KindBadge({ kind }: { kind: CardKind }) {
  return (
    <span className={styles.kind} style={{ '--kind': CARD_KIND_COLOR[kind] } as React.CSSProperties}>
      <span aria-hidden />
      {CARD_KIND_LABEL[kind]}
    </span>
  );
}

/**
 * «کارت‌های عضویت»: the settings printed on every card (domain, validity), the members still without a card, the
 * photos to review, and the cards issued: print files (one card or a ZIP of several), issue again, revoke.
 */
export function Cards() {
  const params = useSearchParams();
  const path = usePathname();
  const setQuery = useSetQuery();
  const view = (VIEWS.some((v) => v.key === params.get('view')) ? params.get('view') : 'queue') as View;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const selected = params.get('id');

  const settings = useApi<CardSettings>('/admin/cards/settings');
  // the old rows stay up while a page or a search loads, but only within a tab: an issued card and a member are
  // different shapes, and one drawn in the other's table crashed the page
  const list = useApi<CardsPage<CardMember | IssuedCard>>(`/admin/cards?view=${view}&page=${page}&pageSize=20${q ? `&q=${encodeURIComponent(q)}` : ''}`, {
    keep: `/admin/cards?view=${view}&`,
  });
  const commitSearch = useCallback((v: string) => setQuery({ q: v || null, page: null, id: null }), [setQuery]);
  const [text, setText] = useSearchBox(q, commitSearch);
  const reload = async () => {
    await Promise.all([list.reload(), settings.reload()]);
  };

  const rowKey = (r: CardMember | IssuedCard) => ('serial' in r ? r.id : r.membershipId);
  const items = list.data?.items ?? [];
  const current = items.find((r) => rowKey(r) === selected) ?? (selected ? null : (items[0] ?? null));
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('id');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `${path}?${s}`;
  };

  return (
    <>
      <AdminHead title="کارت‌های عضویت" crumbs={[{ label: 'اعضا', href: '/admin/members' }]} />
      <div className={a.page}>
        {settings.data ? <SettingsBox key={`${settings.data.domain}-${settings.data.validUntil}`} s={settings.data} onSaved={reload} /> : <Loading />}
        <div className={a.toolbar}>
          <div className={a.tabs} role="tablist" aria-label="کارت‌ها">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                onClick={() => setQuery({ view: v.key === 'queue' ? null : v.key, page: null, id: null }, true)}
              >
                {v.label}
                {list.data?.counts[v.key] ? <b>{faDigits(list.data.counts[v.key])}</b> : null}
              </button>
            ))}
          </div>
          <span className={a.grow} />
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجوی نام یا موبایل" placeholder="جستجوی نام یا موبایل" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        {list.failed ? (
          <Failed text={list.failed} retry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : !items.length ? (
          <div className={a.empty}>
            <Icon name="card" size={28} />
            <p>{view === 'queue' ? 'همهٔ اعضا کارت دارند.' : view === 'photos' ? 'عکسی منتظر بررسی نیست.' : 'هنوز کارتی صادر نشده.'}</p>
          </div>
        ) : (
          <div className={a.split}>
            <div className={a.box} style={{ padding: 0, gap: 0, border: 0, background: 'none' }}>
              {view === 'issued' ? (
                <IssuedTable rows={items as IssuedCard[]} current={current ? rowKey(current) : null} onPick={(id) => setQuery({ id })} />
              ) : (
                <MemberTable rows={items as CardMember[]} current={current ? rowKey(current) : null} onPick={(id) => setQuery({ id })} />
              )}
              <div className={a.foot} style={{ paddingTop: 12 }}>
                <span>{faDigits(list.data.total)} مورد</span>
                <Pagination page={list.data.page} pages={list.data.pages} href={href} />
              </div>
            </div>
            {current &&
              settings.data &&
              ('serial' in current ? (
                <IssuedDetail key={current.id} card={current} onDone={reload} />
              ) : (
                <MemberDetail key={current.membershipId} m={current} s={settings.data} onDone={reload} />
              ))}
          </div>
        )}
      </div>
    </>
  );
}

/** The domain and the validity date printed on new cards; what still stops issuing. */
function SettingsBox({ s, onSaved }: { s: CardSettings; onSaved: () => Promise<void> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const canEdit = has(me, 'members.review');
  const [domain, setDomain] = useState(s.domain ?? '');
  const [until, setUntil] = useState<Partial<JDate>>(isoToJalali(s.validUntil) ?? {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const year = jalaliYearNow();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const iso = until.y && until.m && until.d ? jalaliToIso(until as JDate) : null;
    if (!domain.trim()) return setErr('دامنهٔ سایت رو بنویس');
    if (!iso) return setErr('تاریخ اعتبار رو کامل انتخاب کن');
    setBusy(true);
    setErr(null);
    try {
      const r = await api<CardSettings>('/admin/cards/settings', { method: 'PUT', json: { domain: domain.trim(), validUntil: iso } });
      toast.ok(r.otherDomain ? `ذخیره شد؛ ${faDigits(r.otherDomain)} کارت فعال با دامنهٔ قبلی چاپ شده` : 'تنظیمات کارت ذخیره شد');
      await onSaved();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={a.box} aria-labelledby="card-settings-h">
      <div className={a.boxHead}>
        <h2 id="card-settings-h">تنظیمات کارت</h2>
        <span className={a.small}>
          {faDigits(s.active)} کارت فعال{s.validUntil ? ` · کارت‌های تازه تا ${formatJalali(s.validUntil)} اعتبار دارند` : ''}
        </span>
      </div>
      {s.problems.length > 0 && (
        <p className={styles.warn} role="status">
          <Icon name="alert" size={16} />
          صدور کارت فعلاً بسته است: {s.problems.join('؛ ')}. پیش‌نمایش با واترمارک «SAMPLE» کار می‌کنه.
        </p>
      )}
      {s.otherDomain > 0 && (
        <p className={styles.warn} role="status">
          <Icon name="alert" size={16} />
          {faDigits(s.otherDomain)} کارت فعال با دامنه‌ای غیر از دامنهٔ فعلی چاپ شده؛ QR اون‌ها به دامنهٔ قبلی می‌ره. یا دامنهٔ قبلی رو به این یکی هدایت کنید، یا اون کارت‌ها رو دوباره
          صادر کنید.
        </p>
      )}
      {canEdit && (
        <form onSubmit={save} noValidate className={a.toolbar} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Field label="دامنهٔ سایت" hint="روی کارت چاپ می‌شه و QR بهش اشاره می‌کنه؛ بعد از چاپ دیگه عوض نمی‌شه">
            {({ id, describedBy }) => (
              <Input
                id={id}
                ltr
                aria-describedby={describedBy}
                maxLength={200}
                placeholder="ieee.tabrizu.ac.ir"
                value={domain}
                onChange={(e) => (setDomain(e.target.value), setErr(null))}
              />
            )}
          </Field>
          <FieldSet label="اعتبار کارت‌های تازه تا">
            <JalaliDateSelect value={until} onChange={(v) => (setUntil(v), setErr(null))} fromYear={year} toYear={year + 3} idPrefix="card-until" />
          </FieldSet>
          <Button type="submit" loading={busy}>
            ذخیرهٔ تنظیمات کارت
          </Button>
        </form>
      )}
      <FormError>{err}</FormError>
      {canEdit && <p className={a.small}>تاریخ اعتبار موقع صدور روی هر کارت ثبت می‌شه؛ عوض کردنش کارت‌هایی رو که قبلاً چاپ شدن تغییر نمی‌ده.</p>}
    </section>
  );
}

function PhotoPill({ m }: { m: CardMember }) {
  if (!m.photo?.status) return <Pill tone="muted">بدون عکس</Pill>;
  return <Pill tone={m.photo.status === 'approved' ? 'ok' : m.photo.status === 'rejected' ? 'danger' : 'copper'}>{PHOTO_LABEL[m.photo.status]}</Pill>;
}

function MemberTable({ rows, current, onPick }: { rows: CardMember[]; current: string | null; onPick: (id: string) => void }) {
  return (
    <div className={a.tableWrap}>
      <table className={a.table}>
        <caption className="sr-only">اعضا</caption>
        <thead>
          <tr>
            <th scope="col">نام</th>
            <th scope="col">رشته</th>
            <th scope="col">رنگ کارت</th>
            <th scope="col">عکس</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.membershipId} className={a.pick} aria-selected={current === r.membershipId} onClick={() => onPick(r.membershipId)}>
              <td>
                <button type="button" className={a.rowBtn} onClick={(e) => (e.stopPropagation(), onPick(r.membershipId))} aria-label={`کارت ${name(r.user)}`}>
                  <span className={a.person}>
                    <Avatar user={r.user} size={32} />
                    <strong>{name(r.user)}</strong>
                  </span>
                </button>
              </td>
              <td className={a.nowrap}>{r.majorFa ?? '—'}</td>
              <td>
                <KindBadge kind={r.kind} />
              </td>
              <td>
                <PhotoPill m={r} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IssuedTable({ rows, current, onPick }: { rows: IssuedCard[]; current: string | null; onPick: (id: string) => void }) {
  const toast = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const all = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const toggle = (id: string) => setPicked((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  const print = async () => {
    setBusy(true);
    try {
      saveBlob(await apiBlob('/admin/cards/print', { json: { ids: [...picked] } }), 'membership-cards.zip');
      toast.ok(`فایل چاپ ${faDigits(picked.size)} کارت آماده شد`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className={a.toolbar}>
        <Checkbox checked={all} onChange={(v) => setPicked(v ? new Set(rows.map((r) => r.id)) : new Set())}>
          انتخاب همه
        </Checkbox>
        <span className={a.grow} />
        <Button size="sm" variant="secondary" disabled={!picked.size} loading={busy} onClick={() => void print()}>
          <Icon name="download" size={15} />
          فایل چاپ {picked.size ? `(${faDigits(picked.size)} کارت)` : ''}
        </Button>
      </div>
      <div className={a.tableWrap}>
        <table className={a.table}>
          <caption className="sr-only">کارت‌های صادرشده</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">انتخاب</span>
              </th>
              <th scope="col">نام</th>
              <th scope="col">سریال</th>
              <th scope="col">رنگ</th>
              <th scope="col">اعتبار تا</th>
              <th scope="col">وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={a.pick} aria-selected={current === r.id} onClick={() => onPick(r.id)}>
                <td onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`انتخاب ${r.serial}`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                </td>
                <td>
                  <button type="button" className={a.rowBtn} onClick={(e) => (e.stopPropagation(), onPick(r.id))} aria-label={`کارت ${r.nameFa}`}>
                    <strong>{r.nameFa}</strong>
                  </button>
                </td>
                <td className="mono ltr">{r.serial}</td>
                <td>
                  <KindBadge kind={r.kind} />
                </td>
                <td className={a.num}>{formatJalali(r.validUntil)}</td>
                <td>
                  <Stale c={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Stale({ c }: { c: IssuedCard }) {
  const notes = [c.stale.expired && 'منقضی', c.stale.kind && `رنگ الان: ${CARD_KIND_LABEL[c.stale.kind]}`, c.stale.domain && 'دامنهٔ قدیمی'].filter(Boolean) as string[];
  if (!notes.length) return <Pill tone="ok">به‌روز</Pill>;
  return (
    <span className={styles.notes}>
      {notes.map((n) => (
        <Pill key={n} tone="copper">
          {n}
        </Pill>
      ))}
    </span>
  );
}

/** A member without a card (or with a photo to review): the photo, the card as it would print, issue it. */
function MemberDetail({ m, s, onDone }: { m: CardMember; s: CardSettings; onDone: () => Promise<void> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const canEdit = has(me, 'members.review');
  const [ver, setVer] = useState(0);
  const photo = useApiImage(m.photo ? `/admin/memberships/${m.membershipId}/card-photo?v=${m.photo.at}` : null);
  const front = useApiImage(`/admin/memberships/${m.membershipId}/card-preview/front?v=${ver}-${m.photo?.status}-${s.domain}`);
  const back = useApiImage(`/admin/memberships/${m.membershipId}/card-preview/back?v=${ver}-${s.domain}`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const member = m.status === 'approved';

  const review = async (approve: boolean) => {
    if (!approve && !note.trim()) return setErr('دلیل رد عکس رو بنویس؛ به عضو نشون داده می‌شه');
    setBusy(approve ? 'approve' : 'reject');
    setErr(null);
    try {
      await api(`/admin/memberships/${m.membershipId}/card-photo`, { method: 'PUT', json: approve ? { approve } : { approve, note: note.trim() } });
      toast.ok(approve ? 'عکس تأیید شد' : 'عکس رد شد و دلیلش به عضو نشون داده می‌شه');
      setVer((v) => v + 1);
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(null);
    }
  };
  const issue = async () => {
    setBusy('issue');
    setErr(null);
    try {
      const c = await api<{ serial: string }>(`/admin/memberships/${m.membershipId}/cards`, { method: 'POST' });
      toast.ok(`کارت ${c.serial} برای ${name(m.user)} صادر شد`);
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(null);
    }
  };
  const blocked = !s.canIssue ? 'اول تنظیمات کارت رو کامل کن' : !member ? 'هنوز عضو فعال نیست' : m.photo?.status !== 'approved' ? 'عکس کارت تأیید نشده' : null;

  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={`کارت ${name(m.user)}`}>
      <div className={a.person}>
        <Avatar user={m.user} size={44} />
        <span>
          <strong style={{ fontSize: 17 }}>{name(m.user)}</strong>
          <small>
            <KindBadge kind={m.kind} />
          </small>
        </span>
      </div>
      <section aria-labelledby={`ph-${m.membershipId}`}>
        <h3 id={`ph-${m.membershipId}`} className={styles.h3}>
          عکس کارت <PhotoPill m={m} />
        </h3>
        {!m.photo ? (
          <p className={a.small}>عضو هنوز عکسی نفرستاده؛ از صفحهٔ «عضویت» پنل کاربری‌اش می‌فرسته.</p>
        ) : (
          <div className={styles.photoRow}>
            {photo.url ? <img src={photo.url} alt={`عکس کارت ${name(m.user)}`} className={styles.photo} /> : <div className={styles.photo} aria-hidden />}
            <div className={styles.photoSide}>
              {m.photo.at && <small className={a.small}>فرستاده: {formatDateTime(m.photo.at)}</small>}
              {m.photo.status === 'rejected' && m.photo.note && <small className={a.small}>دلیل رد: {m.photo.note}</small>}
              {canEdit && m.photo.status !== 'approved' && (
                <>
                  <Field label="دلیل رد (اگه رد می‌کنی)">
                    {({ id }) => <Textarea id={id} rows={2} maxLength={300} value={note} onChange={(e) => (setNote(e.target.value), setErr(null))} />}
                  </Field>
                  <div className={a.toolbar}>
                    <Button size="sm" onClick={() => void review(true)} loading={busy === 'approve'} disabled={!!busy}>
                      <Icon name="check" size={15} />
                      تأیید عکس
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void review(false)} loading={busy === 'reject'} disabled={!!busy}>
                      رد عکس
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>
      <section aria-label="پیش‌نمایش کارت">
        <h3 className={styles.h3}>پیش‌نمایش</h3>
        <div className={styles.sides}>
          {[front, back].map((img, i) =>
            img.url ? <img key={i} src={img.url} alt={i ? 'پشت کارت (نمونه)' : 'روی کارت (نمونه)'} className={styles.card} /> : <div key={i} className={styles.card} aria-hidden />,
          )}
        </div>
      </section>
      <FormError>{err}</FormError>
      {canEdit && (
        <>
          <Button onClick={() => void issue()} loading={busy === 'issue'} disabled={!!blocked || !!busy}>
            <Icon name="card" size={16} />
            صدور کارت
          </Button>
          {blocked && <p className={a.small}>{blocked}.</p>}
        </>
      )}
    </aside>
  );
}

/** An issued card: both sides as printed, the print files, issue it again (with today's data), revoke it. */
function IssuedDetail({ card, onDone }: { card: IssuedCard; onDone: () => Promise<void> }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const canEdit = has(me, 'members.review');
  const front = useApiImage(canEdit ? `/admin/cards/${card.id}/front` : null);
  const back = useApiImage(canEdit ? `/admin/cards/${card.id}/back` : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const download = async (side: 'front' | 'back') => {
    setBusy(side);
    try {
      saveBlob(await apiBlob(`/admin/cards/${card.id}/${side}`), `${card.serial}-${side}.png`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const reissue = async () => {
    setBusy('reissue');
    try {
      const c = await api<{ serial: string }>(`/admin/memberships/${card.membershipId}/cards`, { method: 'POST' });
      toast.ok(`کارت تازهٔ ${c.serial} صادر شد؛ ${card.serial} باطل شد`);
      await onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const revoke = async () => {
    if (reason.trim().length < 3) return setErr('دلیل باطل کردن رو بنویس');
    setBusy('revoke');
    setErr(null);
    try {
      await api(`/admin/cards/${card.id}/revoke`, { method: 'POST', json: { reason: reason.trim() } });
      toast.ok(`کارت ${card.serial} باطل شد`);
      setRevoking(false);
      await onDone();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <aside className={`${a.box} ${a.detail}`} aria-label={`کارت ${card.serial}`}>
      <div className={a.person}>
        <span>
          <strong style={{ fontSize: 17 }}>{card.nameFa}</strong>
          <small className="mono ltr">{card.serial}</small>
        </span>
      </div>
      <dl className={a.dl}>
        <div>
          <dt>رنگ</dt>
          <dd>
            <KindBadge kind={card.kind} />
          </dd>
        </div>
        <div>
          <dt>اعتبار تا</dt>
          <dd>{formatJalali(card.validUntil)}</dd>
        </div>
        <div>
          <dt>دامنه</dt>
          <dd className="ltr">{card.domain}</dd>
        </div>
        <div>
          <dt>صدور</dt>
          <dd>
            {formatDateTime(card.issuedAt)}
            {card.issuer ? ` — ${name(card.issuer)}` : ''}
          </dd>
        </div>
        <div>
          <dt>وضعیت</dt>
          <dd>
            <Stale c={card} />
          </dd>
        </div>
      </dl>
      {canEdit && (
        <>
          <div className={styles.sides}>
            {[front, back].map((img, i) =>
              img.url ? <img key={i} src={img.url} alt={i ? 'پشت کارت' : 'روی کارت'} className={styles.card} /> : <div key={i} className={styles.card} aria-hidden />,
            )}
          </div>
          <div className={a.toolbar} style={{ flexWrap: 'wrap' }}>
            <Button size="sm" variant="secondary" onClick={() => void download('front')} loading={busy === 'front'}>
              <Icon name="download" size={15} />
              روی کارت (PNG)
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void download('back')} loading={busy === 'back'}>
              <Icon name="download" size={15} />
              پشت کارت (PNG)
            </Button>
          </div>
          <p className={a.small}>فایل‌ها ۱۰۱۲×۶۲۷ پیکسل‌اند: اندازهٔ کارت بانکی با کیفیت ۳۰۰dpi. هر بار همون کارت با همون اطلاعاتی که صادر شده چاپ می‌شه.</p>
          <div className={a.toolbar} style={{ flexWrap: 'wrap' }}>
            <Button size="sm" onClick={() => void reissue()} loading={busy === 'reissue'} disabled={!!busy}>
              <Icon name="refresh" size={15} />
              صدور دوباره با اطلاعات امروز
            </Button>
            <Button size="sm" variant="danger" onClick={() => setRevoking(true)} disabled={!!busy}>
              باطل کردن کارت
            </Button>
          </div>
          <p className={a.small}>صدور دوباره سریال تازه می‌ده و این کارت رو باطل می‌کنه (برای وقتی سطح، عکس، دامنه یا اعتبار عوض شده).</p>
        </>
      )}
      {revoking && (
        <Modal
          open
          busy={busy === 'revoke'}
          onClose={() => setRevoking(false)}
          title={`باطل کردن کارت ${card.serial}`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRevoking(false)} disabled={busy === 'revoke'}>
                برگشت
              </Button>
              <Button variant="danger" onClick={() => void revoke()} loading={busy === 'revoke'}>
                باطل شود
              </Button>
            </>
          }
        >
          <p>QR این کارت از این به بعد «باطل‌شده» نشون می‌ده و شناسهٔ چیپ RFID هم از عضو پس گرفته می‌شه.</p>
          <Field label="دلیل" hint="مثلاً «کارت گم شده»">
            {({ id, describedBy }) => (
              <Textarea id={id} rows={2} maxLength={300} aria-describedby={describedBy} value={reason} onChange={(e) => (setReason(e.target.value), setErr(null))} />
            )}
          </Field>
          <FormError>{err}</FormError>
        </Modal>
      )}
    </aside>
  );
}
