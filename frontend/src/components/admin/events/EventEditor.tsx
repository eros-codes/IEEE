'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { has } from '@/lib/admin';
import { EVENT_STATUS_LABEL, eventPill, taken, type AdminEvent } from '@/lib/admin-events';
import { api, errorText, upload } from '@/lib/api';
import { eventHref } from '@/lib/events';
import { formatDateTime } from '@/lib/fa';
import { Button, ButtonLink } from '../../ui/Button';
import { Cover } from '../../ui/Cover';
import { FormError, Switch } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { EventTabs } from './EventFrame';
import styles from './Events.module.css';
import { useApi } from '@/lib/query';
import { type SessionDraft, fromEvent, type Draft, sessionsOf, fieldsOf, speakersOf, sponsorsOf, staffOf, eventWhy, buildEvent } from './editor-model';
import { Sessions } from './EditorSessions';
import { FormFields } from './EditorFormFields';
import { Speakers, Sponsors, Staff } from './EditorPeople';
import { RemoveActions } from './EditorRemove';
import { StatusActions } from './EditorStatus';
import { SaveBar } from '../SaveBar';
import { BasicsSection, ExtrasSection, TextSection } from './EditorSections';

/** The editor's route: a new event, or one that exists (loaded first). */
export function EventEditor({ id }: { id?: string }) {
  // the form takes its own copy (keyed by id below), so this is fetched when the editor opens and not refetched under it
  const { data: event, failed, reload: load } = useApi<AdminEvent>(id ? `/admin/events/${id}` : null, { manual: true, why: eventWhy });

  if (failed)
    return (
      <>
        <AdminHead title="ویرایش رویداد" crumbs={[{ href: '/admin/events', label: 'رویدادها' }]} />
        <div className={a.page}>
          <Failed text={failed} retry={load} />
        </div>
      </>
    );
  if (id && !event) return <Loading />;
  return <Editor key={event?.id ?? 'new'} initial={event ?? null} />;
}

/**
 * Everything about one event on one page: its text (Persian and English), sessions, price and capacity, the
 * registration window, the questions of its sign-up form, speakers, sponsors and staff, and its status.
 * "ذخیره" sends the event and then whichever of the lists changed.
 */
