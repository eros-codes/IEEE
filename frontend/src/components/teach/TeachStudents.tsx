'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api, errorText } from '@/lib/api';
import { faDigits, formatJalali, timeAgo, toLatinDigits } from '@/lib/fa';
import { can, type AdminExam, type Funnel, type StudentRow } from '@/lib/teaching';
import { PageHead } from '@/components/account/AccountShell';
import { Pagination } from '@/components/site/Pagination';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading, Spinner } from '@/components/ui/Spinner';
import { CoursePicker, useCourseParam } from './CoursePicker';
import { Failed, Progress, useTeaching } from './TeachDashboard';
import t from './teach.module.css';
import styles from './TeachStudents.module.css';

interface Page {
  items: StudentRow[];
  total: number;
  page: number;
  pages: number;
  funnel: Funnel;
}
const PAGE = 20;
const name = (r: StudentRow) => `${r.user.firstNameFa} ${r.user.lastNameFa}`.trim();

/** «دانشجوها»: one course's students (names only; no contact details), its learning funnel and the questions students miss most. */
export function TeachStudents() {
  const { user } = useAuth();
  const { data, failed, load } = useTeaching();
  const { course, params, setQuery } = useCourseParam(data?.courses);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [rows, setRows] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => setText(q), [q]);
  // typing searches after a short pause, from the first page
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => setQuery({ q: text.trim() || null, page: null }), 400);
    return () => clearTimeout(timer);
  }, [text, q, setQuery]);

  useEffect(() => {
    if (!course) return;
    let live = true;
    setErr(null);
    api<Page>(`/admin/courses/${course.id}/students?page=${page}&pageSize=${PAGE}${q ? `&q=${encodeURIComponent(q)}` : ''}`)
      .then((r) => live && setRows(r))
      .catch((e) => live && setErr(errorText(e)));
    return () => {
      live = false;
    };
  }, [course, page, q, tick]);

  if (failed) return <Failed text={failed} retry={load} />;
  if (!data || !user) return <Loading />;
  const courses = data.courses;
  if (!course)
    return (
      <>
        <PageHead title="دانشجوها" />
        <div className={t.empty}>
          <Icon name="users" size={28} />
          <p>هنوز دوره‌ای نداری که دانشجو داشته باشه.</p>
        </div>
      </>
    );

  const href = (p: number) => {
    const s = new URLSearchParams(params.toString());
    if (p > 1) s.set('page', String(p));
    else s.delete('page');
    return `/teach/students?${s}`;
  };
  return (
    <>
      <PageHead title="دانشجوها" />
      <CoursePicker courses={courses} value={course.id} onChange={(id) => (setRows(null), setQuery({ course: id, page: null, q: null }, true))}>
        <div className={styles.search}>
          <Icon name="search" size={16} />
          <Input type="search" placeholder="جستجوی نام دانشجو" aria-label="جستجوی نام دانشجو" value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
        </div>
        <CsvButton courseId={course.id} title={course.titleFa} disabled={!rows?.total} />
      </CoursePicker>

      <div className={styles.grid}>
        <div className={styles.main}>
          {err ? (
            <Failed text={err} retry={() => setTick((n) => n + 1)} />
          ) : !rows ? (
            <Loading />
          ) : rows.items.length === 0 ? (
            <div className={t.empty}>
              <Icon name="users" size={28} />
              <p>{q ? `دانشجویی با «${q}» پیدا نشد.` : 'این دوره هنوز دانشجو نداره.'}</p>
            </div>
          ) : (
            <>
              <div className={t.tableWrap}>
                <table className={t.table}>
                  <caption className="sr-only">دانشجوهای {course.titleFa}</caption>
                  <thead>
                    <tr>
                      <th scope="col">دانشجو</th>
                      <th scope="col">ثبت‌نام</th>
                      <th scope="col">پیشرفت</th>
                      <th scope="col">آزمون</th>
                      <th scope="col">آخرین فعالیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.items.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <span className={t.person}>
                            {r.user.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.user.avatarUrl} alt="" />
                            ) : (
                              <span aria-hidden="true">{r.user.firstNameFa.slice(0, 1)}</span>
                            )}
                            {name(r)}
                          </span>
                        </td>
                        <td>{formatJalali(r.enrolledAt)}</td>
                        <td>
                          <Progress value={r.progressPercent} />
                        </td>
                        <td>
                          <ExamCell r={r} />
                        </td>
                        <td className={styles.when}>{r.lastActivityAt ? timeAgo(r.lastActivityAt) : 'شروع نکرده'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.foot}>
                <span>
                  {faDigits(rows.total)} دانشجو{q ? ` با «${q}»` : ''}
                </span>
                <Pagination page={rows.page} pages={rows.pages} href={href} />
              </div>
            </>
          )}
          <p className={styles.privacy}>
            <Icon name="shield" size={14} />
            شماره تماس و اطلاعات شخصی دانشجوها برای مدرس نمایش داده نمی‌شه.
          </p>
        </div>
        <aside className={styles.side}>
          {rows && <FunnelBox funnel={rows.funnel} title={course.titleFa} />}
          {can(user, 'exams.manage_own') && <Hardest courseId={course.id} />}
        </aside>
      </div>
    </>
  );
}

