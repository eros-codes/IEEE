'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits, toLatinDigits } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select, Switch, Textarea } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Loading } from '../../ui/Spinner';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { DateField, DateTimeField, UploadField, dayToText, fromDateTime, textToDay, toDateTime, type DateTime, type UploadKind } from '../fields';
import styles from './Crud.module.css';
import { useApi } from '@/lib/query';

export type Row = { id: string } & Record<string, unknown>;
type Value = string | boolean | DateTime | null;
export type Draft = Record<string, Value>;

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'url' | 'email' | 'select' | 'switch' | 'date' | 'datetime' | UploadKind;
  required?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
  ltr?: boolean;
  /** shown in the "English" part of the form */
  en?: boolean;
  max?: number;
  /** takes the whole row */
  wide?: boolean;
  /** only for some drafts (e.g. a countdown only for some banner kinds) */
  showIf?: (d: Draft) => boolean;
  /** a file was picked (audio: read its length into another field) */
  onFile?: (f: File, set: (k: string, v: Value) => void) => void;
}

export interface CrudConfig {
  /** GET → rows (or { items }) */
  list: string;
  create: string;
  item: (id: string) => string;
  updateMethod?: 'PATCH' | 'PUT';
  /** PUT { ids } in the new order */
  reorder?: string;
  fields: FieldDef[];
  columns: { label: string; render: (r: Row) => React.ReactNode; className?: string }[];
  /** what one row is called: «عضو», «حامی» */
  noun: string;
  empty: string;
  /** extra request fields (e.g. publicationId) */
  extra?: Record<string, unknown>;
  /** rows split into groups (team members by section); `order` = the groups' order when it isn't the labels' own */
  groupBy?: { key: string; labels: Record<string, string>; order?: string[] };
  /** check the body before sending; return a message to stop */
  check?: (body: Record<string, unknown>) => string | null;
  canDelete?: (r: Row) => string | true;
  /** new rows start with these values */
  defaults?: Draft;
  /** extra buttons at the start of each row's actions */
  rowActions?: (r: Row, reload: () => Promise<void>) => React.ReactNode;
  /** no adding or deleting, only editing (the reason shows as the buttons' tooltip) */
  locked?: string | null;
  /** row → form values when they aren't 1:1 (e.g. an object spread into several fields) */
  mapRow?: (r: Row) => Row;
  /** form values → request body when they aren't 1:1 */
  mapBody?: (b: Record<string, unknown>) => Record<string, unknown>;
  onChanged?: () => void;
}

const fromRow = (fields: FieldDef[], r: Row | null, defaults: Draft = {}): Draft =>
  Object.fromEntries(
    fields.map((f) => {
      const v = r ? r[f.key] : defaults[f.key];
      if (f.type === 'switch') return [f.key, typeof v === 'boolean' ? v : !!defaults[f.key]];
      if (f.type === 'datetime') return [f.key, r ? toDateTime(v as string | null) : ((defaults[f.key] as DateTime) ?? { date: '', time: '' })];
      if (f.type === 'date') return [f.key, r ? dayToText(v as string | null) : ((defaults[f.key] as string) ?? '')];
      if (f.type === 'image' || f.type === 'pdf' || f.type === 'audio') return [f.key, (v as string | null) ?? null];
      return [f.key, v === null || v === undefined ? '' : String(v)];
    }),
  );

/** The form's values → the API body, or the first problem (field key, message). */
function toBody(fields: FieldDef[], d: Draft): { body?: Record<string, unknown>; error?: [string, string] } {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.showIf && !f.showIf(d)) {
      body[f.key] = f.type === 'switch' ? false : null;
      continue;
    }
    const v = d[f.key];
    if (f.type === 'switch') body[f.key] = !!v;
    else if (f.type === 'datetime') {
      const iso = fromDateTime(v as DateTime);
      if (iso === 'bad') return { error: [f.key, 'تاریخ مثل ۱۴۰۵/۰۹/۱۴ و ساعت مثل ۱۸:۳۰'] };
      if (!iso && f.required) return { error: [f.key, `«${f.label}» رو وارد کن.`] };
      body[f.key] = iso;
    } else if (f.type === 'date') {
      const day = textToDay(v as string);
      if (day === 'bad') return { error: [f.key, 'تاریخ مثل ۱۴۰۵/۰۹/۱۴'] };
      if (!day && f.required) return { error: [f.key, `«${f.label}» رو وارد کن.`] };
      body[f.key] = day;
    } else if (f.type === 'image' || f.type === 'pdf' || f.type === 'audio') {
      if (!v && f.required) return { error: [f.key, `«${f.label}» رو آپلود کن.`] };
      body[f.key] = v || null;
    } else {
      const s = String(v ?? '').trim();
      if (!s) {
        if (f.required) return { error: [f.key, `«${f.label}» رو وارد کن.`] };
        body[f.key] = null;
        continue;
      }
      if (f.type === 'number') {
        const n = Number(toLatinDigits(s));
        if (!Number.isInteger(n) || n < 0) return { error: [f.key, 'یه عدد صحیح'] };
        body[f.key] = n;
      } else if (f.type === 'url' && !/^https?:\/\/\S+$/i.test(s)) return { error: [f.key, 'نشانی باید با http یا https شروع بشه'] };
      else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { error: [f.key, 'ایمیل درست نیست'] };
      else body[f.key] = s;
    }
  }
  return { body };
}

