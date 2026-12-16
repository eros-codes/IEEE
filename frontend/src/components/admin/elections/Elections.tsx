'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { PHASE, type AdminCandidate, type AdminElection, type ElectionResults } from '@/lib/admin-content';
import { ApiError, api, errorText } from '@/lib/api';
import { dateRange, faDigits, formatDateTime } from '@/lib/fa';
import { Button, ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { Checkbox, FormError } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { Crud, CrudForm, type CrudConfig, type Row } from '../crud/Crud';
import c from '../crud/Crud.module.css';
import styles from './Elections.module.css';
import { ElectionsSiteSwitch, VoterRules } from './VoterRules';
import { useNow } from '@/lib/hooks';
import { useApi, useAdopt } from '@/lib/query';

const SETTINGS: CrudConfig = {
  list: '/admin/elections',
  create: '/admin/elections',
  item: (id) => `/admin/elections/${id}`,
  updateMethod: 'PUT',
  noun: 'انتخابات',
  empty: '',
  defaults: { seats: '5', maxChoices: '5', membersOnly: true },
  mapBody: (b) => {
    const { slug, ...rest } = b;
    return slug ? b : rest;
  },
  check: (b) => {
    const t = (k: string) => (b[k] ? Date.parse(b[k] as string) : null);
    if ((b.maxChoices as number) > (b.seats as number)) return 'تعداد انتخاب هر نفر نباید از تعداد کرسی‌ها بیشتر باشه';
    if ((b.seats as number) < 1 || (b.maxChoices as number) < 1) return 'کرسی‌ها و تعداد انتخاب حداقل یکی';
    if (t('votingEndsAt')! <= t('votingStartsAt')!) return 'پایان رأی‌گیری باید بعد از شروعش باشه';
    if (t('candidacyOpensAt') && t('candidacyClosesAt') && t('candidacyClosesAt')! <= t('candidacyOpensAt')!) return 'پایان ثبت‌نام نامزدها باید بعد از شروعش باشه';
    if (t('candidacyClosesAt') && t('candidacyClosesAt')! > t('votingStartsAt')!) return 'ثبت‌نام نامزدها باید قبل از شروع رأی‌گیری تموم بشه';
    return null;
  },
  columns: [],
  fields: [
    { key: 'titleFa', label: 'عنوان', type: 'text', required: true, max: 300, wide: true, hint: 'مثلاً «انتخابات شورای مرکزی دورهٔ ششم»' },
    { key: 'termNumber', label: 'دوره', type: 'number' },
    { key: 'seats', label: 'تعداد کرسی', type: 'number', required: true },
    { key: 'maxChoices', label: 'حداکثر انتخاب هر رأی‌دهنده', type: 'number', required: true },
    {
      key: 'membersOnly',
      label: 'فقط اعضای تأییدشده نامزد می‌شن و رأی می‌دن',
      type: 'switch',
      hint: 'دانشکده، رشته و سال ورود رأی‌دهنده‌ها از بخش «چه کسانی رأی می‌دهند» تنظیم می‌شه',
    },
    { key: 'candidacyOpensAt', label: 'شروع ثبت‌نام نامزدها', type: 'datetime', hint: 'خالی = نامزدها رو خودت اضافه می‌کنی' },
    { key: 'candidacyClosesAt', label: 'پایان ثبت‌نام نامزدها', type: 'datetime' },
    { key: 'votingStartsAt', label: 'شروع رأی‌گیری', type: 'datetime', required: true },
    { key: 'votingEndsAt', label: 'پایان رأی‌گیری', type: 'datetime', required: true },
    { key: 'descriptionFa', label: 'توضیحات و قوانین', type: 'textarea', max: 10000 },
    { key: 'slug', label: 'نامک (slug)', type: 'text', ltr: true, max: 120, hint: 'خالی بذاری از عنوان ساخته می‌شه' },
    { key: 'titleEn', label: 'Title', type: 'text', en: true, max: 300, wide: true },
    { key: 'descriptionEn', label: 'Description', type: 'textarea', en: true, max: 10000 },
  ],
};

/** «انتخابات»: every election, newest first. */
export function ElectionsList() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const { data: rows, failed, reload: load } = useApi<AdminElection[]>('/admin/elections');
  return (
    <>
      <AdminHead title="انتخابات" crumbs={[{ label: 'انتخابات' }]}>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} />
          انتخابات جدید
        </Button>
      </AdminHead>
      <div className={a.page}>
        <ElectionsSiteSwitch />
        {failed ? (
          <Failed text={failed} retry={load} />
        ) : !rows ? (
          <Loading />
        ) : rows.length === 0 ? (
          <div className={a.empty}>
            <Icon name="vote" size={28} />
            <p>هنوز انتخاباتی تعریف نشده.</p>
          </div>
        ) : (
          <div className={a.tableWrap}>
            <table className={a.table}>
              <caption className="sr-only">انتخابات</caption>
              <thead>
                <tr>
                  <th scope="col">عنوان</th>
                  <th scope="col">رأی‌گیری</th>
                  <th scope="col">کرسی</th>
                  <th scope="col">نامزد</th>
                  <th scope="col">رأی‌دهنده</th>
                  <th scope="col">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const [label, tone] = PHASE[e.phase];
                  return (
                    <tr key={e.id}>
                      <th scope="row">
                        <Link href={`/admin/elections/${e.id}`} className={styles.title}>
                          {e.titleFa}
                        </Link>
                      </th>
                      <td className={a.nowrap}>{dateRange(e.votingStartsAt, e.votingEndsAt)}</td>
                      <td className={a.num}>{faDigits(e.seats)}</td>
                      <td className={a.num}>{faDigits(e._count?.electionCandidates ?? 0)}</td>
                      <td className={a.num}>{faDigits(e._count?.electionVoters ?? 0)}</td>
                      <td>
                        <Pill tone={tone}>{label}</Pill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {creating && <CrudForm config={SETTINGS} row={null} onClose={() => setCreating(false)} onSaved={async (saved) => router.push(`/admin/elections/${saved.id}`)} />}
    </>
  );
}

const STEPS = ['تنظیمات', 'ثبت‌نام نامزدها', 'رأی‌گیری', 'شمارش و اعلام نتایج'] as const;
const stepOf = (p: AdminElection['phase']) => (p === 'draft' ? 0 : p === 'upcoming' || p === 'candidacy' ? 1 : p === 'voting' ? 2 : 3);
const LIVE = ['voting', 'closed', 'published'];

/** One election: where it is, its settings, the candidates, and at the end the count and publishing. */
export function ElectionPage({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'open' | 'close' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [candKey, setCandKey] = useState(0);
  const {
    data: e,
    failed,
    reload: load,
  } = useApi<AdminElection>(`/admin/elections/${id}`, { why: (err) => (err instanceof ApiError && err.status === 404 ? 'این انتخابات پیدا نشد.' : null) });
  const clock = useNow(30_000);
  // the phase follows the clock: refresh the turnout while voting runs
  useEffect(() => {
    if (e?.phase !== 'voting') return;
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [e?.phase, load]);

  const act = async (what: 'open' | 'close' | 'delete') => {
    setBusy(true);
    try {
      if (what === 'delete') {
        await api(`/admin/elections/${id}`, { method: 'DELETE' });
        toast.ok('انتخابات حذف شد');
        router.replace('/admin/elections');
        return;
      }
      await api(`/admin/elections/${id}/${what}`, { method: 'POST' });
      toast.ok(what === 'open' ? 'انتخابات روی سایت باز شد' : 'رأی‌گیری بسته شد؛ حالا می‌تونی نتیجه رو ببینی');
      setConfirm(null);
      await load();
      setCandKey((k) => k + 1);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <Failed text={failed} retry={load} />;
  if (!e) return <Loading />;
  const [label, tone] = PHASE[e.phase];
  const step = stepOf(e.phase);
  const now = clock ?? 0; // null only while hydrating, and this page shows <Loading /> until its data arrives
  const cands = e.candidates ?? {};
  const turnout = e.eligible ? Math.round(((e.voters ?? 0) * 1000) / e.eligible) / 10 : null;
  const live = LIVE.includes(e.phase);
  const sub = [
    e.phase === 'draft' ? 'هنوز روی سایت نیست' : 'انجام شد',
    e.candidacyOpensAt ? `${faDigits(cands.approved ?? 0)} تأیید، ${faDigits(cands.pending ?? 0)} در انتظار، ${faDigits(cands.rejected ?? 0)} رد` : 'نامزدها دستی اضافه می‌شن',
    e.phase === 'voting'
      ? `باز تا ${formatDateTime(e.votingEndsAt)}`
      : Date.parse(e.votingStartsAt) > now
        ? `از ${formatDateTime(e.votingStartsAt)}`
        : `تا ${formatDateTime(e.votingEndsAt)}`,
    e.phase === 'published' ? `اعلام شد ${formatDateTime(e.resultsPublishedAt!)}` : 'بعد از پایان رأی‌گیری',
  ];

  return (
    <>
      <AdminHead title={e.titleFa} crumbs={[{ href: '/admin/elections', label: 'انتخابات' }, { label: e.titleFa }]}>
        {e.phase !== 'draft' && (
          <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}`} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ عمومی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        {e.siteEnabled === false && (
          <p className={a.note} role="status">
            نمایش انتخابات روی سایت خاموشه؛ این انتخابات تا وقتی از <Link href="/admin/elections">صفحهٔ انتخابات</Link> روشنش نکنی، برای هیچ‌کس دیده نمی‌شه.
          </p>
        )}
        <section className={a.box} aria-labelledby="steps-t">
          <div className={a.boxHead}>
            <h2 id="steps-t">{e.titleFa}</h2>
            <Pill tone={tone}>{label}</Pill>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s} data-state={i < step || e.phase === 'published' ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
                <strong>{s}</strong>
                <small>{sub[i]}</small>
              </li>
            ))}
          </ol>
        </section>

        <div className={styles.top}>
          {live && (
            <section className={`${a.box} ${styles.turnout}`} aria-labelledby="turn-t">
              <h2 id="turn-t">مشارکت{e.phase === 'voting' ? ' زنده' : ''}</h2>
              <p className={styles.big}>
                {faDigits(e.voters ?? 0)}
                {e.eligible !== null && e.eligible !== undefined ? <small> از {faDigits(e.eligible)}</small> : null}
              </p>
              <p className={a.small}>{e.membersOnly ? 'عضو تأییدشده رأی داده‌اند' : 'نفر رأی داده‌اند'}</p>
              {turnout !== null && (
                <span className={styles.bar} role="img" aria-label={`مشارکت ${faDigits(turnout)} درصد`}>
                  <span style={{ width: `${Math.min(100, turnout)}%` }} />
                </span>
              )}
              {turnout !== null && <p className={styles.pct}>{faDigits(turnout)}٪</p>}
              {e.phase === 'voting' && <p className={a.small}>تا پایان رأی‌گیری تعداد رأی هر نامزد برای هیچ‌کس، حتی ادمین‌ها، نمایش داده نمی‌شه.</p>}
            </section>
          )}

          <section className={a.box} aria-labelledby="set-t">
            <div className={a.boxHead}>
              <h2 id="set-t">تنظیمات</h2>
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)} disabled={e.phase === 'published'}>
                <Icon name={e.phase === 'voting' ? 'clock' : 'edit'} size={15} />
                {e.phase === 'voting' ? 'تمدید رأی‌گیری' : live ? 'ویرایش متن‌ها' : 'ویرایش'}
              </Button>
            </div>
            <dl className={a.dl}>
              <div>
                <dt>تعداد کرسی</dt>
                <dd>{faDigits(e.seats)}</dd>
              </div>
              <div>
                <dt>حداکثر انتخاب</dt>
                <dd>{faDigits(e.maxChoices)} نفر</dd>
              </div>
              {e.candidacyOpensAt && (
                <div>
                  <dt>ثبت‌نام نامزدها</dt>
                  <dd>{e.candidacyClosesAt ? dateRange(e.candidacyOpensAt, e.candidacyClosesAt) : `از ${formatDateTime(e.candidacyOpensAt)}`}</dd>
                </div>
              )}
              <div>
                <dt>شروع رأی‌گیری</dt>
                <dd>{formatDateTime(e.votingStartsAt)}</dd>
              </div>
              <div>
                <dt>پایان رأی‌گیری</dt>
                <dd>{formatDateTime(e.votingEndsAt)}</dd>
              </div>
            </dl>
            <div className={styles.acts}>
              {e.phase === 'draft' && (
                <>
                  <Button onClick={() => setConfirm('open')}>
                    <Icon name="check" size={16} />
                    باز کردن روی سایت
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm('delete')}>
                    <Icon name="trash" size={15} />
                    حذف
                  </Button>
                </>
              )}
              {e.phase === 'voting' && (
                <Button variant="danger" onClick={() => setConfirm('close')}>
                  پایان زودهنگام رأی‌گیری
                </Button>
              )}
            </div>
            {e.phase === 'draft' && <p className={a.small}>تا باز نکنی روی سایت دیده نمی‌شه؛ بعد از باز شدن، مرحله‌ها با ساعت جلو می‌رن.</p>}
          </section>
        </div>

        <VoterRules
          key={`${e.phase}-${String(e.voterFacultyIds)}-${String(e.voterMajorIds)}-${e.voterEntryYearMin}-${e.voterEntryYearMax}-${e.membersOnly}`}
          e={e}
          onSaved={load}
        />

        {(e.phase === 'closed' || e.phase === 'published') && <Results key={e.phase} election={e} onPublished={load} />}

        <Candidates key={candKey} election={e} onChanged={load} />
      </div>

      {editing && (
        <CrudForm
          config={SETTINGS}
          row={e as unknown as Row}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await load();
          }}
        />
      )}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        busy={busy}
        title={confirm === 'open' ? 'باز کردن انتخابات' : confirm === 'close' ? 'پایان رأی‌گیری' : 'حذف انتخابات'}
        footer={
          <>
            <Button variant={confirm === 'open' ? 'primary' : 'danger'} onClick={() => confirm && void act(confirm)} loading={busy}>
              {confirm === 'open' ? 'باز شود' : confirm === 'close' ? 'همین حالا بسته شود' : 'حذف شود'}
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>
          {confirm === 'open'
            ? 'انتخابات روی سایت نمایش داده می‌شه و ثبت‌نام نامزدها و رأی‌گیری طبق زمان‌های تنظیم‌شده انجام می‌شه. بعد از شروع رأی‌گیری قوانین (کرسی‌ها، تعداد انتخاب و زمان شروع) دیگه عوض نمی‌شن.'
            : confirm === 'close'
              ? `رأی‌گیری همین حالا بسته می‌شه و دیگه کسی نمی‌تونه رأی بده. تا الان ${faDigits(e.voters ?? 0)} نفر رأی داده‌اند. این کار برنمی‌گرده.`
              : 'این پیش‌نویس و نامزدهایی که دستی اضافه کردی حذف می‌شن.'}
        </p>
      </Modal>
    </>
  );
}

const CAND_STATUS: Record<AdminCandidate['status'], [string, 'ok' | 'copper' | 'danger']> = {
  approved: ['تأییدشده', 'ok'],
  pending: ['در انتظار بررسی', 'copper'],
  rejected: ['ردشده', 'danger'],
};

function Candidates({ election, onChanged }: { election: AdminElection; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const [view, setView] = useState<AdminCandidate | null>(null);
  const frozen = LIVE.includes(election.phase);
  const review = async (r: Row, status: 'approved' | 'rejected', reload: () => Promise<void>) => {
    try {
      await api(`/admin/candidates/${r.id}/review`, { method: 'POST', json: { status } });
      toast.ok(status === 'approved' ? `${r.fullNameFa as string} تأیید شد` : `${r.fullNameFa as string} رد شد`);
      await reload();
      await onChanged();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const config: CrudConfig = {
    list: `/admin/elections/${election.id}/candidates`,
    create: `/admin/elections/${election.id}/candidates`,
    item: (cid) => `/admin/candidates/${cid}`,
    updateMethod: 'PUT',
    noun: 'نامزد',
    empty: election.candidacyOpensAt ? 'هنوز کسی نامزد نشده. اعضا در زمان ثبت‌نام از صفحهٔ انتخابات نامزد می‌شن؛ می‌تونی دستی هم اضافه کنی.' : 'هنوز نامزدی اضافه نکردی.',
    locked: frozen ? 'بعد از شروع رأی‌گیری فهرست نامزدها ثابته' : null,
    onChanged: () => void onChanged(),
    rowActions: (r, reload) => (
      <>
        <button type="button" className={a.iconBtn} aria-label={`برنامه‌های ${r.fullNameFa as string}`} title="برنامه‌ها" onClick={() => setView(r as unknown as AdminCandidate)}>
          <Icon name="eye" size={15} />
        </button>
        {!frozen && r.status !== 'approved' && (
          <button type="button" className={`${a.iconBtn} ${a.ok}`} aria-label={`تأیید ${r.fullNameFa as string}`} title="تأیید" onClick={() => void review(r, 'approved', reload)}>
            <Icon name="check" size={15} />
          </button>
        )}
        {!frozen && r.status !== 'rejected' && (
          <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`رد ${r.fullNameFa as string}`} title="رد" onClick={() => void review(r, 'rejected', reload)}>
            <Icon name="x" size={15} />
          </button>
        )}
      </>
    ),
    columns: [
      {
        label: 'نامزد',
        render: (r) => (
          <span className={a.person}>
            <Cover src={(r.photoUrl as string | null) ?? null} className={c.thumb} label="" />
            <strong>{r.fullNameFa as string}</strong>
            {r.isElected ? <Pill tone="ok">منتخب</Pill> : null}
          </span>
        ),
      },
      { label: 'رشته، ورودی', render: (r) => [r.major, r.entryYear ? faDigits(r.entryYear as number) : null].filter(Boolean).join('، ') || '—', className: a.nowrap },
      {
        label: 'حساب',
        className: a.nowrap,
        render: (r) => {
          const u = r.user as AdminCandidate['user'];
          if (!u) return <span className={a.small}>دستی</span>;
          return (
            <span>
              <span dir="ltr">{faDigits(u.phone)}</span>
              {election.membersOnly && u.membership?.status !== 'approved' ? <small className={styles.warn}>، عضو تأییدشده نیست</small> : null}
            </span>
          );
        },
      },
      {
        label: 'وضعیت',
        render: (r) => {
          const [l, t] = CAND_STATUS[r.status as AdminCandidate['status']];
          return <Pill tone={t}>{l}</Pill>;
        },
      },
      { label: 'رأی', render: () => (election.phase === 'published' || election.phase === 'closed' ? 'در جدول نتایج' : 'مخفی تا پایان'), className: a.nowrap },
    ],
    fields: [
      { key: 'fullNameFa', label: 'نام و نام خانوادگی', type: 'text', required: true, max: 200 },
      { key: 'major', label: 'رشته', type: 'text', max: 150 },
      { key: 'entryYear', label: 'سال ورود', type: 'number', hint: 'مثلاً ۱۴۰۲' },
      { key: 'sortOrder', label: 'ترتیب نمایش', type: 'number', hint: 'کمتر = بالاتر؛ پیش‌فرض ۰' },
      { key: 'photoUrl', label: 'عکس', type: 'image' },
      { key: 'statementFa', label: 'برنامه‌ها', type: 'textarea', max: 10000 },
      { key: 'fullNameEn', label: 'Full name', type: 'text', en: true, max: 200 },
      { key: 'statementEn', label: 'Plans', type: 'textarea', en: true, max: 10000 },
    ],
    check: (b) => (b.entryYear !== null && ((b.entryYear as number) < 1360 || (b.entryYear as number) > 1500) ? 'سال ورود باید شمسی باشه (مثل ۱۴۰۲)' : null),
    mapBody: (b) => ({ ...b, sortOrder: b.sortOrder ?? 0 }),
  };
  return (
    <>
      <Crud config={config} title={<h2>نامزدها</h2>} />
      <Modal
        open={!!view}
        onClose={() => setView(null)}
        title={view?.fullNameFa ?? ''}
        footer={
          <Button variant="secondary" onClick={() => setView(null)}>
            بستن
          </Button>
        }
      >
        {view && (
          <div className={styles.statement}>
            {view.photoUrl && <Cover src={view.photoUrl} className={styles.photo} label="" />}
            <p className={a.small}>{[view.major, view.entryYear ? `ورودی ${faDigits(view.entryYear)}` : null].filter(Boolean).join('، ')}</p>
            {view.statementFa ? <p className={styles.pre}>{view.statementFa}</p> : <p className={a.small}>برنامه‌ای ننوشته.</p>}
          </div>
        )}
      </Modal>
    </>
  );
}

function Results({ election, onPublished }: { election: AdminElection; onPublished: () => Promise<void> }) {
  const toast = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // the parent remounts this per phase, so the ticks are taken again after publishing
  const { data: r, failed, reload: load } = useApi<ElectionResults>(`/admin/elections/${election.id}/results`, { manual: true });
  // a tie is decided by hand: nobody is ticked until the admin picks
  useAdopt(r, (res) => setPicked(new Set(election.phase === 'published' ? res.rows.filter((x) => x.isElected).map((x) => x.id) : res.tieAtLastSeat ? [] : res.provisional)));
  if (failed) return <Failed text={failed} retry={load} />;
  if (!r) return <Loading />;
  const published = election.phase === 'published';
  const cut = r.rows[r.seats - 1]?.votes;
  const tied = (votes: number) => r.tieAtLastSeat && votes === cut;
  const publish = async () => {
    if (r.tieAtLastSeat && picked.size !== r.seats) return setErr(`دقیقاً ${faDigits(r.seats)} نفر رو انتخاب کن`);
    setBusy(true);
    setErr(null);
    try {
      await api(`/admin/elections/${election.id}/publish`, { method: 'POST', json: r.tieAtLastSeat ? { electedIds: [...picked] } : {} });
      toast.ok('نتایج اعلام شد');
      setConfirm(false);
      await onPublished();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const total = r.rows.reduce((s, x) => s + x.votes, 0);
  return (
    <section className={a.box} aria-labelledby="res-t">
      <div className={a.boxHead}>
        <h2 id="res-t">{published ? 'نتایج اعلام‌شده' : 'نتیجهٔ شمارش'}</h2>
        {!published && (
          <Button size="sm" onClick={() => (setErr(null), setConfirm(true))}>
            <Icon name="send" size={15} />
            اعلام نتایج روی سایت
          </Button>
        )}
      </div>
      <p className={a.small}>
        {faDigits(r.voters)} نفر رأی دادند{r.turnoutPercent !== null ? ` (مشارکت ${faDigits(r.turnoutPercent)}٪)` : ''}، {faDigits(total)} رأی به {faDigits(r.rows.length)} نامزد
        تأییدشده، {faDigits(r.seats)} کرسی
      </p>
      {r.tieAtLastSeat && !published && (
        <div className={a.note} role="status">
          <Icon name="alert" size={18} />
          <span>برای کرسی آخر تساوی هست. بعد از قرعه یا هر روشی که آیین‌نامه می‌گه، {faDigits(r.seats)} منتخب رو با تیک مشخص کن.</span>
        </div>
      )}
      <div className={a.tableWrap}>
        <table className={a.table}>
          <thead>
            <tr>
              <th scope="col">رتبه</th>
              <th scope="col">نامزد</th>
              <th scope="col">رأی</th>
              <th scope="col">سهم</th>
              <th scope="col">{published ? 'نتیجه' : r.tieAtLastSeat ? 'منتخب' : 'نتیجهٔ موقت'}</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x, i) => (
              <tr key={x.id} className={tied(x.votes) ? styles.tie : undefined}>
                <td className={a.num}>{faDigits(i + 1)}</td>
                <th scope="row">
                  <span className={a.person}>
                    <Cover src={x.photoUrl} className={c.thumb} label="" />
                    {x.fullNameFa}
                  </span>
                </th>
                <td className={a.num}>{faDigits(x.votes)}</td>
                <td className={a.num}>
                  <span className={styles.share}>
                    <span style={{ width: `${total ? (x.votes * 100) / total : 0}%` }} />
                  </span>
                </td>
                <td>
                  {published ? (
                    x.isElected ? (
                      <Pill tone="ok">منتخب</Pill>
                    ) : (
                      '—'
                    )
                  ) : r.tieAtLastSeat ? (
                    <Checkbox checked={picked.has(x.id)} onChange={(v) => setPicked((s) => (v ? new Set([...s, x.id]) : new Set([...s].filter((y) => y !== x.id))))}>
                      <span className="sr-only">منتخب: {x.fullNameFa}</span>
                    </Checkbox>
                  ) : r.provisional.includes(x.id) ? (
                    <Pill tone="brand">راه می‌یابد</Pill>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        busy={busy}
        title="اعلام نتایج"
        footer={
          <>
            <Button onClick={() => void publish()} loading={busy}>
              اعلام شود
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>تعداد رأی همهٔ نامزدها و منتخبان روی صفحهٔ انتخابات نمایش داده می‌شه. این کار برنمی‌گرده.</p>
        <ul className={styles.winners}>
          {r.rows
            .filter((x) => (r.tieAtLastSeat ? picked.has(x.id) : r.provisional.includes(x.id)))
            .map((x) => (
              <li key={x.id}>{x.fullNameFa}</li>
            ))}
        </ul>
        <FormError>{err}</FormError>
      </Modal>
    </section>
  );
}
