'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits, formatDateTime, timeAgo } from '@/lib/fa';
import { Pagination } from '../../site/Pagination';
import { Button } from '../../ui/Button';
import { FormError, Input, Select, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill, type Tone } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead, useBadges } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Inbox.module.css';

type Status = 'new' | 'in_progress' | 'closed';
type Kind = 'contact' | 'partnership';
type Person = { id: string; firstNameFa: string; lastNameFa: string } | null;
interface Msg {
  id: string;
  messageType: Kind;
  fullName: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  subject: string | null;
  message: string;
  status: Status;
  createdAt: string;
  assignedTo2: Person;
  handledBy2: Person;
  _count?: { contactMessageReplies: number };
}
interface Detail extends Msg {
  user: { id: string; firstNameFa: string; lastNameFa: string; phone: string } | null;
  contactMessageReplies: { id: string; kind: 'reply' | 'note'; body: string; sentAt: string | null; createdAt: string; author: Person }[];
}
interface Page {
  items: Msg[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<Status, number>>;
}
type Staff = { id: string; firstNameFa: string; lastNameFa: string; roles: string[] };

const STATUS: Record<Status, [string, Tone]> = { new: ['تازه', 'brand'], in_progress: ['در حال رسیدگی', 'copper'], closed: ['بسته', 'muted'] };
const KIND: Record<Kind, [string, Tone]> = { contact: ['تماس', 'brand'], partnership: ['همکاری', 'copper'] };
const name = (p: Person) => (p ? `${p.firstNameFa} ${p.lastNameFa}` : '');

/** «پیام‌ها»: the contact and partnership forms. A staff member a message was referred to sees only those. */
export function Inbox() {
  const { user } = useAuth();
  const manager = has(user, 'messages.manage');
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const status = (['new', 'in_progress', 'closed'].includes(params.get('status') ?? '') ? params.get('status') : '') as Status | '';
  const type = (['contact', 'partnership'].includes(params.get('type') ?? '') ? params.get('type') : '') as Kind | '';
  const mine = params.get('assigned') === 'me';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const open = params.get('id');
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);

