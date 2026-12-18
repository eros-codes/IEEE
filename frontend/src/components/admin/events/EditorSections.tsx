'use client';

import { type AdminEvent, type Level } from '@/lib/admin-events';
import { type EventType } from '@/lib/content-types';
import { LEVEL_LABEL, TYPE_LABEL } from '@/lib/events';
import { faDigits, toman } from '@/lib/fa';
import { Field, FieldSet, Input, Select, Switch, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { RichEditor } from '../../ui/RichEditor';
import { DateTimeField } from '../fields';
import a from '../admin.module.css';
import styles from './Events.module.css';
import { TYPES, type Draft, digits } from './editor-model';

/** What every section gets: the draft, a setter for one field, and the error for a field (or null). */
export interface SectionProps {
  f: Draft;
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  err: (k: string) => string | null;
}

/** Title, summary, outcomes and description, in Persian and English (one language shown at a time). */
export function TextSection({ f, set, err, lang, setLang, event }: SectionProps & { lang: 'fa' | 'en'; setLang: (l: 'fa' | 'en') => void; event: AdminEvent | null }) {
  return (
    <section className={a.box} aria-labelledby="info-t">
      <div className={a.boxHead}>
        <h2 id="info-t">معرفی رویداد</h2>
        <div className={a.tabs} role="group" aria-label="زبان محتوا">
          <button type="button" aria-pressed={lang === 'fa'} onClick={() => setLang('fa')}>
            فارسی
          </button>
          <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
            English
          </button>
        </div>
      </div>
      {lang === 'fa' ? (
        <>
          <Field label="عنوان" required error={err('titleFa')}>
            {({ id, invalid }) => <Input id={id} value={f.titleFa} maxLength={300} invalid={invalid} onChange={(e) => set('titleFa', e.target.value)} />}
          </Field>
          <Field label="نامک (slug)" hint={event ? 'نشانی صفحه؛ اگه عوضش کنی لینک‌های قبلی کار نمی‌کنن' : 'خالی بذاری از عنوان ساخته می‌شه'} error={err('slug')}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                ltr
                value={f.slug}
                maxLength={120}
                placeholder="kicad-pcb-workshop"
                aria-describedby={describedBy}
                invalid={invalid}
                onChange={(e) => set('slug', e.target.value)}
              />
            )}
          </Field>
          <Field label="خلاصه" hint="یه جمله برای کارت رویداد؛ حداکثر ۵۰۰ حرف">
            {({ id, describedBy }) => (
              <Textarea id={id} rows={2} maxLength={500} aria-describedby={describedBy} value={f.summaryFa} onChange={(e) => set('summaryFa', e.target.value)} />
            )}
          </Field>
          <Field label="توی این رویداد یاد می‌گیری" hint="هر مورد یه خط؛ روی صفحه به‌شکل فهرست تیک‌دار">
            {({ id, describedBy }) => (
              <Textarea id={id} rows={4} maxLength={5000} aria-describedby={describedBy} value={f.outcomesFa} onChange={(e) => set('outcomesFa', e.target.value)} />
            )}
          </Field>
          <div className={styles.fieldBlock}>
            <span className={styles.label} id="desc-fa">
              توضیحات کامل
            </span>
            <RichEditor labelledBy="desc-fa" value={f.descriptionFa} onChange={(v) => set('descriptionFa', v)} placeholder="برای چه کسانیه، چه چیزی لازم دارن، برنامه چیه…" />
          </div>
        </>
      ) : (
        <>
          <p className={a.small}>اختیاری؛ برای نسخهٔ انگلیسی سایت (/en). اگه خالی بمونه، رویداد اونجا نشون داده نمی‌شه.</p>
          <Field label="Title">{({ id }) => <Input id={id} dir="ltr" value={f.titleEn} maxLength={300} onChange={(e) => set('titleEn', e.target.value)} />}</Field>
          <Field label="Summary">
            {({ id }) => <Textarea id={id} dir="ltr" rows={2} maxLength={500} value={f.summaryEn} onChange={(e) => set('summaryEn', e.target.value)} />}
          </Field>
          <Field label="What you will learn" hint="one item per line">
            {({ id, describedBy }) => (
              <Textarea id={id} dir="ltr" rows={4} maxLength={5000} aria-describedby={describedBy} value={f.outcomesEn} onChange={(e) => set('outcomesEn', e.target.value)} />
            )}
          </Field>
          <Field label="Venue">{({ id }) => <Input id={id} dir="ltr" value={f.venueEn} maxLength={300} onChange={(e) => set('venueEn', e.target.value)} />}</Field>
          <div className={styles.fieldBlock}>
            <span className={styles.label} id="desc-en">
              Description
            </span>
            <RichEditor labelledBy="desc-en" dir="ltr" value={f.descriptionEn} onChange={(v) => set('descriptionEn', v)} />
          </div>
        </>
      )}
    </section>
  );
}