/**
 * A list of records with add / edit (one modal form built from `fields`), delete and up/down ordering — the same
 * pattern for the team, achievements, sponsors, banners and the publications' issues and episodes.
 */
export function Crud({ config, title, actions }: { config: CrudConfig; title?: React.ReactNode; actions?: React.ReactNode }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, failed, reload: load, set: setRows } = useApi<Row[] | { items: Row[] }>(config.list);
  const rows = data === undefined ? null : Array.isArray(data) ? data : data.items;

  const move = async (list: Row[], i: number, d: -1 | 1) => {
    if (!config.reorder || !rows) return;
    const next = [...list];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    // keep the other groups' order as it was
    const ids = config.groupBy
      ? rows
          .filter((r) => !list.includes(r))
          .concat(next)
          .map((r) => r.id)
      : next.map((r) => r.id);
    const order = config.groupBy ? [...rows.filter((r) => !list.includes(r)), ...next] : next;
    setRows(order);
    try {
      await api(config.reorder, { method: 'PUT', json: { ids } });
      config.onChanged?.();
    } catch (e) {
      toast.error(errorText(e));
      await load();
    }
  };
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(config.item(deleting.id), { method: 'DELETE' });
      toast.ok(`${config.noun} حذف شد`);
      setDeleting(null);
      await load();
      config.onChanged?.();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const groups: [string | null, Row[]][] = !rows
    ? []
    : config.groupBy
      ? (config.groupBy.order ?? Object.keys(config.groupBy.labels)).map((g) => [g, rows.filter((r) => r[config.groupBy!.key] === g)])
      : [[null, rows]];

  return (
    <section className={a.box}>
      <div className={a.boxHead}>
        {title ?? <span />}
        <div className={a.actions}>
          {actions}
          <Button size="sm" onClick={() => setEditing('new')} disabled={!!config.locked} title={config.locked ?? undefined}>
            <Icon name="plus" size={15} />
            {config.noun} جدید
          </Button>
        </div>
      </div>
      {failed ? (
        <Failed text={failed} retry={load} />
      ) : !rows ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className={a.small}>{config.empty}</p>
      ) : (
        groups.map(([g, list]) => (
          <div key={g ?? 'all'} className={styles.group}>
            {g && (
              <h3 className={styles.groupTitle}>
                {config.groupBy!.labels[g]} ({faDigits(list.length)})
              </h3>
            )}
            {list.length === 0 ? (
              <p className={a.small}>موردی نیست.</p>
            ) : (
              <div className={a.tableWrap}>
                <table className={a.table}>
                  <thead>
                    <tr>
                      {config.columns.map((c) => (
                        <th key={c.label} scope="col">
                          {c.label}
                        </th>
                      ))}
                      <th scope="col">
                        <span className="sr-only">کارها</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r, i) => (
                      <tr key={r.id}>
                        {config.columns.map((c) => (
                          <td key={c.label} className={c.className}>
                            {c.render(r)}
                          </td>
                        ))}
                        <td>
                          <span className={a.actions}>
                            {config.rowActions?.(r, load)}
                            {config.reorder && (
                              <>
                                <button type="button" className={a.iconBtn} aria-label="بالاتر" title="بالاتر" disabled={i === 0} onClick={() => void move(list, i, -1)}>
                                  <Icon name="arrowUp" size={15} />
                                </button>
                                <button
                                  type="button"
                                  className={`${a.iconBtn} ${styles.down}`}
                                  aria-label="پایین‌تر"
                                  title="پایین‌تر"
                                  disabled={i === list.length - 1}
                                  onClick={() => void move(list, i, 1)}
                                >
                                  <Icon name="arrowUp" size={15} />
                                </button>
                              </>
                            )}
                            <button type="button" className={a.iconBtn} aria-label={`ویرایش ${config.noun}`} title="ویرایش" onClick={() => setEditing(r)}>
                              <Icon name="edit" size={15} />
                            </button>
                            {(() => {
                              const ok = config.locked ? config.locked : config.canDelete ? config.canDelete(r) : true;
                              return (
                                <button
                                  type="button"
                                  className={`${a.iconBtn} ${a.bad}`}
                                  aria-label={`حذف ${config.noun}`}
                                  title={ok === true ? 'حذف' : ok}
                                  disabled={ok !== true}
                                  onClick={() => setDeleting(r)}
                                >
                                  <Icon name="trash" size={15} />
                                </button>
                              );
                            })()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))
      )}
      {editing && (
        <CrudForm
          config={config}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
            config.onChanged?.();
          }}
        />
      )}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        busy={busy}
        title={`حذف ${config.noun}`}
        footer={
          <>
            <Button variant="danger" onClick={() => void remove()} loading={busy}>
              حذف شود
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>این کار برنمی‌گرده. مطمئنی؟</p>
      </Modal>
    </section>
  );
}