  const setQuery = useCallback(
    (next: Record<string, string | null>) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v ? s.set(k, v) : s.delete(k);
      router.replace(s.size ? `${path}?${s}` : path, { scroll: false });
    },
    [params, path, router],
  );
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const s = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (status) s.set('status', status);
      if (type) s.set('type', type);
      if (mine) s.set('assigned', 'me');
      if (q) s.set('q', q);
      setData(await api<Page>(`/admin/messages?${s}`));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, [page, status, type, mine, q]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (manager) api<Staff[]>('/admin/messages/staff').then(setStaff, () => undefined);
  }, [manager]);
  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => setQuery({ q: text.trim() || null, page: null, id: null }), 400);
    return () => clearTimeout(t);
  }, [text, q, setQuery]);
  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    s.delete('id');
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return s.size ? `${path}?${s}` : path;
  };
  const all = data ? Object.values(data.counts).reduce((x, y) => x + (y ?? 0), 0) : null;
  const filtered = !!(q || status || type || mine);

  return (
    <>
      <AdminHead title="پیام‌ها" crumbs={[{ label: 'پیام‌ها' }]} />
      <div className={a.page}>
        <div className={a.toolbar}>
          <div className={a.tabs} role="group" aria-label="وضعیت">
            {([['', 'همه'], ['new', 'تازه'], ['in_progress', 'در حال رسیدگی'], ['closed', 'بسته']] as const).map(([v, l]) => {
              const n = v ? data?.counts[v] : all;
              return (
                <button key={v} type="button" aria-pressed={status === v} onClick={() => setQuery({ status: v || null, page: null, id: null })}>
                  {l}
                  {n !== undefined && n !== null ? ` (${faDigits(n)})` : ''}
                </button>
              );
            })}
          </div>
          <div className={styles.filter}>
            <Select aria-label="نوع پیام" value={type} onChange={(e) => setQuery({ type: e.target.value || null, page: null, id: null })}>
              <option value="">همهٔ پیام‌ها</option>
              <option value="contact">تماس</option>
              <option value="partnership">همکاری و حمایت</option>
            </Select>
          </div>
          {manager && (
            <button type="button" className={styles.mine} aria-pressed={mine} onClick={() => setQuery({ assigned: mine ? null : 'me', page: null, id: null })}>
              ارجاع‌شده به من
            </button>
          )}
          <span className={a.grow} />
          <div className={a.search}>
            <Icon name="search" size={16} />
            <Input type="search" aria-label="جستجو در پیام‌ها" placeholder="نام، موضوع، ایمیل یا سازمان" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <div className={a.empty}>
            <Icon name="mail" size={28} />
            <p>{filtered ? 'پیامی با این فیلترها نیست.' : 'هنوز پیامی نرسیده.'}</p>
          </div>
        ) : (
          <div className={styles.split} data-open={open ? '' : undefined}>
            <div className={styles.listCol}>
              <ul className={styles.list} aria-label="فهرست پیام‌ها">
                {data.items.map((m) => {
                  const [kl, kt] = KIND[m.messageType];
                  return (
                    <li key={m.id}>
                      <Link
                        href={`${path}?${(() => {
                          const s = new URLSearchParams(params.toString());
                          s.set('id', m.id);
                          return s;
                        })()}`}
                        scroll={false}
                        className={styles.item}
                        aria-current={open === m.id ? 'true' : undefined}
                        data-new={m.status === 'new' || undefined}
                      >
                        <span className={styles.itemTop}>
                          <strong>
                            {m.status === 'new' && <span className={styles.dot} aria-label="تازه" />}
                            {m.organization ? `${m.organization} · ${m.fullName}` : m.fullName}
                          </strong>
                          <small>{timeAgo(m.createdAt)}</small>
                        </span>
                        <span className={styles.itemSub}>
                          <Pill tone={kt}>{kl}</Pill>
                          <b>{m.subject ?? 'بدون موضوع'}</b>
                        </span>
                        <span className={styles.excerpt}>{m.message}</span>
                        {(m.assignedTo2 || m.status !== 'new') && (
                          <span className={styles.meta}>
                            {m.status !== 'new' && STATUS[m.status][0]}
                            {m.assignedTo2 ? ` · ارجاع به ${name(m.assignedTo2)}` : ''}
                            {m._count?.contactMessageReplies ? ` · ${faDigits(m._count.contactMessageReplies)} پاسخ/یادداشت` : ''}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className={a.foot}>
                <span>{faDigits(data.total)} پیام</span>
                <Pagination page={data.page} pages={data.pages} href={href} />
              </div>
            </div>
            <div className={styles.detailCol}>
              {open ? (
                <MessageView key={open} id={open} manager={manager} staff={staff} onBack={() => setQuery({ id: null })} onChanged={load} />
              ) : (
                <div className={`${a.box} ${styles.pick}`}>
                  <Icon name="mail" size={26} />
                  <p>یک پیام رو از فهرست انتخاب کن.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function MessageView({ id, manager, staff, onBack, onChanged }: { id: string; manager: boolean; staff: Staff[]; onBack: () => void; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const { refresh } = useBadges();
  const users = has(useAuth().user, 'members.view');
  const [m, setM] = useState<Detail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [kind, setKind] = useState<'reply' | 'note'>('reply');
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setFailed(null);
      const d = await api<Detail>(`/admin/messages/${id}`);
      setM(d);
      if (!d.email) setKind('note');
    } catch (e) {
      setFailed(e instanceof ApiError && e.status === 404 ? 'این پیام پیدا نشد یا به تو ارجاع نشده.' : errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  const patch = async (json: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await api(`/admin/messages/${id}`, { method: 'PATCH', json });
      toast.ok(ok);
      await load();
      await onChanged();
      refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    const t = body.trim();
    if (t.length < 2) return setErr(kind === 'reply' ? 'متن پاسخ رو بنویس' : 'متن یادداشت رو بنویس');
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/messages/${id}/replies`, { method: 'POST', json: { kind, body: t } });
      toast.ok(kind === 'reply' ? `پاسخ به ${m?.email} ایمیل شد` : 'یادداشت ثبت شد');
      setBody('');
      await load();
      await onChanged();
      refresh();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!m) return <Loading />;
  const [kl, kt] = KIND[m.messageType];
  return (
    <article className={`${a.box} ${styles.detail}`} aria-labelledby="msg-t">
      <button type="button" className={styles.back} onClick={onBack}>
        <Icon name="arrowBack" size={15} />
        فهرست پیام‌ها
      </button>
      <header className={styles.head}>
        <div>
          <Pill tone={kt}>{kl}</Pill>
          <h2 id="msg-t">{m.subject ?? 'بدون موضوع'}</h2>
        </div>
        <div className={styles.status}>
          <Select aria-label="وضعیت پیام" value={m.status} disabled={busy} onChange={(e) => void patch({ status: e.target.value }, 'وضعیت پیام عوض شد')}>
            <option value="new">تازه</option>
            <option value="in_progress">در حال رسیدگی</option>
            <option value="closed">بسته</option>
          </Select>
        </div>
      </header>
      <dl className={a.dl}>
        <div>
          <dt>فرستنده</dt>
          <dd>
            {m.fullName}
            {m.user && users && (
              <>
                {' · '}
                <Link href={`/admin/users?id=${m.user.id}`} className={styles.link}>
                  حساب سایت
                </Link>
              </>
            )}
          </dd>
        </div>
        {m.organization && (
          <div>
            <dt>سازمان</dt>
            <dd>{m.organization}</dd>
          </div>
        )}
        {m.email && (
          <div>
            <dt>ایمیل</dt>
            <dd>
              <a href={`mailto:${m.email}`} dir="ltr">
                {m.email}
              </a>
            </dd>
          </div>
        )}
        {m.phone && (
          <div>
            <dt>تلفن</dt>
            <dd>
              <a href={`tel:${m.phone}`} dir="ltr">
                {faDigits(m.phone)}
              </a>
            </dd>
          </div>
        )}
        <div>
          <dt>زمان</dt>
          <dd>{formatDateTime(m.createdAt)}</dd>
        </div>
        {manager ? (
          <div>
            <dt>
              <label htmlFor="assign">ارجاع به</label>
            </dt>
            <dd>
              <Select id="assign" value={m.assignedTo2?.id ?? ''} disabled={busy} onChange={(e) => void patch({ assignedTo: e.target.value || null }, e.target.value ? 'پیام ارجاع شد' : 'ارجاع برداشته شد')}>
                <option value="">هیچ‌کس</option>
                {m.assignedTo2 && !staff.some((s) => s.id === m.assignedTo2!.id) && <option value={m.assignedTo2.id}>{name(m.assignedTo2)}</option>}
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstNameFa} {s.lastNameFa}
                    {s.roles.length ? ` (${s.roles.join('، ')})` : ''}
                  </option>
                ))}
              </Select>
            </dd>
          </div>
        ) : m.assignedTo2 ? (
          <div>
            <dt>ارجاع به</dt>
            <dd>{name(m.assignedTo2)}</dd>
          </div>
        ) : null}
      </dl>
      <p className={styles.body}>{m.message}</p>

      {m.contactMessageReplies.length > 0 && (
        <ol className={styles.thread} aria-label="پاسخ‌ها و یادداشت‌ها">
          {m.contactMessageReplies.map((r) => (
            <li key={r.id} data-kind={r.kind}>
              <span className={styles.threadHead}>
                <strong>{r.kind === 'reply' ? 'پاسخ ایمیلی' : 'یادداشت داخلی'}</strong>
                <small>
                  {name(r.author)} · {formatDateTime(r.createdAt)}
                </small>
              </span>
              <p>{r.body}</p>
            </li>
          ))}
        </ol>
      )}

      <div className={styles.compose}>
        <div className={a.tabs} role="group" aria-label="نوع نوشته">
          <button type="button" aria-pressed={kind === 'reply'} disabled={!m.email} onClick={() => setKind('reply')} title={m.email ? undefined : 'فرستنده ایمیل نداده'}>
            پاسخ ایمیلی
          </button>
          <button type="button" aria-pressed={kind === 'note'} onClick={() => setKind('note')}>
            یادداشت داخلی
          </button>
        </div>
        <label htmlFor="compose" className="sr-only">
          {kind === 'reply' ? 'متن پاسخ' : 'متن یادداشت'}
        </label>
        <Textarea
          id="compose"
          rows={5}
          maxLength={10000}
          value={body}
          invalid={!!err}
          placeholder={kind === 'reply' ? `به ${m.email} ایمیل می‌شه، با سلام و امضای شاخه…` : 'فقط کادر شاخه می‌بینه؛ برای فرستنده فرستاده نمی‌شه…'}
          onChange={(e) => (setBody(e.target.value), setErr(null))}
        />
        {!m.email && (
          <p className={a.small}>
            فرستنده ایمیل نداده؛ {m.phone ? `با ${faDigits(m.phone)} تماس بگیر و نتیجه رو یادداشت کن.` : 'فقط یادداشت داخلی ممکنه.'}
          </p>
        )}
        <FormError>{err}</FormError>
        <div className={a.actions}>
          <Button onClick={() => void send()} loading={busy}>
            <Icon name={kind === 'reply' ? 'send' : 'edit'} size={15} />
            {kind === 'reply' ? 'ارسال پاسخ' : 'ثبت یادداشت'}
          </Button>
          {m.status !== 'closed' && (
            <Button variant="secondary" onClick={() => void patch({ status: 'closed' }, 'پیام بسته شد')} disabled={busy}>
              <Icon name="check" size={15} />
              بستن پیام
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