function Editor({ initial }: { initial: AdminEvent | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const [event, setEvent] = useState(initial);
  const [f, setF] = useState<Draft>(() => fromEvent(initial));
  const [sessions, setSessions] = useState(() => sessionsOf(initial));
  const [fields, setFields] = useState(() => fieldsOf(initial));
  const [speakers, setSpeakers] = useState(() => speakersOf(initial));
  const [sponsors, setSponsors] = useState(() => sponsorsOf(initial));
  const [staff, setStaff] = useState(() => staffOf(initial));
  const [dirty, setDirty] = useState({ main: false, fields: false, speakers: false, sponsors: false, staff: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const cover = useRef<HTMLInputElement>(null);
  const isDirty = Object.values(dirty).some(Boolean);
  const cancelled = event?.status === 'cancelled';
  const anyRegs = !!event && Object.values(event.registrations).some((n) => (n ?? 0) > 0);
  const hasRegs = !!event && taken(event.registrations) + (event.registrations.waitlisted ?? 0) > 0;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const touch = (part: keyof typeof dirty, ...keys: string[]) => {
    setDirty((d) => ({ ...d, [part]: true }));
    if (keys.length) setErrors((er) => Object.fromEntries(Object.entries(er).filter(([k]) => !keys.some((x) => k === x || k.startsWith(`${x}.`)))));
    setFormErr(null);
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    touch('main', k);
  };
  const setSession = (k: string, patch: Partial<SessionDraft>) => {
    setSessions((list) => list.map((s) => (s.key === k ? { ...s, ...patch } : s)));
    touch('main', `s.${k}`, 'sessions');
  };

  const reset = (e: AdminEvent) => {
    setEvent(e);
    setF(fromEvent(e));
    setSessions(sessionsOf(e));
    setFields(fieldsOf(e));
    setSpeakers(speakersOf(e));
    setSponsors(sponsorsOf(e));
    setStaff(staffOf(e));
    setDirty({ main: false, fields: false, speakers: false, sponsors: false, staff: false });
    setErrors({});
  };

  const sendCover = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('کاور فقط JPG، PNG یا WebP');
    if (file.size > 10 * 1024 * 1024) return toast.error('حجم کاور حداکثر ۱۰ مگابایت');
    setCoverBusy(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/image', file);
      set('coverUrl', up.url);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setCoverBusy(false);
      if (cover.current) cover.current.value = '';
    }
  };

  /** The request body, or the problems that stop it (field key → message). */
  const build = () => buildEvent(f, sessions, fields);

  /** Saves what changed; returns the event as the server now has it (null when something failed). */
  const save = async (): Promise<AdminEvent | null> => {
    const { body, errors: er } = build();
    if (!body) {
      setErrors(er);
      setFormErr('چند مورد رو باید درست کنی؛ با رنگ قرمز مشخص شدن.');
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return null;
    }
    setBusy(true);
    setFormErr(null);
    let saved = event;
    try {
      if (!saved || dirty.main) {
        saved = await api<AdminEvent>(saved ? `/admin/events/${saved.id}` : '/admin/events', { method: saved ? 'PUT' : 'POST', json: body });
        if (!event) window.history.replaceState(null, '', `/admin/events/${saved.id}`);
        setEvent(saved);
        setDirty((d) => ({ ...d, main: false }));
      }
      const id = saved.id;
      const sessionIds = new Set(saved.eventSessions.map((s) => s.id));
      if (dirty.fields)
        await api(`/admin/events/${id}/form-fields`, {
          method: 'PUT',
          json: {
            items: fields.map((x) => ({
              id: x.id,
              labelFa: x.labelFa.trim(),
              labelEn: x.labelEn?.trim() || null,
              fieldType: x.fieldType,
              isRequired: x.isRequired,
              options:
                x.fieldType === 'select' || x.fieldType === 'multiselect'
                  ? x.options
                      .split('\n')
                      .map((o) => o.trim())
                      .filter(Boolean)
                  : null,
            })),
          },
        });
      if (dirty.speakers)
        await api(`/admin/events/${id}/speakers`, {
          method: 'PUT',
          json: { items: speakers.map((s) => ({ speakerId: s.speakerId, role: s.role, sessionId: s.sessionId && sessionIds.has(s.sessionId) ? s.sessionId : null })) },
        });
      if (dirty.sponsors)
        await api(`/admin/events/${id}/sponsors`, { method: 'PUT', json: { items: sponsors.map((s) => ({ sponsorId: s.sponsorId, tier: s.tier.trim() || null })) } });
      if (dirty.staff) await api(`/admin/events/${id}/staff`, { method: 'PUT', json: { items: staff.map((s) => ({ userId: s.userId, staffRole: s.staffRole })) } });
      const fresh = await api<AdminEvent>(`/admin/events/${id}`);
      reset(fresh);
      toast.ok(event ? 'تغییرات ذخیره شد' : 'رویداد ساخته شد (پیش‌نویس)');
      return fresh;
    } catch (e) {
      setFormErr(saved && saved !== event ? `رویداد ذخیره شد ولی بقیه نه: ${errorText(e)}` : errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const title = event ? 'ویرایش رویداد' : 'رویداد جدید';
  const err = (k: string) => errors[k] ?? null;
  const counted = sessions.filter((s) => s.sessionType !== 'break' && s.sessionType !== 'ceremony').length;
  return (
    <>
      <AdminHead title={title} crumbs={[{ href: '/admin/events', label: 'رویدادها' }, { label: event?.titleFa ?? 'رویداد جدید' }]}>
        {event && event.status !== 'draft' && !event.archivedAt && (
          <ButtonLink href={eventHref(event.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ عمومی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        {event && (
          <div className={a.toolbar}>
            <EventTabs event={event} tab="edit" />
          </div>
        )}
        {event?.archivedAt && (
          <div className={a.note} role="status">
            <Icon name="eyeOff" size={18} />
            <span>این رویداد بایگانی شده و روی سایت نیست. ثبت‌نام‌ها، پرداخت‌ها و گواهی‌هاش سر جاشن؛ از کادر «بایگانی و حذف» برش گردون.</span>
          </div>
        )}
        {cancelled && (
          <div className={a.note} role="status">
            <Icon name="info" size={18} />
            <span>این رویداد لغو شده. اطلاعاتش رو هنوز می‌تونی اصلاح کنی، ولی دوباره فعال نمی‌شه؛ برای برگزاری دوباره، رویداد جدید بساز.</span>
          </div>
        )}
        <div className={styles.editor}>
          <div className={styles.mainCol}>
            <TextSection f={f} set={set} err={err} lang={lang} setLang={setLang} event={event} />

            <BasicsSection f={f} set={set} err={err} />

            <Sessions f={f} set={set} sessions={sessions} setSessions={setSessions} setSession={setSession} touch={() => touch('main', 'sessions')} err={err} />

            <FormFields fields={fields} setFields={(list) => (setFields(list), touch('fields', 'f'))} err={err} hasRegs={hasRegs} />

            <ExtrasSection f={f} set={set} err={err} anyRegs={anyRegs} counted={counted} />
          </div>

          <aside className={styles.sideCol}>
            <section className={a.box} aria-labelledby="pub-t">
              <div className={a.boxHead}>
                <h2 id="pub-t">انتشار</h2>
                {event && <Pill tone={eventPill(event)[1]}>{eventPill(event)[0]}</Pill>}
              </div>
              <Switch checked={f.isFeatured} onChange={(v) => set('isFeatured', v)} hint="کارت رویداد توی صفحهٔ اول سایت">
                نمایش در صفحهٔ اول
              </Switch>
              <FormError>{formErr}</FormError>
              <Button onClick={() => void save()} loading={busy} disabled={busy || (!!event && !isDirty)} full>
                <Icon name="check" size={16} />
                {event ? 'ذخیرهٔ تغییرات' : 'ساخت رویداد (پیش‌نویس)'}
              </Button>
              {event && <StatusActions event={event} dirty={isDirty} save={save} onChange={reset} />}
              <p className={a.small}>
                {event ? (
                  <>
                    وضعیت: {EVENT_STATUS_LABEL[event.status]}، آخرین ذخیره {formatDateTime(event.updatedAt)}
                    {isDirty && <strong className={styles.unsaved}>، تغییرات ذخیره‌نشده</strong>}
                  </>
                ) : (
                  'اول به‌شکل پیش‌نویس ذخیره می‌شه؛ بعد از بررسی منتشرش کن.'
                )}
              </p>
            </section>

            <section className={a.box} aria-labelledby="cover-t">
              <div className={a.boxHead}>
                <h2 id="cover-t">کاور</h2>
              </div>
              <div className={styles.coverBox}>
                <Cover src={f.coverUrl} className={styles.cover} label="بدون کاور" />
                <div className={styles.coverBtns}>
                  <Button variant="secondary" size="sm" onClick={() => cover.current?.click()} loading={coverBusy}>
                    <Icon name="upload" size={15} />
                    {f.coverUrl ? 'تغییر کاور' : 'آپلود کاور'}
                  </Button>
                  {f.coverUrl && (
                    <Button variant="ghost" size="sm" onClick={() => set('coverUrl', null)}>
                      حذف
                    </Button>
                  )}
                </div>
                <input
                  ref={cover}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  aria-label="تصویر رویداد"
                  onChange={(e) => e.target.files?.[0] && void sendCover(e.target.files[0])}
                />
              </div>
              <p className={a.small}>نسبت ۱۶ به ۹، حداقل ۱۲۰۰ پیکسل عرض. همین عکس توی پیش‌نمایش لینک (تلگرام، واتس‌اپ) هم دیده می‌شه:</p>
              <div className={styles.og} aria-hidden="true">
                <span className={styles.ogSite}>IEEE Tabriz Student Branch</span>
                <strong>{f.titleFa || 'عنوان رویداد'}</strong>
                <span>{f.summaryFa || 'خلاصهٔ رویداد'}</span>
                <Cover src={f.coverUrl} className={styles.ogImg} label="" />
              </div>
            </section>

            {event && <RemoveActions event={event} onChange={reset} />}

            <Speakers speakers={speakers} setSpeakers={(l) => (setSpeakers(l), touch('speakers'))} sessions={event?.eventSessions ?? []} />
            <Sponsors sponsors={sponsors} setSponsors={(l) => (setSponsors(l), touch('sponsors'))} />
            {event ? (
              <Staff eventId={event.id} staff={staff} setStaff={(l) => (setStaff(l), touch('staff'))} me={user?.id ?? ''} canAll={has(user, 'events.manage')} />
            ) : (
              <section className={a.box}>
                <h2 className={styles.h2}>نیروهای رویداد</h2>
                <p className={a.small}>بعد از ساخت رویداد می‌تونی مدیر و نیروی چک‌این اضافه کنی. خودت به‌عنوان مدیر ثبت می‌شی.</p>
              </section>
            )}
          </aside>
          {event && <SaveBar show={isDirty} label="ذخیرهٔ تغییرات" busy={busy} onSave={() => void save()} />}
        </div>
      </div>
    </>
  );
}
