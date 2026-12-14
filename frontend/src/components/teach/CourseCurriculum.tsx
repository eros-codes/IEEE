'use client';

import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { videoTime } from '@/lib/courses';
import { faDigits, toLatinDigits } from '@/lib/fa';
import { type AdminCourse, type AdminLesson } from '@/lib/teaching';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, FormError, Input, Textarea } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import styles from './CourseEditor.module.css';
import { useAdopt } from '@/lib/query';
import { key, lengthUnknown, type SectionDraft, toTree } from './course-model';
import { IconBtn, VideoBadge, LessonMedia } from './CourseLessonMedia';

export function Curriculum({
  course,
  lessons,
  editable,
  onSaved,
  onPreview,
  reload,
}: {
  course: AdminCourse;
  lessons: Map<string, AdminLesson>;
  editable: boolean;
  onSaved: (c: AdminCourse) => void;
  onPreview: (l: AdminLesson) => void;
  reload: () => Promise<void>;
}) {
  const toast = useToast();
  const [tree, setTree] = useState<SectionDraft[]>(() => toTree(course));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edit = (fn: (t: SectionDraft[]) => SectionDraft[]) => {
    setTree((cur) => fn(structuredClone(cur)));
    setDirty(true);
    setErr(null);
  };
  const addSection = () => edit((x) => [...x, { key: key(), titleFa: `بخش ${faDigits(x.length + 1)}`, titleEn: null, lessons: [] }]);
  const addLesson = (si: number) =>
    edit((x) => {
      const k = key();
      x[si].lessons.push({ key: k, titleFa: 'درس جدید', titleEn: null, descriptionFa: '', descriptionEn: null, isFreePreview: false, minutes: '' });
      setOpen(k);
      return x;
    });
  const moveSection = (si: number, by: -1 | 1) =>
    edit((x) => {
      const j = si + by;
      if (j < 0 || j >= x.length) return x;
      [x[si], x[j]] = [x[j], x[si]];
      return x;
    });
  /** Up / down inside the section; at its edge the lesson moves into the neighbouring section. */
  const moveLesson = (si: number, li: number, by: -1 | 1) =>
    edit((x) => {
      const ls = x[si].lessons;
      const j = li + by;
      if (j >= 0 && j < ls.length) [ls[li], ls[j]] = [ls[j], ls[li]];
      else if (by === -1 && si > 0) x[si - 1].lessons.push(...ls.splice(li, 1));
      else if (by === 1 && si < x.length - 1) x[si + 1].lessons.unshift(...ls.splice(li, 1));
      return x;
    });
  const removeLesson = (si: number, li: number) => {
    const l = tree[si].lessons[li];
    const srv = l.id ? lessons.get(l.id) : undefined;
    if (srv && srv._count.lessonProgresses > 0) return toast.error('دانشجوها این درس رو دیدن؛ حذف نمی‌شه. می‌تونی اسم و ویدیوش رو عوض کنی.');
    edit((x) => (x[si].lessons.splice(li, 1), x));
  };
  const removeSection = (si: number) => {
    const s = tree[si];
    if (s.lessons.some((l) => l.id && (lessons.get(l.id)?._count.lessonProgresses ?? 0) > 0))
      return toast.error('توی این بخش درسی هست که دانشجوها دیدن؛ اول اون رو به بخش دیگه‌ای ببر.');
    if (s.lessons.length && !window.confirm(`بخش «${s.titleFa}» با ${faDigits(s.lessons.length)} درس حذف بشه؟`)) return;
    edit((x) => (x.splice(si, 1), x));
  };

  const save = async () => {
    const bad = tree.find((s) => s.titleFa.trim().length < 2) ?? tree.flatMap((s) => s.lessons).find((l) => l.titleFa.trim().length < 2);
    if (bad) return setErr('اسم هر بخش و درس حداقل ۲ حرف باشه.');
    const mins = (m: string) => Number(toLatinDigits(m.trim()));
    const badLen = tree.flatMap((s) => s.lessons).find((l) => l.minutes.trim() && !(Number.isInteger(mins(l.minutes)) && mins(l.minutes) >= 1 && mins(l.minutes) <= 1440));
    if (badLen) return setErr(`مدت ویدیوی «${badLen.titleFa}» رو به دقیقه بنویس (عدد صحیح، ۱ تا ۱۴۴۰).`);
    setBusy(true);
    try {
      const c = await api<AdminCourse>(`/admin/courses/${course.id}/curriculum`, {
        method: 'PUT',
        json: {
          sections: tree.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            titleFa: s.titleFa.trim(),
            titleEn: s.titleEn,
            lessons: s.lessons.map((l) => ({
              ...(l.id ? { id: l.id } : {}),
              titleFa: l.titleFa.trim(),
              titleEn: l.titleEn,
              descriptionFa: l.descriptionFa.trim() || null,
              descriptionEn: l.descriptionEn,
              isFreePreview: l.isFreePreview,
              ...(l.minutes.trim() ? { durationSeconds: mins(l.minutes) * 60 } : {}),
            })),
          })),
        },
      });
      onSaved(c);
      setTree(toTree(c));
      setDirty(false);
      toast.ok('سرفصل‌ها ذخیره شد');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const discard = () => {
    setTree(toTree(course));
    setDirty(false);
    setErr(null);
  };

  // the server state changed (a video finished, an attachment), or the edits were saved / discarded: show the
  // stored curriculum — unless there are unsaved edits, which are kept
  const synced = useMemo(() => (dirty ? undefined : { course }), [course, dirty]);
  useAdopt(synced, (x) => setTree(toTree(x.course)));

  const total = tree.reduce((s, x) => s + x.lessons.length, 0);
  return (
    <section className={styles.box} aria-labelledby="cur-t">
      <div className={styles.boxHead}>
        <h2 id="cur-t">
          سرفصل‌ها <span className={styles.count}>({faDigits(total)} درس)</span>
        </h2>
        {editable && (
          <Button variant="secondary" size="sm" onClick={addSection}>
            <Icon name="layers" size={15} />
            افزودن بخش
          </Button>
        )}
      </div>
      {tree.length === 0 && <p className={styles.small}>هنوز بخشی نداری؛ با «افزودن بخش» شروع کن، بعد درس‌ها رو اضافه کن و ویدیوهاشون رو آپلود کن.</p>}
      <ol className={styles.sections}>
        {tree.map((s, si) => (
          <li key={s.key} className={styles.section}>
            <div className={styles.sectionHead}>
              <span className={styles.sNum}>بخش {faDigits(si + 1)}</span>
              {editable ? (
                <input
                  className={styles.inline}
                  value={s.titleFa}
                  maxLength={300}
                  aria-label={`اسم بخش ${faDigits(si + 1)}`}
                  onChange={(e) => edit((x) => ((x[si].titleFa = e.target.value), x))}
                />
              ) : (
                <strong>{s.titleFa}</strong>
              )}
              {editable && (
                <span className={styles.tools}>
                  <IconBtn icon="chevronUp" label="بخش بالاتر" onClick={() => moveSection(si, -1)} disabled={si === 0} />
                  <IconBtn icon="chevronDown" label="بخش پایین‌تر" onClick={() => moveSection(si, 1)} disabled={si === tree.length - 1} />
                  <IconBtn icon="x" label={`حذف بخش ${s.titleFa}`} onClick={() => removeSection(si)} danger />
                </span>
              )}
            </div>
            <ol className={styles.lessons}>
              {s.lessons.map((l, li) => {
                const srv = l.id ? lessons.get(l.id) : undefined;
                const isOpen = open === l.key;
                return (
                  <li key={l.key} className={`${styles.lesson} ${isOpen ? styles.open : ''}`}>
                    <div className={styles.lessonRow}>
                      {editable ? (
                        <input
                          className={styles.inline}
                          value={l.titleFa}
                          maxLength={300}
                          aria-label="اسم درس"
                          onChange={(e) => edit((x) => ((x[si].lessons[li].titleFa = e.target.value), x))}
                        />
                      ) : (
                        <span>{l.titleFa}</span>
                      )}
                      {l.isFreePreview && <span className={styles.free}>پیش‌نمایش رایگان</span>}
                      <VideoBadge lesson={srv} />
                      {srv?.durationSeconds ? (
                        <span className={`${styles.dur} mono`} dir="ltr">
                          {videoTime(srv.durationSeconds)}
                        </span>
                      ) : lengthUnknown(srv) ? (
                        <span className={styles.dur}>مدت نامعلوم</span>
                      ) : null}
                      <span className={styles.tools}>
                        {editable && (
                          <>
                            <IconBtn icon="chevronUp" label="درس بالاتر" onClick={() => moveLesson(si, li, -1)} disabled={si === 0 && li === 0} />
                            <IconBtn
                              icon="chevronDown"
                              label="درس پایین‌تر"
                              onClick={() => moveLesson(si, li, 1)}
                              disabled={si === tree.length - 1 && li === s.lessons.length - 1}
                            />
                          </>
                        )}
                        <IconBtn
                          icon={isOpen ? 'chevronUp' : 'edit'}
                          label={isOpen ? 'بستن جزئیات درس' : `جزئیات و ویدیوی ${l.titleFa}`}
                          onClick={() => setOpen(isOpen ? null : l.key)}
                          pressed={isOpen}
                        />
                        {editable && <IconBtn icon="x" label={`حذف درس ${l.titleFa}`} onClick={() => removeLesson(si, li)} danger />}
                      </span>
                    </div>
                    {isOpen && (
                      <div className={styles.lessonBody}>
                        {editable ? (
                          <>
                            <Field label="توضیح درس" hint="زیر ویدیو نشون داده می‌شه؛ اختیاری">
                              {({ id, describedBy }) => (
                                <Textarea
                                  id={id}
                                  rows={3}
                                  maxLength={5000}
                                  aria-describedby={describedBy}
                                  value={l.descriptionFa}
                                  onChange={(e) => edit((x) => ((x[si].lessons[li].descriptionFa = e.target.value), x))}
                                />
                              )}
                            </Field>
                            <Checkbox checked={l.isFreePreview} onChange={(v) => edit((x) => ((x[si].lessons[li].isFreePreview = v), x))}>
                              پیش‌نمایش رایگان (همه، حتی بدون ثبت‌نام، می‌بیننش)
                            </Checkbox>
                            {lengthUnknown(srv) && (
                              <Field label="مدت ویدیو (دقیقه)" hint="سیستم نتونست مدت این ویدیو رو بخونه. تا واردش نکنی، دیدن این درس برای تموم شدن دوره حساب نمی‌شه.">
                                {({ id, describedBy }) => (
                                  <Input
                                    id={id}
                                    inputMode="numeric"
                                    ltr
                                    aria-describedby={describedBy}
                                    value={l.minutes}
                                    onChange={(e) => edit((x) => ((x[si].lessons[li].minutes = e.target.value), x))}
                                  />
                                )}
                              </Field>
                            )}
                          </>
                        ) : (
                          l.descriptionFa && <p className={styles.small}>{l.descriptionFa}</p>
                        )}
                        {srv ? (
                          <LessonMedia lesson={srv} editable={editable} onChange={reload} onPreview={() => onPreview(srv)} />
                        ) : (
                          <p className={styles.hint}>
                            <Icon name="alert" size={15} />
                            برای آپلود ویدیو و پیوست، اول سرفصل‌ها رو ذخیره کن.
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {editable && (
              <button type="button" className={styles.addLesson} onClick={() => addLesson(si)}>
                <Icon name="play" size={14} />
                افزودن درس به این بخش
              </button>
            )}
          </li>
        ))}
      </ol>
      {editable && (dirty || err) && (
        <div className={styles.saveBar} role="region" aria-label="ذخیرهٔ سرفصل‌ها">
          <span>{dirty ? 'تغییرهای سرفصل ذخیره نشده' : ''}</span>
          <FormError>{err}</FormError>
          <span className={styles.saveActions}>
            <Button variant="ghost" size="sm" onClick={discard} disabled={busy}>
              برگردوندن
            </Button>
            <Button size="sm" onClick={save} loading={busy}>
              ذخیرهٔ سرفصل‌ها
            </Button>
          </span>
        </div>
      )}
    </section>
  );
}
