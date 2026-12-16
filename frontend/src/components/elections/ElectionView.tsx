'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import type { Candidate, ElectionDetail } from '@/lib/content-types';
import { PHASE_LABEL, electionHref, nextMilestone } from '@/lib/elections';
import { dateRange, faDigits, untilText } from '@/lib/fa';
import { useNow } from '@/lib/hooks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, FormError, Textarea } from '@/components/ui/Form';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Breadcrumb } from '@/components/site/PageIntro';
import styles from './ElectionView.module.css';
import { useApi } from '@/lib/query';

/** The election page: rules, candidates, and what this visitor can do now (vote, run, or see the result). */
export function ElectionView({ initial }: { initial: ElectionDetail }) {
  const { status } = useAuth();
  const now = useNow(30_000);

  // the page is cached HTML; this visitor's part (can I vote, have I) is read again once the session is known.
  // A failure keeps the cached copy.
  const live = useApi<ElectionDetail>(status !== 'loading' ? `/elections/${encodeURIComponent(initial.slug)}` : null);
  const e = live.data ?? initial;
  const loaded = !!live.data || !!live.failed;
  const reload = live.reload;

  // a phase boundary passed while the page was open: read it again
  const milestone = nextMilestone(e);
  useEffect(() => {
    if (!milestone || now === null) return;
    if (new Date(milestone.at).getTime() <= now) void reload();
  }, [milestone, now, reload]);

  const left = milestone && now !== null ? untilText(milestone.at, now) : null;
  const who = voterText(e);
  const rules: { icon: IconName; title: string; text: string }[] = [
    e.membersOnly
      ? { icon: 'users', title: 'فقط اعضای تأییدشده', text: `اعضایی که عضویتشون فعال شده می‌تونن رأی بدن${who ? `؛ ${who}` : ''}.` }
      : { icon: 'users', title: 'همهٔ کاربرها', text: `هر کسی که توی سایت حساب داره می‌تونه رأی بده${who ? `؛ ${who}` : ''}.` },
    {
      icon: 'check',
      title: `تا ${faDigits(e.maxChoices)} نفر`,
      text: `از بین نامزدها حداکثر ${faDigits(e.maxChoices)} نفر رو انتخاب کن؛ ${faDigits(e.seats)} نفر با بیشترین رأی شورا می‌شن.`,
    },
    { icon: 'shield', title: 'رأی مخفی', text: 'رأی‌ها جدا از اسم رأی‌دهنده ذخیره می‌شه؛ هیچ‌کس نمی‌فهمه به کی رأی دادی.' },
  ];

  return (
    <>
      <div className={styles.intro}>
        <div className="wrap">
          <Breadcrumb items={[{ href: '/elections', label: 'انتخابات' }, { label: e.titleFa }]} />
          <h1>{e.titleFa}</h1>
          {e.descriptionFa && <p className={styles.lead}>{e.descriptionFa}</p>}
          <div className={styles.status}>
            <span className={`${styles.phase} ${styles[e.phase]}`}>
              <i aria-hidden="true" />
              {PHASE_LABEL[e.phase]}
            </span>
            {left && (
              <span className={styles.left}>
                {milestone!.label}: {left}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={`wrap ${styles.page}`}>
        <ul className={styles.rules}>
          {rules.map((r) => (
            <li key={r.title}>
              <Icon name={r.icon} size={22} />
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </li>
          ))}
        </ul>

        <dl className={styles.dates}>
          {e.candidacyOpensAt && e.candidacyClosesAt && (
            <div>
              <dt>ثبت‌نام نامزدها</dt>
              <dd>{dateRange(e.candidacyOpensAt, e.candidacyClosesAt)}</dd>
            </div>
          )}
          <div>
            <dt>رأی‌گیری</dt>
            <dd>{dateRange(e.votingStartsAt, e.votingEndsAt)}</dd>
          </div>
        </dl>

        {e.phase === 'published' && e.results ? (
          <Results e={e} />
        ) : e.phase === 'voting' ? (
          <Voting e={e} loaded={loaded} onDone={reload} />
        ) : (
          <>
            {e.phase === 'closed' && (
              <Notice icon="clock" title="رأی‌گیری تموم شد">
                رأی‌ها شمرده می‌شن و نتیجه به‌زودی همین‌جا اعلام می‌شه.
              </Notice>
            )}
            {e.phase === 'candidacy' && <Candidacy e={e} loaded={loaded} onDone={reload} />}
            {e.phase === 'upcoming' && (
              <Notice icon="calendar" title="هنوز شروع نشده">
                {e.candidacyOpensAt ? 'ثبت‌نام نامزدها از تاریخ بالا شروع می‌شه.' : 'رأی‌گیری از تاریخ بالا شروع می‌شه.'}
              </Notice>
            )}
            <CandidateList list={e.candidates ?? []} />
          </>
        )}
      </div>
    </>
  );
}

function Notice({ icon, title, children, tone, action }: { icon: IconName; title: string; children: React.ReactNode; tone?: 'ok' | 'warn'; action?: React.ReactNode }) {
  return (
    <div className={`${styles.notice} ${tone ? styles[tone] : ''}`} role="status">
      <Icon name={icon} size={22} />
      <div>
        <h2 className={styles.noticeTitle}>{title}</h2>
        <p>{children}</p>
        {action && <div className={styles.noticeAction}>{action}</div>}
      </div>
    </div>
  );
}

/** Who may vote besides membership, in one phrase ('' = no other rule). */
function voterText(e: ElectionDetail) {
  const v = e.voters;
  if (!v) return '';
  const parts = [
    v.faculties.length ? `دانشجوهای دانشکدهٔ ${v.faculties.map((f) => f.nameFa).join(' و ')}` : '',
    v.majors.length ? `رشتهٔ ${v.majors.map((m) => m.nameFa).join('، ')}` : '',
    v.entryYearMin && v.entryYearMax
      ? `ورودی‌های ${faDigits(v.entryYearMin)} تا ${faDigits(v.entryYearMax)}`
      : v.entryYearMin
        ? `ورودی‌های ${faDigits(v.entryYearMin)} به بعد`
        : v.entryYearMax
          ? `ورودی‌های ${faDigits(v.entryYearMax)} و قبل‌تر`
          : '',
  ].filter(Boolean);
  if (!parts.length) return '';
  return `${v.faculties.length || v.majors.length ? '' : 'دانشجوهای دانشگاه تبریز، '}${parts.join('، ')}`;
}

/** Why this visitor can't take part, with the way forward. Null when they can. */
function Gate({ e, loaded, verb }: { e: ElectionDetail; loaded: boolean; verb: 'vote' | 'run' }) {
  const { status } = useAuth();
  const here = electionHref(e.slug);
  if (status === 'guest')
    return (
      <Notice
        icon="lock"
        title={verb === 'vote' ? 'برای رأی دادن وارد شو' : 'برای نامزد شدن وارد شو'}
        action={<ButtonLink href={`/login?next=${encodeURIComponent(here)}`}>ورود</ButtonLink>}
      >
        {e.membersOnly ? 'فقط اعضای تأییدشدهٔ IEEE دانشگاه تبریز می‌تونن شرکت کنن.' : 'با حساب کاربریت وارد شو.'}
      </Notice>
    );
  if (!loaded || !e.me) return null;
  if (!e.me.eligible && e.membersOnly && !e.me.member)
    return (
      <Notice icon="users" title="فقط اعضای تأییدشده" tone="warn" action={<ButtonLink href="/account/membership">درخواست عضویت</ButtonLink>}>
        {verb === 'vote' ? 'رأی دادن' : 'نامزد شدن'} در این انتخابات مخصوص اعضای IEEE دانشگاه تبریزه.
      </Notice>
    );
  if (!e.me.eligible)
    return (
      <Notice icon="users" title="شرایط این انتخابات رو نداری" tone="warn">
        {voterText(e) ? `این انتخابات برای ${voterText(e)} است` : 'شرایط این انتخابات رو نداری'}؛ دانشکده، رشته و سال ورود از اطلاعات تحصیلیِ ثبت‌شده موقع تأیید عضویتت خونده می‌شه.
        اگه اشتباه ثبت شده، به ادمین پیام بده.
      </Notice>
    );
  return null;
}

function Voting({ e, loaded, onDone }: { e: ElectionDetail; loaded: boolean; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = e.candidates ?? [];
  const can = !!e.me?.canVote;
  const full = picked.length >= e.maxChoices;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= e.maxChoices ? p : [...p, id]));

  const vote = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/elections/${encodeURIComponent(e.slug)}/vote`, { json: { candidateIds: picked } });
      setConfirm(false);
      toast.ok('رأی‌ت ثبت شد');
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Gate e={e} loaded={loaded} verb="vote" />
      {e.me?.hasVoted && (
        <Notice icon="check" title="رأی‌ت ثبت شد" tone="ok">
          ممنون که شرکت کردی. نتیجه بعد از پایان رأی‌گیری همین‌جا اعلام می‌شه.
        </Notice>
      )}
      <CandidateList list={list} picked={can ? picked : undefined} onToggle={can ? toggle : undefined} full={full} />
      {can && (
        <div className={styles.bar} role="region" aria-label="رأی من">
          <span aria-live="polite">
            {picked.length ? `${faDigits(picked.length)} از ${faDigits(e.maxChoices)} نفر انتخاب شده` : `تا ${faDigits(e.maxChoices)} نفر رو انتخاب کن`}
          </span>
          <Button onClick={() => setConfirm(true)} disabled={!picked.length}>
            <Icon name="vote" size={18} />
            ثبت رأی
          </Button>
        </div>
      )}
      {confirm && (
        <Modal
          open
          onClose={() => setConfirm(false)}
          busy={busy}
          title="ثبت نهایی رأی؟"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
                برگشت
              </Button>
              <Button onClick={vote} loading={busy}>
                ثبت رأی
              </Button>
            </>
          }
        >
          <p>به این {faDigits(picked.length)} نفر رأی می‌دی؛ بعد از ثبت دیگه نمی‌شه عوضش کرد:</p>
          <ul className={styles.chosen}>
            {picked.map((id) => (
              <li key={id}>
                <Icon name="check" size={15} />
                {list.find((c) => c.id === id)?.fullNameFa}
              </li>
            ))}
          </ul>
          <FormError>{err}</FormError>
        </Modal>
      )}
    </>
  );
}

function Candidacy({ e, loaded, onDone }: { e: ElectionDetail; loaded: boolean; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [statement, setStatement] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [withdraw, setWithdraw] = useState(false);
  const mine = e.me?.candidacy;

  const apply = async () => {
    if (statement.trim().length < 20) return setErr('برنامه‌هات رو حداقل در چند جمله بنویس (۲۰ حرف)');
    setBusy(true);
    setErr(null);
    try {
      await api(`/elections/${encodeURIComponent(e.slug)}/candidacy`, { json: { statementFa: statement.trim() } });
      toast.ok('درخواست نامزدیت ثبت شد');
      await onDone();
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  const leave = async () => {
    setBusy(true);
    try {
      await api(`/elections/${encodeURIComponent(e.slug)}/candidacy`, { method: 'DELETE' });
      setWithdraw(false);
      toast.ok('از نامزدی انصراف دادی');
      await onDone();
    } catch (x) {
      toast.error(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Gate e={e} loaded={loaded} verb="run" />
      {mine ? (
        <Notice
          icon={mine.status === 'approved' ? 'check' : mine.status === 'rejected' ? 'alert' : 'clock'}
          tone={mine.status === 'approved' ? 'ok' : mine.status === 'rejected' ? 'warn' : undefined}
          title={mine.status === 'approved' ? 'نامزدیت تأیید شد' : mine.status === 'rejected' ? 'نامزدیت تأیید نشد' : 'درخواست نامزدیت ثبت شده'}
          action={
            mine.status !== 'rejected' && (
              <Button variant="secondary" onClick={() => setWithdraw(true)}>
                انصراف از نامزدی
              </Button>
            )
          }
        >
          {mine.status === 'approved'
            ? 'اسمت توی فهرست نامزدها اومده.'
            : mine.status === 'rejected'
              ? 'برای دلیلش با شورا تماس بگیر.'
              : 'شورا بررسیش می‌کنه؛ بعد از تأیید، اسمت توی فهرست نامزدها میاد.'}
        </Notice>
      ) : (
        e.me?.canApply && (
          <section className={styles.apply} aria-labelledby="apply-t">
            <h2 id="apply-t">نامزد شو</h2>
            <p>اسم، رشته و عکس پروفایلت از حسابت برداشته می‌شه. برنامه‌هات برای انجمن رو بنویس تا رأی‌دهنده‌ها بخونن.</p>
            <Field label="برنامه‌های من" required error={err}>
              {({ id, describedBy, invalid }) => (
                <Textarea
                  id={id}
                  rows={5}
                  maxLength={10000}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={statement}
                  onChange={(x) => (setStatement(x.target.value), setErr(null))}
                />
              )}
            </Field>
            <Button onClick={apply} loading={busy}>
              ثبت نامزدی
            </Button>
          </section>
        )
      )}
      <CandidateList list={e.candidates ?? []} />
      {withdraw && (
        <Modal
          open
          onClose={() => setWithdraw(false)}
          busy={busy}
          title="انصراف از نامزدی؟"
          footer={
            <>
              <Button variant="ghost" onClick={() => setWithdraw(false)} disabled={busy}>
                نه
              </Button>
              <Button onClick={leave} loading={busy}>
                انصراف می‌دم
              </Button>
            </>
          }
        >
          <p>تا وقتی ثبت‌نام نامزدها بازه می‌تونی دوباره نامزد بشی.</p>
        </Modal>
      )}
    </>
  );
}

function CandidateList({ list, picked, onToggle, full }: { list: Candidate[]; picked?: string[]; onToggle?: (id: string) => void; full?: boolean }) {
  if (!list.length) return <p className={styles.none}>هنوز نامزدی تأیید نشده.</p>;
  return (
    <section id="candidates" aria-labelledby="cands-t" className={styles.cands}>
      <h2 id="cands-t">نامزدها ({faDigits(list.length)})</h2>
      <ul className={styles.grid}>
        {list.map((c) => {
          const on = !!picked?.includes(c.id);
          const body = (
            <>
              <span className={`${styles.photo} ${c.photoUrl ? '' : 'ph'}`}>
                {c.photoUrl ? <img src={c.photoUrl} alt="" loading="lazy" /> : <span aria-hidden="true">{c.fullNameFa.slice(0, 1)}</span>}
              </span>
              <span className={styles.cText}>
                <strong>{c.fullNameFa}</strong>
                {(c.major || c.entryYear) && <span className={styles.cMeta}>{[c.major, c.entryYear && `ورودی ${faDigits(c.entryYear)}`].filter(Boolean).join('، ')}</span>}
                {c.statementFa && <span className={styles.statement}>{c.statementFa}</span>}
              </span>
              {onToggle && (
                <span className={`${styles.tick} ${on ? styles.tickOn : ''}`} aria-hidden="true">
                  {on && <Icon name="check" size={16} strokeWidth={2.6} />}
                </span>
              )}
            </>
          );
          return (
            <li key={c.id}>
              {onToggle ? (
                <label className={`${styles.cand} ${styles.pick} ${on ? styles.on : ''} ${full && !on ? styles.off : ''}`}>
                  <input type="checkbox" className="sr-only" checked={on} disabled={full && !on} onChange={() => onToggle(c.id)} aria-label={c.fullNameFa} />
                  {body}
                </label>
              ) : (
                <div className={styles.cand}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Results({ e }: { e: ElectionDetail }) {
  const r = e.results!;
  const top = Math.max(1, ...r.rows.map((x) => x.votes));
  return (
    <section className={styles.cands} aria-labelledby="res-t">
      <h2 id="res-t">نتیجه</h2>
      <p className={styles.voters}>{faDigits(r.voters)} نفر رأی دادن.</p>
      <ol className={styles.results}>
        {r.rows.map((x, i) => (
          <li key={x.id} className={x.isElected ? styles.elected : undefined}>
            <span className={styles.place}>{faDigits(i + 1)}</span>
            <span className={styles.rName}>
              {x.fullNameFa}
              {x.isElected && <span className={styles.badge}>عضو شورا</span>}
            </span>
            <span className={styles.rBar} aria-hidden="true">
              <i style={{ width: `${(x.votes / top) * 100}%` }} />
            </span>
            <span className={styles.votes}>{faDigits(x.votes)} رأی</span>
          </li>
        ))}
      </ol>
      <p className={styles.after}>
        اعضای شورای جدید رو توی <Link href="/about#council">صفحهٔ دربارهٔ ما</Link> ببین.
      </p>
    </section>
  );
}
