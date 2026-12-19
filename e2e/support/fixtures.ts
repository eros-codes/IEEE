import { readFileSync } from 'node:fs';
import { request } from '@playwright/test';
import { sql } from './db';
import { API, BASE, SUPER_ADMIN } from './env';
import { apiAs, logPos, media, nationalCode, otpFor } from './helpers';

/** Signs up a new phone through the API (like the signup page) and returns a client for it. */
export async function register(phone: string, firstNameFa: string, lastNameFa: string, email: string) {
  const ctx = await request.newContext({ baseURL: API + '/', extraHTTPHeaders: { Origin: BASE } });
  const pos = logPos();
  let r = await ctx.post('auth/otp/request', { data: { phone } });
  if (!r.ok()) throw new Error(`otp ${phone}: ${r.status()} ${await r.text()}`);
  r = await ctx.post('auth/otp/verify', { data: { phone, code: await otpFor(phone, pos) } });
  const { signupToken } = await r.json();
  if (!signupToken) throw new Error(`${phone} already exists`);
  r = await ctx.post('auth/register', { data: { signupToken, firstNameFa, lastNameFa, email } });
  if (!r.ok()) throw new Error(`register ${phone}: ${r.status()} ${await r.text()}`);
  const csrf = (await r.json()).csrfToken as string;
  const call = async (method: string, path: string, data: unknown) => {
    const res = await ctx.fetch(path, { method, data, headers: { 'X-CSRF-Token': csrf } });
    if (!res.ok()) throw new Error(`${method} ${path} (${phone}): ${res.status()} ${await res.text()}`);
  };
  return { call, dispose: () => ctx.dispose() };
}

/**
 * People the scenarios refer to by phone:
 * - 09351112255 the instructor (made one by demo-instructor afterwards), 09351112266 a plain user,
 *   09900000001 (from fixtures/seed/demo.ts) a second staff member
 * - six students with a complete profile (education at the University of Tabriz, a dormitory) for membership review
 */
export async function preparePeople() {
  for (const [phone, f, l] of [
    ['09351112255', 'آروین', 'ثقفی'],
    ['09351112266', 'آروین', 'ثقفی'],
  ]) {
    const u = await register(phone, f, l, `u${phone}@example.com`);
    await u.dispose();
  }
  // a role given through the API (not SQL) so the API's 60 s permission cache sees it at once
  const admin = await apiAs(SUPER_ADMIN);
  await admin.call('POST', `admin/users/${await sql("select id from users where phone='09351112255'")}/roles`, { roleKey: 'instructor' });
  // a second staff member (any role) the inbox can refer messages to
  await admin.call('POST', `admin/users/${await sql("select id from users where phone='09900000001'")}/roles`, { roleKey: 'instructor' });
  await admin.dispose();
  const faculty = await sql("select id from faculties where name_fa like '%برق%' order by id limit 1");
  const major = await sql("select m.id from majors m where m.name_fa='مهندسی برق' limit 1");
  const spec = await sql(`select id from specializations where major_id=${major} order by sort_order, id limit 1`);
  const province = await sql("select id from provinces where name_fa='آذربایجان شرقی'");
  const city = await sql(`select id from cities where province_id=${province} and name_fa='تبریز'`);
  const dorm = await sql("select id from dormitories where name_fa='فجر'");
  const students = [
    ['09355071903', 'نگار', 'عباسی'],
    ['09352406547', 'رضا', 'مقدم'],
    ['09356035421', 'سینا', 'رستمی'],
    ['09357191502', 'هانیه', 'شکوری'],
    ['09352182430', 'امید', 'کاظمی'],
    ['09352497525', 'الهام', 'نوری'],
  ];
  let i = 0;
  for (const [phone, f, l] of students) {
    const u = await register(phone, f, l, `s${phone}@example.com`);
    await u.call('PATCH', 'me/profile', { nationalCode: nationalCode('0012345' + String(10 + i++)), birthDate: '2004-07-02' });
    await u.call('PUT', 'me/education', {
      studentStatus: 'tabriz',
      facultyId: faculty,
      majorId: major,
      ...(spec ? { specializationId: spec } : {}),
      degreeLevel: 'bachelor',
      studentId: '40312345',
      entryYear: 1402,
    });
    await u.call('PUT', 'me/residence', { provinceId: province, cityId: city, residency: 'non_native', dormitoryId: dorm, postalCode: '5166612345' });
    await u.dispose();
  }
}

/**
 * Content made through the admin API like an admin would: the demo Python course gets 2 sections / 4 lessons
 * (2 free previews) with a video each, an attachment and a 3-question exam; two published gallery albums.
 */