/** Type, level, place and time, price, capacity and registration window. */
export function BasicsSection({ f, set, err }: SectionProps) {
  return (
    <section className={a.box} aria-labelledby="basics-t">
      <div className={a.boxHead}>
        <h2 id="basics-t">نوع، قیمت و ثبت‌نام</h2>
      </div>
      <div className={styles.grid3}>
        <Field label="نوع رویداد" required>
          {({ id }) => (
            <Select id={id} value={f.eventType} onChange={(e) => set('eventType', e.target.value as EventType)}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'class' ? 'کلاس چندجلسه‌ای' : TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="سطح">
          {({ id }) => (
            <Select id={id} value={f.level} onChange={(e) => set('level', e.target.value as Level | '')}>
              <option value="">نمایش داده نشه</option>
              {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="ظرفیت" hint="خالی = نامحدود" error={err('capacity')}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              inputMode="numeric"
              value={f.capacity}
              maxLength={6}
              aria-describedby={describedBy}
              invalid={invalid}
              onChange={(e) => set('capacity', e.target.value)}
            />
          )}
        </Field>
        <Field
          label="قیمت (تومان)"
          required
          hint={digits(f.price) && /^\d+$/.test(digits(f.price)) ? (BigInt(digits(f.price)) === 0n ? 'رایگان' : toman(BigInt(digits(f.price)) * 10n)) : '۰ = رایگان'}
          error={err('price')}
        >
          {({ id, describedBy, invalid }) => (
            <Input id={id} ltr inputMode="numeric" value={f.price} maxLength={16} aria-describedby={describedBy} invalid={invalid} onChange={(e) => set('price', e.target.value)} />
          )}
        </Field>
        <Field label="قیمت اعضا (تومان)" hint="برای اعضای تأییدشده؛ خالی = همون قیمت" error={err('memberPrice')}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              inputMode="numeric"
              value={f.memberPrice}
              maxLength={16}
              aria-describedby={describedBy}
              invalid={invalid}
              onChange={(e) => set('memberPrice', e.target.value)}
            />
          )}
        </Field>
        <div className={styles.switchCell}>
          <Switch
            checked={f.tierDiscount}
            onChange={(v) => set('tierDiscount', v)}
            hint="اعضا علاوه بر قیمت اعضا، درصد تخفیف سطحشون (آبی، نقره‌ای، طلایی، تحصیلات تکمیلی) رو هم می‌گیرن"
          >
            تخفیف سطح اعضا
          </Switch>
        </div>
        <div className={styles.switchCell}>
          <Switch checked={f.hasWaitlist} onChange={(v) => set('hasWaitlist', v)} hint="وقتی ظرفیت پر شد، بقیه توی صف می‌رن">
            لیست انتظار
          </Switch>
        </div>
      </div>
      <div className={styles.switchCell}>
        <Switch checked={f.walkIn} onChange={(v) => set('walkIn', v)} hint="مثل یه سمینار: هر کی بخواد میاد؛ سایت فقط زمان و مکان رو نشون می‌ده و ثبت‌نام نمی‌گیره">
          ورود آزاد، بدون ثبت‌نام
        </Switch>
      </div>
      {!f.walkIn && (
        <div className={styles.grid2}>
          <DateTimeField label="شروع ثبت‌نام" hint="خالی = از همین حالا" value={f.regOpens} error={err('regOpens')} onChange={(v) => set('regOpens', v)} />
          <DateTimeField label="پایان ثبت‌نام" hint="خالی = تا شروع رویداد" value={f.regCloses} error={err('regCloses')} onChange={(v) => set('regCloses', v)} />
        </div>
      )}
      <div className={styles.grid2}>
        <Field label="محل برگزاری" hint="برای جلسه‌هایی که محل جدا ندارن">
          {({ id, describedBy }) => (
            <Input
              id={id}
              value={f.venueFa}
              maxLength={300}
              aria-describedby={describedBy}
              placeholder="کلاس ۲۰۳ دانشکدهٔ برق و کامپیوتر"
              onChange={(e) => set('venueFa', e.target.value)}
            />
          )}
        </Field>
        <Field label="لینک جلسهٔ آنلاین" hint="فقط به ثبت‌نام‌های قطعی نشون داده می‌شه" error={err('onlineLink')}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              ltr
              type="url"
              value={f.onlineLink}
              maxLength={500}
              placeholder="https://"
              aria-describedby={describedBy}
              invalid={invalid}
              onChange={(e) => set('onlineLink', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Switch checked={f.isOnline} onChange={(v) => set('isOnline', v)}>
        رویداد آنلاینه
      </Switch>
      <div className={styles.callRow}>
        <Switch checked={f.hasCall} onChange={(v) => set('hasCall', v)} hint="فرم ارسال خلاصه یا پوستر روی صفحهٔ رویداد باز می‌شه">
          فراخوان پوستر یا خلاصه
        </Switch>
        {f.hasCall && <DateTimeField label="مهلت ارسال" value={f.callCloses} error={err('callCloses')} onChange={(v) => set('callCloses', v)} />}
      </div>
    </section>
  );
}

/** Teams, waitlist, certificate rule and the call for papers. */
export function ExtrasSection({ f, set, err, anyRegs, counted }: SectionProps & { anyRegs: boolean; counted: number }) {
  return (
    <section className={a.box} aria-labelledby="extra-t">
      <div className={a.boxHead}>
        <h2 id="extra-t">تیم و گواهی</h2>
      </div>
      <Switch
        checked={f.isTeamBased}
        onChange={(v) => set('isTeamBased', v)}
        disabled={anyRegs}
        hint={anyRegs ? 'بعد از اولین ثبت‌نام عوض نمی‌شه' : 'با فعال‌کردن، شرکت‌کننده‌ها تیم می‌سازن یا با کد دعوت به تیم می‌پیوندن'}
      >
        رویداد تیمیه
      </Switch>
      {f.isTeamBased && (
        <FieldSet label="تعداد اعضای تیم" error={err('team')}>
          <div className={styles.inline}>
            <Input aria-label="حداقل اعضا" ltr inputMode="numeric" value={f.minTeam} maxLength={2} invalid={!!err('team')} onChange={(e) => set('minTeam', e.target.value)} />
            <span>تا</span>
            <Input aria-label="حداکثر اعضا" ltr inputMode="numeric" value={f.maxTeam} maxLength={2} invalid={!!err('team')} onChange={(e) => set('maxTeam', e.target.value)} />
            <span>نفر</span>
          </div>
        </FieldSet>
      )}
      <Switch checked={f.hasCertificate} onChange={(v) => set('hasCertificate', v)}>
        این رویداد گواهی داره
      </Switch>
      {f.hasCertificate && (
        <>
          <Field
            label="حداقل درصد حضور"
            error={err('minAttendance')}
            hint={
              digits(f.minAttendance) && /^\d+$/.test(digits(f.minAttendance)) && counted
                ? `یعنی ${faDigits(Math.ceil((Number(digits(f.minAttendance)) * counted) / 100))} از ${faDigits(counted)} جلسه`
                : 'خالی = حضور در دست‌کم یک جلسه'
            }
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                ltr
                inputMode="numeric"
                value={f.minAttendance}
                maxLength={3}
                aria-describedby={describedBy}
                invalid={invalid}
                onChange={(e) => set('minAttendance', e.target.value)}
                className={styles.short}
              />
            )}
          </Field>
          <div className={a.note}>
            <Icon name="award" size={18} />
            <span>بعد از آخرین جلسه، از صفحهٔ «حضور و غیاب» برای همهٔ کسانی که شرط حضور رو دارن گواهی با کد استعلام صادر می‌شه.</span>
          </div>
        </>
      )}
    </section>
  );
}