function ExamCell({ r }: { r: StudentRow }) {
  if (!r.attempts) return <Pill tone="muted">{r.progressPercent >= 100 ? 'هنوز شرکت نکرده' : '—'}</Pill>;
  return (
    <Pill tone={r.passed ? 'ok' : 'danger'}>
      {r.passed ? 'قبول' : 'رد'} · {faDigits(r.bestScore ?? 0)}٪{r.attempts > 1 ? ` (${faDigits(r.attempts)} بار)` : ''}
    </Pill>
  );
}

const STEPS: [keyof Funnel, string][] = [
  ['enrolled', 'ثبت‌نام'],
  ['started', 'شروع دوره'],
  ['half', 'نیمهٔ دوره'],
  ['videosDone', 'پایان ویدیوها'],
  ['passed', 'قبولی در آزمون'],
];

function FunnelBox({ funnel, title }: { funnel: Funnel; title: string }) {
  const top = Math.max(funnel.enrolled, 1);
  return (
    <section className={styles.box} aria-labelledby="funnel-t">
      <h2 id="funnel-t">
        قیف یادگیری <span>— {title}</span>
      </h2>
      <ul className={styles.funnel}>
        {STEPS.map(([k, label]) => (
          <li key={k}>
            <span className={styles.fLabel}>
              {label}
              <b>{faDigits(funnel[k])}</b>
            </span>
            <span className={styles.fBar} aria-hidden="true">
              <i style={{ width: `${(funnel[k] / top) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Questions with the lowest share of right answers, once at least 3 students have answered them. */
function Hardest({ courseId }: { courseId: string }) {
  const [list, setList] = useState<{ id: string; body: string; rate: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    api<AdminExam | null>(`/admin/courses/${courseId}/exam`)
      .then((e) => {
        if (!live) return;
        const qs = (e?.examQuestions ?? [])
          .filter((x) => x.stats.answered >= 3)
          .map((x) => ({ id: x.id, body: x.bodyFa, rate: Math.round((x.stats.correct * 100) / x.stats.answered) }))
          .sort((a, b) => a.rate - b.rate)
          .slice(0, 5);
        setList(qs);
      })
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [courseId]);
  if (!list?.length) return null;
  return (
    <section className={styles.box} aria-labelledby="hard-t">
      <h2 id="hard-t">سخت‌ترین سؤال‌ها</h2>
      <ul className={styles.hard}>
        {list.map((x) => (
          <li key={x.id}>
            <span>{x.body}</span>
            <b className={x.rate < 50 ? styles.low : undefined}>{faDigits(x.rate)}٪ درست</b>
          </li>
        ))}
      </ul>
      <Link href={`/teach/exam?course=${courseId}`} className={t.rowLink}>
        بازبینی سؤال‌ها
      </Link>
    </section>
  );
}

/** Every student of the course as a CSV that Excel opens with Persian intact (UTF-8 with a BOM). */
function CsvButton({ courseId, title, disabled }: { courseId: string; title: string; disabled: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);

  const run = async () => {
    setBusy(true);
    try {
      const all: StudentRow[] = [];
      for (let p = 1; ; p++) {
        const r = await api<Page>(`/admin/courses/${courseId}/students?page=${p}&pageSize=100`);
        all.push(...r.items);
        if (stop.current) return;
        if (p >= r.pages) break;
      }
      const cell = (v: string | number) => {
        const s = String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        ['نام', 'ثبت‌نام', 'پیشرفت ٪', 'بهترین نمره ٪', 'نتیجه', 'دفعات آزمون', 'آخرین فعالیت'],
        ...all.map((r) => [name(r), toLatinDigits(formatJalali(r.enrolledAt)), r.progressPercent, r.bestScore ?? '', r.attempts ? (r.passed ? 'قبول' : 'رد') : '', r.attempts, r.lastActivityAt ? toLatinDigits(formatJalali(r.lastActivityAt)) : '']),
      ];
      const blob = new Blob(['﻿' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `students-${title.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      if (!stop.current) setBusy(false);
    }
  };
  return (
    <Button variant="secondary" onClick={run} disabled={disabled || busy}>
      {busy ? <Spinner size={16} /> : <Icon name="download" size={16} />}
      خروجی Excel
    </Button>
  );
}
