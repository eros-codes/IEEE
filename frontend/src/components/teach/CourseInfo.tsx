'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText, upload } from '@/lib/api';
import { htmlToText, textToHtml, type AdminCourse } from '@/lib/teaching';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, FormError, Input, Select, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import styles from './CourseEditor.module.css';

export function Info({ course, editable, onSaved }: { course: AdminCourse; editable: boolean; onSaved: (c: AdminCourse) => void }) {
  const toast = useToast();
  const cover = useRef<HTMLInputElement>(null);
  const init = () => ({
    titleFa: course.titleFa,
    titleEn: course.titleEn ?? '',
    summaryFa: course.summaryFa ?? '',
    outcomesFa: course.outcomesFa ?? '',
    prerequisitesFa: course.prerequisitesFa ?? '',
    descriptionFa: htmlToText(course.descriptionFa),
    level: course.level ?? '',
    contentLang: course.contentLang,
    hasCertificate: course.hasCertificate,
    coverUrl: course.coverUrl,
  });
  const [f, setF] = useState(init);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
    setErr(null);
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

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

  const save = async () => {
    if (f.titleFa.trim().length < 3) return setErr('اسم دوره حداقل ۳ حرف باشه.');
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}`, {
        method: 'PUT',
        json: {
          titleFa: f.titleFa.trim(),
          titleEn: f.titleEn.trim() || null,
          summaryFa: f.summaryFa.trim() || null,
          outcomesFa: f.outcomesFa.trim() || null,
          prerequisitesFa: f.prerequisitesFa.trim() || null,
          descriptionFa: f.descriptionFa.trim() ? textToHtml(f.descriptionFa) : null,
          level: f.level || null,
          contentLang: f.contentLang,
          hasCertificate: f.hasCertificate,
          coverUrl: f.coverUrl,
          // the English page isn't edited here: send it back as it is, or the server would clear it
          summaryEn: course.summaryEn,
          descriptionEn: course.descriptionEn,
          prerequisitesEn: course.prerequisitesEn,
          outcomesEn: course.outcomesEn,
        },
      });
      onSaved(c);
      setDirty(false);
      toast.ok('اطلاعات دوره ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const ro = !editable;
  return (
    <section className={styles.box} aria-labelledby="info-t">
      <div className={styles.boxHead}>
        <h2 id="info-t">معرفی دوره</h2>
        <span className={styles.small}>صفحهٔ عمومی دوره از همین‌ها ساخته می‌شه</span>
      </div>
      <div className={styles.formGrid}>
        <Field label="اسم دوره" required>
          {({ id }) => <Input id={id} value={f.titleFa} maxLength={300} readOnly={ro} onChange={(e) => set('titleFa', e.target.value)} />}
        </Field>
        <Field label="اسم انگلیسی">{({ id }) => <Input id={id} ltr value={f.titleEn} maxLength={300} readOnly={ro} onChange={(e) => set('titleEn', e.target.value)} />}</Field>
        <Field label="سطح">
          {({ id }) => (
            <Select id={id} value={f.level} disabled={ro} onChange={(e) => set('level', e.target.value as typeof f.level)}>
              <option value="">نمایش داده نشه</option>
              <option value="beginner">مقدماتی</option>
              <option value="intermediate">متوسط</option>
              <option value="advanced">پیشرفته</option>
            </Select>
          )}
        </Field>
        <Field label="زبان ویدیوها">
          {({ id }) => (
            <Select id={id} value={f.contentLang} disabled={ro} onChange={(e) => set('contentLang', e.target.value as 'fa' | 'en')}>
              <option value="fa">فارسی</option>
              <option value="en">انگلیسی</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="خلاصه" hint="روی کارت دوره و زیر تیتر صفحه؛ حداکثر ۵۰۰ حرف">
        {({ id, describedBy }) => (
          <Textarea id={id} rows={3} maxLength={500} aria-describedby={describedBy} value={f.summaryFa} readOnly={ro} onChange={(e) => set('summaryFa', e.target.value)} />
        )}
      </Field>
      <div className={styles.formGrid}>
        <Field label="توی این دوره یاد می‌گیری" hint="هر مورد در یک خط">
          {({ id, describedBy }) => (
            <Textarea id={id} rows={6} maxLength={5000} aria-describedby={describedBy} value={f.outcomesFa} readOnly={ro} onChange={(e) => set('outcomesFa', e.target.value)} />
          )}
        </Field>
        <Field label="پیش‌نیازها" hint="هر مورد در یک خط">
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              rows={6}
              maxLength={5000}
              aria-describedby={describedBy}
              value={f.prerequisitesFa}
              readOnly={ro}
              onChange={(e) => set('prerequisitesFa', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label="توضیحات کامل" hint="پاراگراف‌ها رو با یک خط خالی جدا کن؛ خط‌هایی که با «- » شروع می‌شن فهرست می‌شن">
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            rows={8}
            maxLength={50000}
            aria-describedby={describedBy}
            value={f.descriptionFa}
            readOnly={ro}
            placeholder="دربارهٔ دوره، مخاطب و پروژهٔ پایانی…"
            onChange={(e) => set('descriptionFa', e.target.value)}
          />
        )}
      </Field>
      <div className={styles.coverRow}>
        <div className={styles.coverBox}>
          {f.coverUrl ? (
            <img src={f.coverUrl} alt="کاور دوره" />
          ) : (
            <span>
              <Icon name="image" size={22} />
              بدون کاور
            </span>
          )}
        </div>
        <div className={styles.coverText}>
          <strong>کاور دوره</strong>
          <span className={styles.small}>تصویر ۱۶:۹ (مثلاً ۱۶۰۰×۹۰۰)، JPG یا PNG</span>
          {editable && (
            <span className={styles.mediaActions}>
              <Button variant="secondary" size="sm" onClick={() => cover.current?.click()} loading={coverBusy}>
                <Icon name="upload" size={14} />
                {f.coverUrl ? 'تغییر کاور' : 'آپلود کاور'}
              </Button>
              {f.coverUrl && (
                <Button variant="ghost" size="sm" onClick={() => set('coverUrl', null)}>
                  حذف
                </Button>
              )}
              <input
                ref={cover}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                aria-label="تصویر کاور دوره"
                onChange={(e) => e.target.files?.[0] && void sendCover(e.target.files[0])}
              />
            </span>
          )}
        </div>
      </div>
      <Checkbox checked={f.hasCertificate} onChange={(v) => editable && set('hasCertificate', v)}>
        گواهی پایان دوره داره
      </Checkbox>
      {editable && (
        <div className={styles.formFoot}>
          <FormError>{err}</FormError>
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                setF(init());
                setDirty(false);
              }}
              disabled={busy}
            >
              برگردوندن
            </Button>
          )}
          <Button onClick={save} loading={busy} disabled={!dirty}>
            ذخیرهٔ اطلاعات دوره
          </Button>
        </div>
      )}
    </section>
  );
}