export function CrudForm({ config, row, onClose, onSaved }: { config: CrudConfig; row: Row | null; onClose: () => void; onSaved: (saved: Row) => Promise<void> }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(() => fromRow(config.fields, row && config.mapRow ? config.mapRow(row) : row, config.defaults));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: Value) => {
    setD((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
    setFormErr(null);
  };
  const save = async () => {
    const { body, error } = toBody(config.fields, d);
    if (error) return setErrors({ [error[0]]: error[1] });
    const msg = config.check?.(body!);
    if (msg) return setFormErr(msg);
    const json = { ...config.extra, ...(config.mapBody ? config.mapBody(body!) : body) };
    setBusy(true);
    try {
      const saved = await api<Row>(row ? config.item(row.id) : config.create, { method: row ? (config.updateMethod ?? 'PATCH') : 'POST', json });
      toast.ok(row ? 'تغییرات ذخیره شد' : `${config.noun} اضافه شد`);
      await onSaved(saved);
    } catch (e) {
      setFormErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const render = (f: FieldDef) => {
    if (f.showIf && !f.showIf(d)) return null;
    const err = errors[f.key] || null;
    const v = d[f.key];
    const dir = f.en ? 'ltr' : undefined;
    const cls = f.wide || f.type === 'textarea' ? styles.wide : undefined;
    switch (f.type) {
      case 'switch':
        return (
          <div key={f.key} className={styles.wide}>
            <Switch checked={!!v} onChange={(x) => set(f.key, x)} hint={f.hint}>
              {f.label}
            </Switch>
          </div>
        );
      case 'datetime':
        return <DateTimeField key={f.key} label={f.label} hint={f.hint} required={f.required} value={v as DateTime} error={err} onChange={(x) => set(f.key, x)} />;
      case 'date':
        return <DateField key={f.key} label={f.label} hint={f.hint} required={f.required} value={v as string} error={err} onChange={(x) => set(f.key, x)} />;
      case 'image':
      case 'pdf':
      case 'audio':
        return (
          <UploadField
            key={f.key}
            kind={f.type}
            label={f.label}
            hint={f.hint}
            required={f.required}
            value={v as string | null}
            error={err}
            wide
            onChange={(x) => set(f.key, x)}
            onFile={f.onFile ? (file) => f.onFile!(file, set) : undefined}
          />
        );
      case 'select':
        return (
          <Field key={f.key} label={f.label} hint={f.hint} required={f.required} error={err} className={cls}>
            {({ id, describedBy, invalid }) => (
              <Select id={id} value={v as string} invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(f.key, e.target.value)}>
                {!f.required && <option value="">—</option>}
                {f.options!.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        );
      case 'textarea':
        return (
          <Field key={f.key} label={f.label} hint={f.hint} required={f.required} error={err} className={cls}>
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                dir={dir}
                rows={4}
                maxLength={f.max ?? 5000}
                value={v as string}
                invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set(f.key, e.target.value)}
              />
            )}
          </Field>
        );
      default:
        return (
          <Field key={f.key} label={f.label} hint={f.hint} required={f.required} error={err} className={cls}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                dir={dir}
                ltr={f.ltr || f.type === 'url' || f.type === 'email' || f.type === 'number'}
                type={f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : 'text'}
                inputMode={f.type === 'number' ? 'numeric' : undefined}
                maxLength={f.max ?? (f.type === 'url' ? 500 : 300)}
                value={v as string}
                invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set(f.key, e.target.value)}
              />
            )}
          </Field>
        );
    }
  };
  const fa = config.fields.filter((f) => !f.en);
  const en = config.fields.filter((f) => f.en);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={busy}
      title={row ? `ویرایش ${config.noun}` : `${config.noun} جدید`}
      footer={
        <>
          <Button onClick={() => void save()} loading={busy}>
            ذخیره
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      <div className={styles.form}>{fa.map(render)}</div>
      {en.length > 0 && (
        <details className={styles.en} open={en.some((f) => d[f.key])}>
          <summary>نسخهٔ انگلیسی (اختیاری)</summary>
          <div className={styles.form}>{en.map(render)}</div>
        </details>
      )}
      <FormError>{formErr}</FormError>
    </Modal>
  );
}
