'use client';

import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { POST_TYPE_LABEL, SLUG_HINT, SLUG_RE, type AdminCategory, type PostType } from '@/lib/admin-content';
import { api, errorText } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select } from '../../ui/Form';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import a from '../admin.module.css';
import styles from '../Content.module.css';

interface Draft {
  id: string | null;
  postType: PostType;
  nameFa: string;
  nameEn: string;
  slug: string;
}
const blank = (postType: PostType = 'news'): Draft => ({ id: null, postType, nameFa: '', nameEn: '', slug: '' });

/** Add, rename or delete post categories. Deleting keeps the posts, without a category. */
export function Categories({ list, onClose, onChanged }: { list: AdminCategory[]; onClose: () => void; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(blank());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [del, setDel] = useState<AdminCategory | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => (setD((x) => ({ ...x, [k]: v })), setErr(null), setNameErr(null));

  const save = async () => {
    if (d.nameFa.trim().length < 2) return setNameErr('حداقل دو حرف');
    const slug = d.slug.trim();
    if (slug && !SLUG_RE.test(slug)) return setErr(`نامک: ${SLUG_HINT}`);
    setBusy(true);
    try {
      await api(d.id ? `/admin/post-categories/${d.id}` : '/admin/post-categories', {
        method: d.id ? 'PATCH' : 'POST',
        json: { postType: d.postType, nameFa: d.nameFa.trim(), nameEn: d.nameEn.trim() || null, ...(slug ? { slug } : {}) },
      });
      toast.ok(d.id ? 'دسته‌بندی ذخیره شد' : 'دسته‌بندی اضافه شد');
      setD(blank(d.postType));
      await onChanged();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await api(`/admin/post-categories/${del.id}`, { method: 'DELETE' });
      toast.ok('دسته‌بندی حذف شد');
      if (d.id === del.id) setD(blank());
      setDel(null);
      await onChanged();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={busy}
      title="دسته‌بندی‌های مطالب"
      footer={
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          بستن
        </Button>
      }
    >
      {del ? (
        <div className={styles.confirm} role="alert">
          <p>
            «{del.nameFa}» حذف بشه؟ {del._count.posts ? `${faDigits(del._count.posts)} مطلبش بدون دسته‌بندی می‌مونن.` : ''}
          </p>
          <div className={a.actions}>
            <Button variant="danger" size="sm" onClick={() => void remove()} loading={busy}>
              حذف شود
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDel(null)} disabled={busy}>
              انصراف
            </Button>
          </div>
        </div>
      ) : null}
      {(['news', 'blog'] as const).map((t) => {
        const rows = list.filter((c) => c.postType === t);
        return (
          <div key={t} className={styles.catGroup}>
            <h3>{POST_TYPE_LABEL[t]}</h3>
            {rows.length === 0 ? (
              <p className={a.small}>دسته‌بندی‌ای نیست.</p>
            ) : (
              <ul className={styles.catList}>
                {rows.map((c) => (
                  <li key={c.id} aria-current={d.id === c.id || undefined}>
                    <span>
                      <strong>{c.nameFa}</strong>
                      <small dir="ltr">{c.slug}</small>
                    </span>
                    <span className={a.small}>{faDigits(c._count.posts)} مطلب</span>
                    <span className={a.actions}>
                      <button
                        type="button"
                        className={a.iconBtn}
                        aria-label={`ویرایش ${c.nameFa}`}
                        onClick={() => setD({ id: c.id, postType: c.postType, nameFa: c.nameFa, nameEn: c.nameEn ?? '', slug: c.slug })}
                      >
                        <Icon name="edit" size={15} />
                      </button>
                      <button type="button" className={`${a.iconBtn} ${a.bad}`} aria-label={`حذف ${c.nameFa}`} onClick={() => setDel(c)}>
                        <Icon name="trash" size={15} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <fieldset className={styles.catForm}>
        <legend>{d.id ? `ویرایش «${list.find((c) => c.id === d.id)?.nameFa ?? ''}»` : 'دسته‌بندی جدید'}</legend>
        <Field label="نام" required error={nameErr}>
          {({ id, invalid }) => <Input id={id} value={d.nameFa} maxLength={100} invalid={invalid} onChange={(e) => set('nameFa', e.target.value)} />}
        </Field>
        <Field label="برای">
          {({ id }) => (
            <Select id={id} value={d.postType} onChange={(e) => set('postType', e.target.value as PostType)}>
              <option value="news">خبر</option>
              <option value="blog">وبلاگ</option>
            </Select>
          )}
        </Field>
        <Field label="نام انگلیسی">{({ id }) => <Input id={id} dir="ltr" value={d.nameEn} maxLength={100} onChange={(e) => set('nameEn', e.target.value)} />}</Field>
        <Field label="نامک (slug)" hint="خالی بذاری خودش ساخته می‌شه">
          {({ id, describedBy }) => <Input id={id} ltr value={d.slug} maxLength={120} aria-describedby={describedBy} onChange={(e) => set('slug', e.target.value.toLowerCase())} />}
        </Field>
        <div className={a.actions}>
          <Button size="sm" onClick={() => void save()} loading={busy}>
            {d.id ? 'ذخیره' : 'افزودن'}
          </Button>
          {d.id && (
            <Button size="sm" variant="ghost" onClick={() => setD(blank(d.postType))} disabled={busy}>
              انصراف
            </Button>
          )}
        </div>
        <FormError>{err}</FormError>
      </fieldset>
    </Modal>
  );
}
