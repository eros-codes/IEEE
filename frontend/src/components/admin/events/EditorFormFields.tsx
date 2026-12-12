'use client';

import { useState } from 'react';
import { FIELD_LABEL, type FieldType } from '@/lib/admin-events';
import { faDigits } from '@/lib/fa';
import { Field, Input, Select, Switch, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import a from '../admin.module.css';
import styles from './Events.module.css';
import { key, FIELD_TYPES, type FieldDraft } from './editor-model';

export function FormFields({
  fields,
  setFields,
  err,
  hasRegs,
}: {
  fields: FieldDraft[];
  setFields: (l: FieldDraft[]) => void;
  err: (k: string) => string | null;
  hasRegs: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const update = (k: string, p: Partial<FieldDraft>) => setFields(fields.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const add = (t: FieldType) => {
    const k = key();
    setFields([...fields, { key: k, labelFa: '', labelEn: null, fieldType: t, options: '', isRequired: false, answers: 0 }]);
    setOpen(k);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...fields];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setFields(next);
  };
  return (
    <section className={a.box} aria-labelledby="form-t">
      <div className={a.boxHead}>
        <h2 id="form-t">فرم ثبت‌نام</h2>
      </div>
      <p className={a.small}>نام، موبایل و اطلاعات تحصیلی از پروفایل کاربر خونده می‌شه؛ اینجا فقط سؤال‌های مخصوص همین رویداد رو اضافه کن.</p>
      {hasRegs && fields.length > 0 && <p className={a.small}>ثبت‌نام شروع شده: سؤالی که جواب داره حذف نمی‌شه، و سؤال اجباری تازه فقط برای ثبت‌نام‌های بعدی اجباریه.</p>}
      {fields.length > 0 && (
        <ul className={styles.fields}>
          {fields.map((x, i) => (
            <li key={x.key} className={styles.fieldItem}>
              <div className={styles.fieldRow}>
                <span className={styles.fieldText}>
                  <strong>{x.labelFa || <em className={styles.muted}>سؤال بدون متن</em>}</strong>
                  <small>
                    {FIELD_LABEL[x.fieldType]}
                    {x.answers ? ` · ${faDigits(x.answers)} جواب` : ''}
                  </small>
                </span>
                <Switch checked={x.isRequired} onChange={(v) => update(x.key, { isRequired: v })}>
                  اجباری
                </Switch>
                <span className={a.actions}>
                  <button
                    type="button"
                    className={a.iconBtn}
                    aria-label={`ویرایش سؤال ${faDigits(i + 1)}`}
                    aria-expanded={open === x.key}
                    onClick={() => setOpen(open === x.key ? null : x.key)}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className={a.iconBtn} aria-label={`بالا بردن سؤال ${faDigits(i + 1)}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <Icon name="arrowUp" size={16} />
                  </button>
                  <button
                    type="button"
                    className={`${a.iconBtn} ${a.bad}`}
                    aria-label={`حذف سؤال ${faDigits(i + 1)}`}
                    disabled={x.answers > 0}
                    title={x.answers > 0 ? 'این سؤال جواب داره؛ حذف نمی‌شه' : 'حذف'}
                    onClick={() => setFields(fields.filter((y) => y.key !== x.key))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </div>
              {err(`f.${x.key}`) && (
                <p className={styles.rowErr} role="alert">
                  {err(`f.${x.key}`)}
                </p>
              )}
              {(open === x.key || err(`f.${x.key}`)) && (
                <div className={styles.fieldEdit}>
                  <Field label="متن سؤال" required>
                    {({ id }) => (
                      <Input id={id} value={x.labelFa} maxLength={300} autoFocus={open === x.key && !x.labelFa} onChange={(e) => update(x.key, { labelFa: e.target.value })} />
                    )}
                  </Field>
                  <Field label="نوع پاسخ">
                    {({ id }) => (
                      <Select id={id} value={x.fieldType} disabled={x.answers > 0} onChange={(e) => update(x.key, { fieldType: e.target.value as FieldType })}>
                        {FIELD_TYPES.map((t) => (
                          <option key={t.type} value={t.type}>
                            {FIELD_LABEL[t.type]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  {(x.fieldType === 'select' || x.fieldType === 'multiselect') && (
                    <Field label="گزینه‌ها" hint="هر گزینه یه خط">
                      {({ id, describedBy }) => (
                        <Textarea id={id} rows={4} value={x.options} aria-describedby={describedBy} onChange={(e) => update(x.key, { options: e.target.value })} />
                      )}
                    </Field>
                  )}
                  <Field label="Question (English)" hint="optional">
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        dir="ltr"
                        value={x.labelEn ?? ''}
                        maxLength={300}
                        aria-describedby={describedBy}
                        onChange={(e) => update(x.key, { labelEn: e.target.value })}
                      />
                    )}
                  </Field>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.addField}>
        <span className={styles.label}>افزودن سؤال</span>
        <div className={styles.addGrid}>
          {FIELD_TYPES.map((t) => (
            <button key={t.type} type="button" className={styles.addBtn} onClick={() => add(t.type)} disabled={fields.length >= 50}>
              <Icon name={t.icon} size={17} />
              {FIELD_LABEL[t.type]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
