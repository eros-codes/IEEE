'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText, upload } from '@/lib/api';
import { can } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Button } from '@/components/ui/Button';
import { Field, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { Loading } from '@/components/ui/Spinner';
import { Failed } from './TeachDashboard';
import { PayoutAccount } from './TeachEarnings';
import t from './teach.module.css';
import styles from './TeachProfile.module.css';
import { useApi } from '@/lib/query';

export interface Speaker {
  id: string;
  fullNameFa: string;
  fullNameEn: string | null;
  headlineFa: string | null;
  bioFa: string | null;
  photoUrl: string | null;
  linkedinUrl: string | null;
  isActive: boolean;
}
type Form = { fullNameFa: string; fullNameEn: string; headlineFa: string; bioFa: string; linkedinUrl: string; photoUrl: string | null };
const toForm = (s: Speaker): Form => ({
  fullNameFa: s.fullNameFa,
  fullNameEn: s.fullNameEn ?? '',
  headlineFa: s.headlineFa ?? '',
  bioFa: s.bioFa ?? '',
  linkedinUrl: s.linkedinUrl ?? '',
  photoUrl: s.photoUrl,
});
const LINKEDIN = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i;

/** «پروفایل مدرس»: the public card shown on my course and event pages, and the account payouts go to. */
export function TeachProfile() {
  const { user } = useAuth();
  // null = no instructor profile yet; the editor's save puts the new copy in place (set)
  const { data: sp, failed, reload: load, set: setSp } = useApi<Speaker | null>('/me/speaker');

  if (failed) return <Failed text={failed} retry={load} />;
  if (sp === undefined || !user) return <Loading />;
  if (!sp)
    return (
      <>
        <PageHead title="پروفایل مدرس" />
        <div className={t.empty}>
          <Icon name="user" size={28} />
          <p>پروفایل مدرس تو هنوز به حسابت وصل نشده. ادمین انجمن بعد از ساختنش اون رو به حسابت وصل می‌کنه؛ بعد از اون همین‌جا ویرایشش می‌کنی.</p>
        </div>
      </>
    );
  return <Editor sp={sp} onSaved={setSp} payout={can(user, 'earnings.view_own')} />;
}

function Editor({ sp, onSaved, payout }: { sp: Speaker; onSaved: (s: Speaker) => void; payout: boolean }) {
  const toast = useToast();
  const photo = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<Form>(() => toForm(sp));
  const [bad, setBad] = useState<Partial<Record<keyof Form, string>>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setBad((b) => ({ ...b, [k]: undefined }));
    setDirty(true);
    setErr(null);
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const sendPhoto = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('عکس فقط JPG، PNG یا WebP');
    if (file.size > 10 * 1024 * 1024) return toast.error('حجم عکس حداکثر ۱۰ مگابایت');
    setPhotoBusy(true);
    try {
      set('photoUrl', (await upload<{ url: string }>('/admin/uploads/image', file)).url);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPhotoBusy(false);
      if (photo.current) photo.current.value = '';
    }
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const b: typeof bad = {};
    if (f.fullNameFa.trim().length < 3) b.fullNameFa = 'نام نمایشی حداقل ۳ حرف';
    if (f.fullNameEn.trim() && !/^[A-Za-z][A-Za-z\s.'-]*$/.test(f.fullNameEn.trim())) b.fullNameEn = 'فقط حروف انگلیسی';
    if (f.linkedinUrl.trim() && !LINKEDIN.test(f.linkedinUrl.trim())) b.linkedinUrl = 'با https://linkedin.com/ شروع بشه';
    setBad(b);
    if (Object.keys(b).length) return;
    setBusy(true);
    try {
      const s = await api<Speaker>('/me/speaker', {
        method: 'PUT',
        json: {
          fullNameFa: f.fullNameFa.trim(),
          fullNameEn: f.fullNameEn.trim() || null,
          headlineFa: f.headlineFa.trim() || null,
          bioFa: f.bioFa.trim() || null,
          linkedinUrl: f.linkedinUrl.trim() || null,
          photoUrl: f.photoUrl,
        },
      });
      onSaved(s);
      setF(toForm(s));
      setDirty(false);
      toast.ok('پروفایل ذخیره شد؛ چند لحظه بعد روی صفحه‌های سایت هم دیده می‌شه');
    } catch (e2) {
      if (e2 instanceof ApiError && e2.code === 'bad_photo') setErr(e2.message);
      else setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  const initial = f.fullNameFa
    .replace(/^(مهندس|دکتر|استاد)\s+/, '')
    .trim()
    .slice(0, 1);
  return (
    <>
      <PageHead title="پروفایل مدرس">
        <Button size="sm" onClick={() => void save()} loading={busy} disabled={!dirty}>
          <Icon name="check" size={15} />
          ذخیره
        </Button>
      </PageHead>
      {!sp.isActive && (
        <div className={t.note} role="status">
          <Icon name="alert" size={18} />
          <span>پروفایلت فعلاً روی سایت نمایش داده نمی‌شه (ادمین غیرفعالش کرده).</span>
        </div>
      )}
      <div className={styles.grid}>
        <div className={styles.main}>
          <form className={styles.box} onSubmit={save} noValidate aria-labelledby="pub-t">
            <h2 id="pub-t">پروفایل عمومی</h2>
            <div className={styles.photoRow}>
              <span className={styles.avatar}>{f.photoUrl ? <img src={f.photoUrl} alt="عکس پروفایل" /> : <span aria-hidden="true">{initial}</span>}</span>
              <span className={styles.photoActions}>
                <Button variant="secondary" size="sm" onClick={() => photo.current?.click()} loading={photoBusy}>
                  <Icon name="upload" size={14} />
                  {f.photoUrl ? 'تغییر عکس' : 'آپلود عکس'}
                </Button>
                {f.photoUrl && (
                  <Button variant="ghost" size="sm" onClick={() => set('photoUrl', null)}>
                    حذف عکس
                  </Button>
                )}
                <input
                  ref={photo}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  aria-label="عکس مدرس"
                  onChange={(e) => e.target.files?.[0] && void sendPhoto(e.target.files[0])}
                />
                <small>عکس مربعی با صورت واضح؛ JPG یا PNG</small>
              </span>
            </div>
            <div className={styles.two}>
              <Field label="نام نمایشی" required error={bad.fullNameFa} hint="مثلاً «مهندس سارا محمدی»">
                {({ id, describedBy, invalid }) => (
                  <Input id={id} aria-describedby={describedBy} invalid={invalid} value={f.fullNameFa} maxLength={200} onChange={(e) => set('fullNameFa', e.target.value)} />
                )}
              </Field>
              <Field label="Name (English)" error={bad.fullNameEn}>
                {({ id, describedBy, invalid }) => (
                  <Input id={id} ltr aria-describedby={describedBy} invalid={invalid} value={f.fullNameEn} maxLength={200} onChange={(e) => set('fullNameEn', e.target.value)} />
                )}
              </Field>
            </div>
            <Field label="عنوان" hint="یک خط زیر اسم؛ مثلاً سابقه یا تخصص">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} value={f.headlineFa} maxLength={200} onChange={(e) => set('headlineFa', e.target.value)} />}
            </Field>
            <Field label="بیوگرافی" hint="چند جمله دربارهٔ سابقه و کارهات">
              {({ id, describedBy }) => (
                <Textarea id={id} rows={5} aria-describedby={describedBy} value={f.bioFa} maxLength={5000} onChange={(e) => set('bioFa', e.target.value)} />
              )}
            </Field>
            <Field label="لینکدین" error={bad.linkedinUrl}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  ltr
                  type="url"
                  placeholder="https://linkedin.com/in/…"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={f.linkedinUrl}
                  maxLength={500}
                  onChange={(e) => set('linkedinUrl', e.target.value)}
                />
              )}
            </Field>
            <div className={styles.foot}>
              <FormError>{err}</FormError>
              <Button type="submit" loading={busy} disabled={!dirty}>
                <Icon name="check" size={16} />
                ذخیرهٔ پروفایل
              </Button>
            </div>
          </form>
          {payout && <PayoutAccount />}
        </div>
        <aside className={styles.preview} aria-label="پیش‌نمایش کارت مدرس">
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <span className={styles.avatarSm}>{f.photoUrl ? <img src={f.photoUrl} alt="" /> : <span aria-hidden="true">{initial}</span>}</span>
              <span>
                <strong>{f.fullNameFa || 'نام نمایشی'}</strong>
                {f.headlineFa && <small>{f.headlineFa}</small>}
              </span>
              {f.linkedinUrl && LINKEDIN.test(f.linkedinUrl) && (
                <a href={f.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label="لینکدین" className={styles.li}>
                  <BrandIcon name="linkedin" size={18} />
                </a>
              )}
            </div>
            {f.bioFa && <p>{f.bioFa}</p>}
          </div>
          <p className={styles.small}>این کارت توی صفحهٔ دوره‌ها و رویدادهات نمایش داده می‌شه.</p>
        </aside>
      </div>
    </>
  );
}
