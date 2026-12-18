'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { describeAgent, faDigits, formatDateTime } from '@/lib/fa';
import { useAll, useApi } from '@/lib/query';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Security.module.css';

interface Session {
  code: string;
  ip: string | null;
  userAgent: string | null;
  limited: boolean;
  startedAt: string;
  lastSeenAt: string;
  endedAt: string | null;
  endReason: string | null;
  lesson: { id: string; titleFa: string };
  course: { id: string; slug: string; titleFa: string };
}
interface Account {
  user: { id: string; name: string; phone: string; email: string | null };
  block: { reason: string; createdAt: string; by: string | null } | null;
  last24h: { sessions: number; ips: number; networks: number; devices: number; replaced: number };
  recent: Session[];
}
type Reason = 'networks' | 'ips' | 'devices' | 'replaced';
interface Suspicious {
  hours: 24 | 168;
  thresholds: Record<Reason, number>;
  total: number;
  items: {
    user: { id: string; name: string; phone: string | null };
    sessions: number;
    ips: number;
    networks: number;
    devices: number;
    replaced: number;
    courses: number;
    lastSeenAt: string;
    blocked: boolean;
    reasons: Reason[];
  }[];
}
interface Block {
  user: { id: string; name: string; phone: string };
  reason: string;
  createdAt: string;
  by: string | null;
}

const REASON: Record<Reason, string> = { networks: 'شبکه‌های زیاد', ips: 'IPهای زیاد', devices: 'دستگاه‌های زیاد', replaced: 'جابه‌جایی پخش زیاد' };

const state = (s: Session) =>
  s.endReason === 'replaced' ? (
    <Pill tone="copper">جای خودش رو داد</Pill>
  ) : s.endReason === 'revoked' ? (
    <Pill tone="danger">قطع شد</Pill>
  ) : Date.now() - new Date(s.lastSeenAt).getTime() > 2 * 3600_000 ? (
    <Pill tone="muted">تموم شد</Pill>
  ) : (
    <Pill tone="ok">در حال پخش</Pill>
  );

/**
 * «ویدیوی دوره‌ها» in the security section: whose playback a watermark code is (a leaked recording or screenshot),
 * accounts whose paid-lesson playbacks look shared, and stopping / shutting them out.
 */
