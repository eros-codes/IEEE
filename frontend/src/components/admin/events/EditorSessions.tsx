'use client';

import type { SessionType } from '@/lib/content-types';
import { SESSION_LABEL } from '@/lib/events';
import { faDigits, jalaliText, parseJalali, tehranParts, tehranToIso } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select, Switch } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import a from '../admin.module.css';
import styles from './Events.module.css';
import { digits, key, SESSION_TYPES, type SessionDraft } from './editor-model';
import type { SectionProps } from './EditorSections';

export function Sessions({
  f,
  set,
  sessions,
  setSessions,
  setSession,
  touch,
  err,
}: Pick<SectionProps, 'f' | 'set'> & {
  sessions: SessionDraft[];
  setSessions: React.Dispatch<React.SetStateAction<SessionDraft[]>>;
  setSession: (k: string, p: Partial<SessionDraft>) => void;
  touch: () => void;
  err: (k: string) => string | null;
}) {
  const add = () => {
    const last = sessions[sessions.length - 1];
    // a new session starts one week after the last one, same hours: the usual shape of a class
    let date = '';
    const j = last && parseJalali(last.date);
    if (j) {
      const iso = tehranToIso(j, '12:00');
      const next = iso && tehranParts(new Date(new Date(iso).getTime() + 7 * 86_400_000).toISOString());
      if (next) date = jalaliText(next.date);
    }
    setSessions((list) => [
      ...list,
      {
        key: key(),
        titleFa: '',
        titleEn: null,
        sessionType: last?.sessionType ?? 'session',
        date,
        start: last?.start ?? '',
        end: last?.end ?? '',
        venueFa: '',
        venueEn: null,
        onlineLink: '',
        attended: 0,
        more: false,
      },
    ]);
    touch();
  };
  const move = (i: number, d: -1 | 1) => {
    setSessions((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
    touch();
  };
  return (
    <section className={a.box} aria-labelledby="sessions-t">
      <div className={a.boxHead}>
        <h2 id="sessions-t">برنامه و جلسه‌ها</h2>
        <span className={a.small}>شروع و پایان رویداد از اولین و آخرین جلسه حساب می‌شه</span>
      </div>
      {err('sessions') && <FormError>{err('sessions')}</FormError>}
      <ol className={styles.sessions}>
        {sessions.map((s, i) => (
          <li key={s.key} className={styles.session}>
            <div className={styles.sessionRow}>
              <span className={styles.num}>{faDigits(i + 1)}</span>
              <Input
                aria-label={`عنوان جلسهٔ ${faDigits(i + 1)}`}
                placeholder="عنوان جلسه (اختیاری)"
                value={s.titleFa}
                maxLength={300}
                onChange={(e) => setSession(s.key, { titleFa: e.target.value })}
                className={styles.sTitle}
              />
              <Select aria-label={`نوع جلسهٔ ${faDigits(i + 1)}`} value={s.sessionType} onChange={(e) => setSession(s.key, { sessionType: e.target.value as SessionType })}>
                {SESSION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SESSION_LABEL[t]}
                  </option>
                ))}
              </Select>
              <Input
                aria-label={`تاریخ جلسهٔ ${faDigits(i + 1)}`}
                ltr
                placeholder="۱۴۰۵/۰۹/۱۴"
                value={s.date}
                maxLength={12}
                invalid={!!err(`s.${s.key}.date`)}
                onChange={(e) => setSession(s.key, { date: e.target.value })}
                onBlur={() => {
                  const j = parseJalali(s.date);
                  if (j) setSession(s.key, { date: jalaliText(j) });
                }}
              />
              <Input
                aria-label={`ساعت شروع جلسهٔ ${faDigits(i + 1)}`}
                ltr
                placeholder="۱۶:۰۰"
                inputMode="numeric"
                value={s.start}
                maxLength={5}
                invalid={!!err(`s.${s.key}.start`)}
                onChange={(e) => setSession(s.key, { start: e.target.value })}
              />
              <Input
                aria-label={`ساعت پایان جلسهٔ ${faDigits(i + 1)}`}
                ltr
                placeholder="۱۸:۰۰"
                inputMode="numeric"
                value={s.end}
                maxLength={5}
                invalid={!!err(`s.${s.key}.end`)}
                onChange={(e) => setSession(s.key, { end: e.target.value })}
              />
              <span className={`${a.actions} ${styles.acts}`}>
                <button
                  type="button"
                  className={a.iconBtn}
                  aria-label={`جزئیات جلسهٔ ${faDigits(i + 1)}`}
                  aria-expanded={s.more}
                  title="محل، لینک و عنوان انگلیسی"
                  onClick={() => setSession(s.key, { more: !s.more })}
                >
                  <Icon name={s.more ? 'chevronUp' : 'chevronDown'} size={16} />
                </button>
                <button type="button" className={a.iconBtn} aria-label={`بالا بردن جلسهٔ ${faDigits(i + 1)}`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Icon name="arrowUp" size={16} />
                </button>
                <button
                  type="button"
                  className={`${a.iconBtn} ${a.bad}`}
                  aria-label={`حذف جلسهٔ ${faDigits(i + 1)}`}
                  disabled={s.attended > 0 || sessions.length === 1}
                  title={s.attended > 0 ? `${faDigits(s.attended)} نفر توی این جلسه حاضر شدن؛ حذف نمی‌شه` : sessions.length === 1 ? 'حداقل یک جلسه لازمه' : 'حذف'}
                  onClick={() => (setSessions((list) => list.filter((x) => x.key !== s.key)), touch())}
                >
                  <Icon name="trash" size={16} />
                </button>
              </span>
            </div>
            {(err(`s.${s.key}.date`) || err(`s.${s.key}.start`) || err(`s.${s.key}.end`)) && (
              <p className={styles.rowErr} role="alert">
                {[err(`s.${s.key}.date`), err(`s.${s.key}.start`), err(`s.${s.key}.end`)].filter(Boolean).join(' · ')}
              </p>
            )}
            {s.more && (
              <div className={styles.sessionMore}>
                <Field label="محل این جلسه" hint="خالی = محل رویداد">
                  {({ id, describedBy }) => (
                    <Input id={id} value={s.venueFa} maxLength={300} aria-describedby={describedBy} onChange={(e) => setSession(s.key, { venueFa: e.target.value })} />
                  )}
                </Field>
                <Field label="لینک آنلاین این جلسه" error={err(`s.${s.key}.link`)}>
                  {({ id, invalid }) => (
                    <Input
                      id={id}
                      ltr
                      type="url"
                      value={s.onlineLink}
                      maxLength={500}
                      placeholder="https://"
                      invalid={invalid}
                      onChange={(e) => setSession(s.key, { onlineLink: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="Session title (English)">
                  {({ id }) => <Input id={id} dir="ltr" value={s.titleEn ?? ''} maxLength={300} onChange={(e) => setSession(s.key, { titleEn: e.target.value })} />}
                </Field>
                <Field label="Venue (English)">
                  {({ id }) => <Input id={id} dir="ltr" value={s.venueEn ?? ''} maxLength={300} onChange={(e) => setSession(s.key, { venueEn: e.target.value })} />}
                </Field>
                {s.attended > 0 && <p className={a.small}>{faDigits(s.attended)} نفر توی این جلسه حاضر شدن.</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
      <div>
        <Button variant="secondary" size="sm" onClick={add}>
          <Icon name="plus" size={16} />
          افزودن جلسه
        </Button>
      </div>
      <p className={a.small}>جلسه‌های «استراحت» و «مراسم» توی حساب حضور برای گواهی شمرده نمی‌شن.</p>
      <Switch
        checked={f.isSeries}
        onChange={(v) => set('isSeries', v)}
        hint="برای سلسله‌نشست‌هایی که تاریخ قسمت‌های بعدیشون هنوز معلوم نیست: تا همهٔ قسمت‌ها جلسه نداشته باشن، رویداد «در جریان» می‌مونه و سایت می‌نویسه «زمان قسمت بعد اعلام می‌شود»"
      >
        سری چندقسمتی
      </Switch>
      {f.isSeries && (
        <Field label="تعداد کل قسمت‌ها" hint={`${faDigits(sessions.filter((s) => s.sessionType !== 'break').length)} قسمت تا الان جلسه داره`} error={err('plannedSessions')}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              inputMode="numeric"
              value={f.plannedSessions}
              maxLength={3}
              placeholder="۵"
              invalid={invalid}
              aria-describedby={describedBy}
              onChange={(e) => set('plannedSessions', digits(e.target.value))}
            />
          )}
        </Field>
      )}
    </section>
  );
}
