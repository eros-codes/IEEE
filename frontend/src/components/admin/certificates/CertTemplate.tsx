'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Field, FormError, Input } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { Loading } from '../../ui/Spinner';
import { AdminHead } from '../AdminShell';
import { Failed } from '../Failed';
import a from '../admin.module.css';
import { UploadField } from '../fields';
import styles from './Certificates.module.css';

type Settings = Record<string, { fa: string | null; en: string | null }>;
const COLOR_KEYS = [
  ['paper', 'زمینه', '#F6F5F1'],
  ['brand', 'رنگ اصلی', '#00629B'],
  ['copper', 'رنگ دوم', '#A9582A'],
  ['ink', 'متن', '#1B1D21'],
  ['muted', 'متن کم‌رنگ', '#5B616B'],
] as const;
type Colors = Record<(typeof COLOR_KEYS)[number][0], string>;
interface Form {
  prefix: string;
  signerNameFa: string;
  signerNameEn: string;
  signerTitleFa: string;
  signerTitleEn: string;
  signatureUrl: string | null;
  backgroundUrl: string | null;
  colors: Colors;
}
const HEX = /^#[0-9a-fA-F]{6}$/;
function toForm(s: Settings): Form {
  const v = (k: string, l: 'fa' | 'en') => s[`certificate.${k}`]?.[l] ?? '';
  let saved: Partial<Colors> = {};
  try {
    saved = JSON.parse(v('colors', 'en') || v('colors', 'fa') || '{}') as Partial<Colors>;
  } catch {
    /* a hand-edited value that isn't JSON: start from the defaults */
  }
  return {
    prefix: v('code_prefix', 'en') || v('code_prefix', 'fa') || 'TBZ_',
    signerNameFa: v('signer_name', 'fa'),
    signerNameEn: v('signer_name', 'en'),
    signerTitleFa: v('signer_title', 'fa'),
    signerTitleEn: v('signer_title', 'en'),
    signatureUrl: v('signature_url', 'fa') || v('signature_url', 'en') || null,
    backgroundUrl: v('background_url', 'fa') || v('background_url', 'en') || null,
    colors: Object.fromEntries(COLOR_KEYS.map(([k, , d]) => [k, HEX.test(saved[k] ?? '') ? saved[k]! : d])) as Colors,
  };
}