export async function prepareContent() {
  const api = await apiAs(SUPER_ADMIN);
  const SLUG = 'python-for-electrical-engineers';
  const c = (await api.call('GET', 'admin/courses?pageSize=50')).items.find((x: any) => x.slug === SLUG);
  await api.call('PUT', `admin/courses/${c.id}/curriculum`, {
    sections: [
      {
        titleFa: 'آشنایی و نصب',
        titleEn: 'Getting started',
        lessons: [
          {
            titleFa: 'معرفی دوره',
            titleEn: 'About this course',
            isFreePreview: true,
            descriptionFa: 'این دوره برای کیه و چی یاد می‌گیری.',
            descriptionEn: 'Who this course is for and what you will learn.',
          },
          { titleFa: 'نصب پایتون و VS Code', titleEn: 'Installing Python and VS Code', isFreePreview: true },
        ],
      },
      {
        titleFa: 'مبانی زبان',
        titleEn: 'Language basics',
        lessons: [
          {
            titleFa: 'متغیرها و انواع داده',
            titleEn: 'Variables and data types',
            descriptionFa: 'عدد، رشته، لیست و دیکشنری با مثال‌های مدار.',
            descriptionEn: 'Numbers, strings, lists and dictionaries, with circuit examples.',
          },
          {
            titleFa: 'شرط و حلقه',
            titleEn: 'Conditions and loops',
            descriptionFa: 'شبیه‌سازی یه فیوز ساده که با جریان بیش از حد قطع می‌شه.',
            descriptionEn: 'Simulating a simple fuse that blows on overcurrent.',
          },
        ],
      },
    ],
  });
  const full = await api.call('GET', `admin/courses/${c.id}`);
  const lessons = full.courseSections.flatMap((s: any) => s.courseLessons);
  const video = readFileSync(media('lesson.mp4'));
  for (const [i, l] of lessons.entries()) {
    await api.call('POST', `admin/lessons/${l.id}/video`, undefined, { multipart: { file: { name: `lesson${i + 1}.mp4`, mimeType: 'video/mp4', buffer: video } } });
  }
  const up = await api.call('POST', 'admin/uploads/attachment', undefined, {
    multipart: { file: { name: 'fuse_sim.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') } },
  });
  await api.call('POST', `admin/lessons/${lessons[3].id}/attachments`, { title: 'اسلایدهای درس', fileUrl: up.url });
  await api.call('PUT', `admin/courses/${c.id}/exam`, {
    titleFa: 'آزمون پایانی دوره',
    titleEn: 'Final exam',
    instructionsFa: 'به هر سؤال یک جواب بده؛ جواب‌ها خودکار ذخیره می‌شن.',
    instructionsEn: 'Give one answer to each question; your answers are saved automatically.',
    passingScore: 60,
    timeLimitMinutes: 15,
    maxAttempts: 3,
    shuffleOptions: true,
    isActive: true,
  });
  const exam = await api.call('GET', `admin/courses/${c.id}/exam`);
  for (const [bodyFa, bodyEn, opts, explanationFa, explanationEn] of [
    ['خروجی print(2 ** 3) چیه؟', 'What does print(2 ** 3) output?', [['8'], ['6'], ['9']], 'عملگر ** توان است.', 'The ** operator raises to a power.'],
    [
      'کدوم نوع داده برای ذخیرهٔ ولتاژ ۳.۳ مناسبه؟',
      'Which data type suits storing a voltage of 3.3?',
      [['float'], ['int'], ['bool']],
      'عدد اعشاری با float ذخیره می‌شه.',
      'A decimal number is stored as a float.',
    ],
    [
      'حلقهٔ for i in range(3) چند بار اجرا می‌شه؟',
      'How many times does the loop for i in range(3) run?',
      [
        ['۳ بار', '3 times'],
        ['۲ بار', '2 times'],
        ['۴ بار', '4 times'],
      ],
      'range(3) یعنی ۰، ۱ و ۲.',
      'range(3) means 0, 1 and 2.',
    ],
  ] as const) {
    await api.call('POST', `admin/exams/${exam.id}/questions`, {
      bodyFa,
      bodyEn,
      explanationFa,
      explanationEn,
      options: opts.map((o, k) => ({ bodyFa: o[0], bodyEn: o[1] ?? o[0], isCorrect: k === 0 })),
    });
  }

  // gallery: «IEEE Day 2026» tied to the IEEE Day event (9 photos) and «کارگاه آردوینو» (4 photos), both bilingual
  const ev = (await api.call('GET', 'admin/events?pageSize=50')).items.find((e: any) => e.slug === 'ieee-day-2026');
  const photos = Array.from({ length: 9 }, (_, i) => `p${i + 1}.jpg`);
  for (const [titleFa, titleEn, takenAt, eventId, pics, caption] of [
    ['IEEE Day 2026', 'IEEE Day 2026', '2026-11-19', ev?.id, photos, ['نمایشگاه پروژه‌های دانشجویی', 'Student project fair']],
    ['کارگاه آردوینو', 'Arduino workshop', '2026-01-10', undefined, photos.slice(0, 4), ['تمرین عملی با برد آردوینو', 'Hands-on practice with an Arduino board']],
  ] as const) {
    const a = await api.call('POST', 'admin/gallery/albums', { titleFa, titleEn, takenAt, ...(eventId ? { eventId } : {}) });
    for (const f of pics)
      await api.call('POST', `admin/gallery/albums/${a.id}/photos`, undefined, { multipart: { files: { name: f, mimeType: 'image/jpeg', buffer: readFileSync(media(f)) } } });
    let ph: any[] = [];
    for (let i = 0; i < 120; i++) {
      ph = (await api.call('GET', `admin/gallery/albums/${a.id}`)).photos;
      if (ph.length === pics.length && ph.every((x) => x.status === 'ready')) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    await api.call('PATCH', `admin/gallery/albums/${a.id}`, { titleFa, titleEn, status: 'published' });
    await api.call('PATCH', `admin/gallery/photos/${ph[0].id}`, { captionFa: caption[0], captionEn: caption[1] });
  }
  await api.dispose();
}
