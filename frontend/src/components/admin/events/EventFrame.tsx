'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { eventPill, type AdminEvent } from '@/lib/admin-events';
import { ApiError, api, errorText } from '@/lib/api';
import { eventHref } from '@/lib/events';
import { ButtonLink } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import styles from './Events.module.css';

export type EventTab = 'edit' | 'registrations' | 'attendance' | 'results' | 'submissions';

/** Which tabs an event has: results only for competitions and team events, submissions only with a call for papers. */
export function eventTabs(e: Pick<AdminEvent, 'id' | 'eventType' | 'isTeamBased' | 'submissionsCloseAt'>) {
  const base = `/admin/events/${e.id}`;
  return [
    { key: 'edit' as const, href: base, label: 'اطلاعات رویداد', icon: 'edit' as const },
    { key: 'registrations' as const, href: `${base}/registrations`, label: 'ثبت‌نام‌ها', icon: 'users' as const },
    { key: 'attendance' as const, href: `${base}/attendance`, label: 'حضور و غیاب', icon: 'qr' as const },
    ...(e.eventType === 'competition' || e.isTeamBased ? [{ key: 'results' as const, href: `${base}/results`, label: 'تیم‌ها و نتایج', icon: 'trophy' as const }] : []),
    ...(e.submissionsCloseAt ? [{ key: 'submissions' as const, href: `${base}/submissions`, label: 'آثار ارسالی', icon: 'file' as const }] : []),
  ];
}

export function EventTabs({ event, tab }: { event: AdminEvent; tab: EventTab }) {
  return (
    <nav className={`${a.tabs} ${styles.eventTabs}`} aria-label="بخش‌های رویداد">
      {eventTabs(event).map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === tab ? 'page' : undefined}>
          <Icon name={t.icon} size={15} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Loads one event for its sub-pages (registrations, attendance…): the page head with the event's name, its tabs, then the page. */
export function EventFrame({ id, tab, title, children, actions }: { id: string; tab: Exclude<EventTab, 'edit'>; title: string; children: (e: AdminEvent, reload: () => Promise<void>) => React.ReactNode; actions?: (e: AdminEvent) => React.ReactNode }) {
  const [event, setEvent] = useState<AdminEvent | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setEvent(await api<AdminEvent>(`/admin/events/${id}`));
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof ApiError && e.status === 404 ? 'این رویداد پیدا نشد.' : e instanceof ApiError && e.status === 403 ? 'به این رویداد دسترسی نداری.' : errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  if (failed)
    return (
      <>
        <AdminHead title={title} crumbs={[{ href: '/admin/events', label: 'رویدادها' }]} />
        <div className={a.page}>
          <Failed text={failed} retry={load} />
        </div>
      </>
    );
  if (!event) return <Loading />;
  const [label, tone] = eventPill(event);
  return (
    <>
      <AdminHead title={`${title} — ${event.titleFa}`} crumbs={[{ href: '/admin/events', label: 'رویدادها' }, { href: `/admin/events/${event.id}`, label: event.titleFa }, { label: title }]}>
        {actions?.(event)}
        {event.status !== 'draft' && (
          <ButtonLink href={eventHref(event.slug)} variant="secondary" size="sm" target="_blank">
            <Icon name="eye" size={15} />
            صفحهٔ عمومی
          </ButtonLink>
        )}
      </AdminHead>
      <div className={a.page}>
        <div className={a.toolbar}>
          <EventTabs event={event} tab={tab} />
          <span className={a.grow} />
          <Pill tone={tone}>{label}</Pill>
        </div>
        {children(event, load)}
      </div>
    </>
  );
}