/** The certificate's look (signer, signature, background, colours, code prefix), with a preview of both kinds. */
export function CertTemplate() {
  const toast = useToast();
  const [f, setF] = useState<Form | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [failed, setFailed] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [previews, setPreviews] = useState<{ attendance?: string; completion?: string }>({});
  const [ver, setVer] = useState(0);
  const [redo, setRedo] = useState(false);

  const load = useCallback(async () => {
    try {
      setFailed(null);
      const form = toForm(await api<Settings>('/admin/settings'));
      setF(form);
      setSaved(JSON.stringify(form));
    } catch (e) {
      setFailed(errorText(e));
    }
  }, []);
  useEffect(() => void load(), [load]);
  // the preview is drawn by the API from the saved settings; fetched as a blob so an expired session refreshes first
  useEffect(() => {
    let urls: string[] = [];
    let live = true;
    (async () => {
      await api('/admin/certificates/stats').catch(() => undefined);
      const out: { attendance?: string; completion?: string } = {};
      for (const kind of ['attendance', 'completion'] as const) {
        const r = await fetch(`/api/admin/certificates/preview?kind=${kind}&v=${ver}`, { credentials: 'same-origin' });
        if (r.ok) out[kind] = URL.createObjectURL(await r.blob());
      }
      urls = Object.values(out);
      if (live) setPreviews(out);
    })();
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ver]);

  if (failed) return <Failed text={failed} retry={load} />;
  if (!f) return <Loading />;
  const dirty = JSON.stringify(f) !== saved;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => (setF({ ...f, [k]: v }), setErrs({}));
  const save = async () => {
    const er: Record<string, string> = {};
    const prefix = f.prefix.trim().toUpperCase();
    if (!/^[A-Z]{2,10}_$/.test(prefix)) er.prefix = 'دو تا ده حرف بزرگ انگلیسی و یک خط زیر، مثل TBZ_';
    if (!f.signerNameEn.trim() && !f.signerNameFa.trim()) er.signerName = 'نام امضاکننده رو بنویس';
    if (Object.keys(er).length) return setErrs(er);
    setBusy(true);
    try {
      const n = (s: string) => s.trim() || null;
      const s = await api<Settings>('/admin/settings', {
        method: 'PUT',
        json: {
          items: [
            { key: 'certificate.code_prefix', valueFa: prefix, valueEn: prefix },
            { key: 'certificate.signer_name', valueFa: n(f.signerNameFa), valueEn: n(f.signerNameEn) },
            { key: 'certificate.signer_title', valueFa: n(f.signerTitleFa), valueEn: n(f.signerTitleEn) },
            { key: 'certificate.signature_url', valueFa: f.signatureUrl, valueEn: null },
            { key: 'certificate.background_url', valueFa: f.backgroundUrl, valueEn: null },
            { key: 'certificate.colors', valueFa: null, valueEn: JSON.stringify(f.colors) },
          ],
        },
      });
      const form = toForm(s);
      setF(form);
      setSaved(JSON.stringify(form));
      setVer((v) => v + 1);
      toast.ok('قالب گواهی ذخیره شد');
    } catch (e) {
      setErrs({ form: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const rerenderAll = async () => {
    setBusy(true);
    try {
      const r = await api<{ queued: number }>('/admin/certificates/render-all', { method: 'POST' });
      toast.ok(`${faDigits(r.queued)} گواهی در صف ساخت دوباره قرار گرفت`);
      setRedo(false);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminHead title="قالب گواهی" crumbs={[{ href: '/admin/certificates', label: 'گواهی‌ها' }, { label: 'قالب' }]} />
      <div className={a.page}>
        <div className={styles.tpl}>
          <section className={a.box} aria-labelledby="tpl-t">
            <h2 id="tpl-t" className={styles.h2}>
              تنظیمات گواهی
            </h2>
            <Field label="نام امضاکننده" error={errs.signerName || null}>
              {({ id, invalid }) => <Input id={id} value={f.signerNameFa} maxLength={200} invalid={invalid} onChange={(e) => set('signerNameFa', e.target.value)} />}
            </Field>
            <Field label="Signer name (English)" hint="روی گواهی‌ها انگلیسی چاپ می‌شه">
              {({ id, describedBy }) => <Input id={id} dir="ltr" value={f.signerNameEn} maxLength={200} aria-describedby={describedBy} onChange={(e) => set('signerNameEn', e.target.value)} />}
            </Field>
            <Field label="سمت">
              {({ id }) => <Input id={id} value={f.signerTitleFa} maxLength={200} onChange={(e) => set('signerTitleFa', e.target.value)} />}
            </Field>
            <Field label="Title (English)">
              {({ id }) => <Input id={id} dir="ltr" value={f.signerTitleEn} maxLength={200} onChange={(e) => set('signerTitleEn', e.target.value)} />}
            </Field>
            <UploadField kind="image" label="تصویر امضا" hint="PNG شفاف؛ روی زمینهٔ گواهی دیده بشه" value={f.signatureUrl} onChange={(v) => set('signatureUrl', v)} />
            <UploadField kind="image" label="تصویر زمینه" hint="افقی A4 (مثلاً ۳۵۰۸×۲۴۸۰)؛ خالی = طرح ساده با رنگ‌های زیر" value={f.backgroundUrl} onChange={(v) => set('backgroundUrl', v)} />
            <fieldset className={styles.colors}>
              <legend className={a.small}>رنگ‌ها</legend>
              {COLOR_KEYS.map(([k, label]) => (
                <label key={k} className={styles.color}>
                  <input type="color" value={f.colors[k]} onChange={(e) => set('colors', { ...f.colors, [k]: e.target.value.toUpperCase() })} />
                  {label}
                </label>
              ))}
            </fieldset>
            <Field label="پیشوند کد" required hint="کد گواهی‌ها: پیشوند + شماره، مثل TBZ_000123" error={errs.prefix || null}>
              {({ id, describedBy, invalid }) => <Input id={id} ltr value={f.prefix} maxLength={11} invalid={invalid} aria-describedby={describedBy} onChange={(e) => set('prefix', e.target.value.toUpperCase())} />}
            </Field>
            <div className={a.note}>
              <Icon name="award" size={18} />
              <span>امضاکننده و امضا روی گواهی‌های تازه می‌شینه؛ گواهی‌های قبلی امضای زمان صدورشون رو نگه می‌دارن. زمینه و رنگ‌ها با «ساخت دوباره» روی همه اعمال می‌شن.</span>
            </div>
            <FormError>{errs.form ?? null}</FormError>
            <div className={a.actions}>
              <Button onClick={() => void save()} loading={busy} disabled={!dirty}>
                <Icon name="check" size={15} />
                ذخیره
              </Button>
              {dirty && (
                <Button variant="ghost" onClick={() => setF(JSON.parse(saved) as Form)} disabled={busy}>
                  برگردوندن
                </Button>
              )}
            </div>
          </section>
          <div className={styles.previews}>
            {(['attendance', 'completion'] as const).map((k) => (
              <figure key={k} className={a.box}>
                <div className={styles.previewHead}>
                  <h2 className={styles.h2}>{k === 'attendance' ? 'گواهی حضور' : 'گواهی پایان دوره'}</h2>
                  <span className={a.small}>{dirty ? 'پیش‌نمایش بعد از ذخیره به‌روز می‌شه' : 'با داده‌های نمونه'}</span>
                </div>
                {previews[k] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={previews[k]} alt={`پیش‌نمایش ${k === 'attendance' ? 'گواهی حضور' : 'گواهی پایان دوره'}`} className={styles.preview} />
                ) : (
                  <div className={styles.preview} aria-hidden="true" />
                )}
              </figure>
            ))}
            <section className={a.box} aria-labelledby="redo-t">
              <h2 id="redo-t" className={styles.h2}>
                ساخت دوبارهٔ PDF همه
              </h2>
              <p className={a.small}>بعد از عوض کردن زمینه یا رنگ‌ها، PDF همهٔ گواهی‌های معتبر (به‌جز قدیمی‌ها) با قالب تازه ساخته می‌شه. کد و اعتبارشون عوض نمی‌شه.</p>
              <div className={a.actions}>
                <Button variant="secondary" onClick={() => setRedo(true)} disabled={dirty}>
                  <Icon name="refresh" size={15} />
                  ساخت دوباره
                </Button>
              </div>
            </section>
          </div>
        </div>
      </div>
      <Modal
        open={redo}
        onClose={() => setRedo(false)}
        busy={busy}
        title="ساخت دوبارهٔ همهٔ گواهی‌ها"
        footer={
          <>
            <Button onClick={() => void rerenderAll()} loading={busy}>
              شروع
            </Button>
            <Button variant="secondary" onClick={() => setRedo(false)} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        <p>PDFها در پس‌زمینه یکی‌یکی ساخته می‌شن و ممکنه چند دقیقه طول بکشه. لینک‌های قبلی PDF بعد از ساخت عوض می‌شن، ولی صفحهٔ استعلام همیشه نسخهٔ تازه رو می‌ده.</p>
      </Modal>
    </>
  );
}