export function PlaybackAbuse({ canManage }: { canManage: boolean }) {
  const [hours, setHours] = useState<24 | 168>(24);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [found, setFound] = useState<{ session: Session; account: Account } | null>(null);
  const [looking, setLooking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const susQ = useApi<Suspicious>(`/admin/playback/suspicious?hours=${hours}`, { keep: true });
  const blocksQ = useApi<Block[]>('/admin/playback/blocks');
  const { failed, reload } = useAll(susQ, blocksQ);

  const lookup = async () => {
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 12) return setCodeErr('کد ۱۲ حرف و رقمه، مثل ABCD-EFGH-JKMN');
    setLooking(true);
    setCodeErr(null);
    try {
      setFound(await api<{ session: Session; account: Account }>(`/admin/playback/lookup?code=${c}`));
    } catch (e) {
      setFound(null);
      setCodeErr(errorText(e));
    } finally {
      setLooking(false);
    }
  };

  if (failed) return <Failed text={failed} retry={reload} />;
  const sus = susQ.data;
  const blocks = blocksQ.data;
  return (
    <>
      <section className={a.box} aria-labelledby="wm-t">
        <div className={a.boxHead}>
          <h2 id="wm-t">صاحب کد واترمارک</h2>
        </div>
        <p className={a.small}>
          کد ۱۲ حرفی‌ای که روی ویدیوی پخش‌شده چاپ شده (مثلاً از یه فیلم ضبط‌شده یا عکس صفحه) رو بنویس تا ببینی مال کدوم حساب و کدوم پخش بوده. این جست‌وجو توی گزارش فعالیت‌ها ثبت
          می‌شه.
        </p>
        <form
          className={styles.lookup}
          onSubmit={(e) => {
            e.preventDefault();
            void lookup();
          }}
        >
          <Field label="کد واترمارک">
            {({ id }) => <Input id={id} ltr value={code} maxLength={20} placeholder="ABCD-EFGH-JKMN" onChange={(e) => (setCode(e.target.value), setCodeErr(null))} />}
          </Field>
          <Button type="submit" size="sm" variant="secondary" loading={looking}>
            <Icon name="search" size={15} />
            پیدا کن
          </Button>
        </form>
        <FormError>{codeErr}</FormError>
        {found && (
          <div className={styles.found}>
            <dl className={styles.facts}>
              <dt>حساب</dt>
              <dd>
                {found.account.user.name} <span dir="ltr">{faDigits(found.account.user.phone)}</span>
              </dd>
              <dt>دوره و درس</dt>
              <dd>
                {found.session.course.titleFa} · {found.session.lesson.titleFa}
              </dd>
              <dt>شروع پخش</dt>
              <dd>{formatDateTime(found.session.startedAt)}</dd>
              <dt>آخرین فعالیت</dt>
              <dd>{formatDateTime(found.session.lastSeenAt)}</dd>
              <dt>IP</dt>
              <dd dir="ltr" className={styles.mono}>
                {found.session.ip ?? '—'}
              </dd>
              <dt>دستگاه</dt>
              <dd>{describeAgent(found.session.userAgent)}</dd>
              <dt>وضعیت</dt>
              <dd>{state(found.session)}</dd>
            </dl>
            <Button size="sm" variant="ghost" onClick={() => setOpen(found.account.user.id)}>
              همهٔ پخش‌های این حساب
            </Button>
          </div>
        )}
      </section>

      <section className={a.box} aria-labelledby="sus-t">
        <div className={a.boxHead}>
          <h2 id="sus-t">حساب‌های مشکوک به اشتراک‌گذاری</h2>
          <div className={a.tabs} role="group" aria-label="بازهٔ زمانی">
            <button type="button" aria-pressed={hours === 24} onClick={() => setHours(24)}>
              ۲۴ ساعت
            </button>
            <button type="button" aria-pressed={hours === 168} onClick={() => setHours(168)}>
              ۷ روز
            </button>
          </div>
        </div>
        {!sus ? (
          <Loading />
        ) : (
          <>
            <p className={a.small}>
              فقط پخش درس‌های پولی دانشجوها حساب می‌شه. مشکوک یعنی حداقل {faDigits(sus.thresholds.networks)} شبکهٔ اینترنت جدا، {faDigits(sus.thresholds.ips)} IP،{' '}
              {faDigits(sus.thresholds.devices)} مرورگر یا دستگاه، یا {faDigits(sus.thresholds.replaced)} بار گرفتن پخش از دستگاه دیگه. یه نفر بین خونه، دانشگاه و اینترنت گوشی
              جابه‌جا می‌شه؛ قبل از بستن، جزئیات رو ببین.
            </p>
            {sus.items.length === 0 ? (
              <p className={a.small}>حساب مشکوکی نیست.</p>
            ) : (
              <div className={a.tableWrap}>
                <table className={a.table}>
                  <thead>
                    <tr>
                      <th scope="col">حساب</th>
                      <th scope="col">شبکه</th>
                      <th scope="col">IP</th>
                      <th scope="col">دستگاه</th>
                      <th scope="col">جابه‌جایی</th>
                      <th scope="col">پخش</th>
                      <th scope="col">آخرین فعالیت</th>
                      <th scope="col">
                        <span className="sr-only">کارها</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sus.items.map((r) => (
                      <tr key={r.user.id}>
                        <td className={a.nowrap}>
                          {r.user.name || '—'}
                          {r.user.phone && (
                            <small className={styles.target} dir="ltr">
                              {faDigits(r.user.phone)}
                            </small>
                          )}
                          {r.blocked && <Pill tone="danger">بسته</Pill>}
                        </td>
                        {(['networks', 'ips', 'devices', 'replaced'] as const).map((k) => (
                          <td key={k} className={r.reasons.includes(k) ? styles.hot : undefined} title={r.reasons.includes(k) ? REASON[k] : undefined}>
                            {faDigits(r[k])}
                          </td>
                        ))}
                        <td>{faDigits(r.sessions)}</td>
                        <td className={a.nowrap}>{formatDateTime(r.lastSeenAt)}</td>
                        <td>
                          <Button size="sm" variant="ghost" onClick={() => setOpen(r.user.id)}>
                            جزئیات
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <section className={a.box} aria-labelledby="blk-t">
        <div className={a.boxHead}>
          <h2 id="blk-t">حساب‌های بسته‌شده</h2>
        </div>
        {!blocks ? (
          <Loading />
        ) : blocks.length === 0 ? (
          <p className={a.small}>دسترسی هیچ حسابی بسته نیست.</p>
        ) : (
          <ul className={styles.list}>
            {blocks.map((b) => (
              <li key={b.user.id}>
                <button type="button" className={styles.linkBtn} onClick={() => setOpen(b.user.id)}>
                  {b.user.name || faDigits(b.user.phone)}
                </button>
                <small>
                  {b.reason} · {formatDateTime(b.createdAt)}
                  {b.by ? ` · ${b.by}` : ''}
                </small>
                <span />
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && <AccountDialog userId={open} canManage={canManage} onClose={() => setOpen(null)} onChanged={() => void reload()} />}
    </>
  );
}

function AccountDialog({ userId, canManage, onClose, onChanged }: { userId: string; canManage: boolean; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const q = useApi<Account>(`/admin/playback/users/${userId}`);
  const [busy, setBusy] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const acc = q.data;

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setErr(null);
    try {
      toast.ok(await fn());
      setBlocking(false);
      await q.reload();
      onChanged();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const revoke = () =>
    act(async () => {
      const r = await api<{ ended: number }>(`/admin/playback/users/${userId}/revoke`, { method: 'POST' });
      return r.ended ? `${faDigits(r.ended)} پخش باز قطع شد` : 'پخش بازی نداشت';
    });
  const block = () => {
    if (reason.trim().length < 3) return setErr('دلیل رو بنویس (برای پیگیری بعدی لازمه)');
    return act(async () => {
      await api(`/admin/playback/users/${userId}/block`, { method: 'PUT', json: { reason: reason.trim() } });
      return 'دسترسی ویدیوی این حساب بسته شد';
    });
  };
  const unblock = () =>
    act(async () => {
      await api(`/admin/playback/users/${userId}/block`, { method: 'DELETE' });
      return 'دسترسی ویدیوی این حساب باز شد';
    });

  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={busy}
      title={acc ? `پخش‌های ${acc.user.name || acc.user.phone}` : 'پخش‌های حساب'}
      footer={
        canManage && acc ? (
          blocking ? (
            <>
              <Button variant="danger" onClick={() => void block()} loading={busy}>
                بستن دسترسی
              </Button>
              <Button variant="secondary" onClick={() => setBlocking(false)} disabled={busy}>
                انصراف
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => void revoke()} loading={busy}>
                قطع پخش‌های باز
              </Button>
              {acc.block ? (
                <Button variant="secondary" onClick={() => void unblock()} disabled={busy}>
                  باز کردن دسترسی
                </Button>
              ) : (
                <Button variant="danger" onClick={() => setBlocking(true)} disabled={busy}>
                  بستن دسترسی…
                </Button>
              )}
            </>
          )
        ) : (
          <Button variant="secondary" onClick={onClose}>
            بستن
          </Button>
        )
      }
    >
      {q.failed ? (
        <Failed text={q.failed} retry={q.reload} />
      ) : !acc ? (
        <Loading />
      ) : (
        <>
          <p className={a.small}>
            <span dir="ltr">{faDigits(acc.user.phone)}</span>
            {acc.user.email && (
              <>
                {' · '}
                <span dir="ltr">{acc.user.email}</span>
              </>
            )}
          </p>
          {acc.block && (
            <p className={styles.blocked} role="status">
              <Icon name="lock" size={15} /> دسترسی بسته‌ست: {acc.block.reason} ({formatDateTime(acc.block.createdAt)}
              {acc.block.by ? `، ${acc.block.by}` : ''})
            </p>
          )}
          <p className={a.small}>
            ۲۴ ساعت گذشته: {faDigits(acc.last24h.sessions)} پخش، {faDigits(acc.last24h.networks)} شبکه، {faDigits(acc.last24h.ips)} IP، {faDigits(acc.last24h.devices)} دستگاه،{' '}
            {faDigits(acc.last24h.replaced)} جابه‌جایی.
          </p>
          {blocking && (
            <Field label="دلیل بستن" hint="فقط مدیرها می‌بینن؛ دانشجو پیام کلی می‌گیره. پخش‌های باز همین الان قطع می‌شن.">
              {({ id, describedBy }) => (
                <Textarea id={id} rows={2} maxLength={300} value={reason} aria-describedby={describedBy} onChange={(e) => (setReason(e.target.value), setErr(null))} />
              )}
            </Field>
          )}
          <FormError>{err}</FormError>
          {acc.recent.length === 0 ? (
            <p className={a.small}>پخشی ثبت نشده.</p>
          ) : (
            <div className={a.tableWrap}>
              <table className={a.table}>
                <thead>
                  <tr>
                    <th scope="col">کد</th>
                    <th scope="col">درس</th>
                    <th scope="col">شروع</th>
                    <th scope="col">IP</th>
                    <th scope="col">دستگاه</th>
                    <th scope="col">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {acc.recent.map((s) => (
                    <tr key={s.code}>
                      <td dir="ltr" className={styles.mono}>
                        {s.code}
                      </td>
                      <td>
                        {s.lesson.titleFa}
                        <small className={styles.target}>
                          {s.course.titleFa}
                          {!s.limited && ' · بدون محدودیت'}
                        </small>
                      </td>
                      <td className={a.nowrap}>{formatDateTime(s.startedAt)}</td>
                      <td dir="ltr" className={styles.mono}>
                        {s.ip ?? '—'}
                      </td>
                      <td className={styles.agent}>{describeAgent(s.userAgent)}</td>
                      <td>{state(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
