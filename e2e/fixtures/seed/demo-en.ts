/**
 * English text for the demo content, so the English landing (/en) has something to show. Fills only fields that are
 * still empty, matched by slug or Persian name, so it never overwrites what an admin wrote. demo.ts runs it at the
 * end; on a database that already has the demo content:
 *
 *   (run by the UI tests' setup, through demo.ts)
 *
 * Development only.
 */
import 'dotenv/config';
import { createHmac } from 'node:crypto';
import { pgAdapter } from '../../../backend/src/prisma/adapter';
import { PrismaClient } from '../../../backend/src/generated/prisma/client';

type Db = PrismaClient;

const EVENTS: Record<string, { titleEn: string; venueEn: string; summaryEn?: string }> = {
  'ieee-day-2026': { titleEn: 'IEEE Day 2026', venueEn: 'Vahdat Hall, University of Tabriz' },
  'robotabriz-1405': { titleEn: 'RoboTabriz robotics competition — finals', venueEn: 'Shahid Fahmideh Sports Hall' },
  'kicad-pcb-workshop': { titleEn: 'PCB design with KiCad, from scratch', venueEn: 'Room 203, ECE Faculty' },
  'ai-in-power-systems-1405': { titleEn: 'AI in Power Systems conference', venueEn: 'Imam Khomeini Hall, University of Tabriz' },
  'software-career-webinar': { titleEn: 'Software engineering careers in industry', venueEn: 'Online — link after registration' },
  'sofian-power-plant-visit': { titleEn: 'Field trip: Sufian combined-cycle power plant', venueEn: 'Leaves from the university main gate' },
};
const COURSES: Record<string, { titleEn: string; summaryEn: string }> = {
  'python-for-electrical-engineers': {
    titleEn: 'Python for electrical engineers',
    summaryEn: 'Learn Python from scratch with real electrical-engineering examples, from signal analysis to reading data from a microcontroller.',
  },
  'digital-circuits-fpga-vhdl': { titleEn: 'Digital circuits and FPGA with VHDL', summaryEn: 'From logic gates to a working design on a real FPGA board, written in VHDL.' },
  'esp32-iot': { titleEn: 'ESP32 microcontrollers and IoT', summaryEn: 'Sensors, Wi-Fi and a small IoT project of your own with the ESP32.' },
};
const POSTS: Record<string, { titleEn: string; summaryEn: string }> = {
  'ieee-day-2026-report': {
    titleEn: '300 students celebrated IEEE Day',
    summaryEn: 'For the first time, three student branches from north-west Iran held IEEE Day together — from a project fair to an industry panel.',
  },
  'council-5-results': { titleEn: 'Final results of the term-5 council election announced', summaryEn: 'Members elected the five members of the term-5 central council.' },
  'voltage-12-released': { titleEn: 'Issue 12 of Voltage is out', summaryEn: "This issue's special: renewable energy." },
  'committee-call-1405': {
    titleEn: 'Call for officers: education and media committees',
    summaryEn: "If you'd like to help run events and make content, fill in the volunteer form.",
  },
  'why-try-fpga': { titleEn: 'Why everyone should try an FPGA once', summaryEn: 'From the first blinking LED to a tiny processor: what FPGAs teach you about hardware.' },
  'internship-diary': { titleEn: 'My internship at a chip company', summaryEn: 'Three summer months on a design-verification team: what I expected and what I learned.' },
  'choosing-a-specialization': {
    titleEn: 'Choosing a specialization: a guide for new EE students',
    summaryEn: 'Power, control, electronics or communications? A few questions to ask yourself first.',
  },
};
const CATEGORIES: Record<string, string> = { news: 'Newsletter', notice: 'Notice', 'event-news': 'Event', experience: 'Experience', guide: 'Guide' };
const TEAM: Record<string, [string, string]> = {
  'علی رضایی': ['Ali Rezaei', 'Chair'],
  'مریم نوری': ['Maryam Nouri', 'Vice chair'],
  'امیر کاظمی': ['Amir Kazemi', 'Education officer'],
  'زهرا صادقی': ['Zahra Sadeghi', 'Media & magazine officer'],
  'حسین مرادی': ['Hossein Moradi', 'Technical officer'],
  'علیرضا نظری': ['Alireza Nazari', 'Education officer'],
  'نرگس جعفری': ['Narges Jafari', 'Public relations officer'],
  'محمد حسینی': ['Mohammad Hosseini', 'Treasurer'],
  'سارا اکبری': ['Sara Akbari', 'Events officer'],
  'پارسا قاسمی': ['Parsa Ghasemi', 'Web officer'],
  'نیلوفر کریمی': ['Niloufar Karimi', 'Magazine officer'],
};
const SPEAKERS: Record<string, [string, string]> = {
  'مهندس سارا محمدی': ['Sara Mohammadi', 'Software developer in the power industry'],
  'علی رضایی': ['Ali Rezaei', 'Teaching assistant · MSc student in electronics'],
  'دکتر نگار امینی': ['Dr. Negar Amini', 'Faculty member, power systems group'],
  'دکتر پویا شریفی': ['Dr. Pouya Sharifi', 'Machine learning researcher'],
  'دکتر حسین کریمی': ['Dr. Hossein Karimi', 'Chair, IEEE Iran Section'],
  'دکتر رضا کریمی': ['Dr. Reza Karimi', 'Associate professor of computer engineering'],
  'مهندس نیما احمدی': ['Nima Ahmadi', 'Embedded systems developer'],
};
const ACHIEVEMENTS: Record<string, [string, string]> = {
  'مقام دوم کشوری IEEEXtreme 19': ['Second place nationally, IEEEXtreme 19', 'Second place nationally'],
  'مقام اول IEEE Region 8 Student Paper Contest': ['First place, IEEE Region 8 Student Paper Contest', 'First place'],
  'شاخهٔ برتر بخش ایران IEEE': ['IEEE Iran Section Outstanding Branch', 'Outstanding Branch'],
  'مقام سوم مسابقات رباتیک خوارزمی': ['Third place, Kharazmi Robotics Competition', 'Third place'],
};
const ISSUES: Record<string, [string, string]> = {
  'voltage-12': ['Renewable energy special', 'From rooftop solar panels to smart grids: eleven articles by students and faculty.'],
  'voltage-11': ['AI at the edge', 'Issue 11: AI at the edge — articles, interviews and student projects.'],
  'voltage-10': ['Semiconductors in Iran', 'Issue 10: semiconductors in Iran — articles, interviews and student projects.'],
  'voltage-9': ['Smart grids', 'Issue 9: smart grids — articles, interviews and student projects.'],
  'voltage-8': ['Student robotics', 'Issue 8: student robotics — articles, interviews and student projects.'],
};
const EPISODES: Record<string, [string, string]> = {
  'jaryan-7': ['From the classroom to a first job in semiconductors', 'A Tabriz EE graduate on landing her first job as a chip designer.'],
  'jaryan-6': ['Engineering in ancient wars', 'A group conversation about the engineering behind ancient siege machines.'],
  'jaryan-5': ['A hardware startup — is it possible?', 'What it takes to build and sell a hardware product in Iran.'],
  'jaryan-4': ['Life as a power-systems PhD student', 'Research, teaching and everything in between.'],
};
const ELECTIONS: Record<string, string> = { 'council-6': 'Central council election — term 6', 'council-5': 'Central council election — term 5' };
const SPONSORS: Record<string, string> = {
  'شرکت توزیع برق تبریز': 'Tabriz Electricity Distribution Co.',
  'ربات‌سازان آذر': 'Azar Robotics',
  'الکترو پارس': 'Electro Pars',
  'نوآوران شبکه': 'Network Innovators',
  'پارک علم و فناوری آذربایجان شرقی': 'East Azerbaijan Science & Technology Park',
  'رادیو دانشگاه': 'University Radio',
};
const SETTINGS: Record<string, string> = {
  'site.address': 'Faculty of Electrical & Computer Engineering, 29 Bahman Blvd, Tabriz',
  'site.office_hours': 'Saturday to Wednesday, 10:00–14:00',
};

export async function addEnglish(prisma: Db) {
  let n = 0;
  const count = (r: { count: number }) => (n += r.count);
  for (const [slug, v] of Object.entries(EVENTS)) {
    count(await prisma.event.updateMany({ where: { slug, titleEn: null }, data: { titleEn: v.titleEn } }));
    count(await prisma.event.updateMany({ where: { slug, venueEn: null }, data: { venueEn: v.venueEn } }));
  }
  for (const [slug, v] of Object.entries(COURSES)) {
    count(await prisma.course.updateMany({ where: { slug, titleEn: null }, data: { titleEn: v.titleEn } }));
    count(await prisma.course.updateMany({ where: { slug, summaryEn: null }, data: { summaryEn: v.summaryEn } }));
  }
  // one post with its whole text in English (the others fall back to the summary and a link to the Persian article)
  count(
    await prisma.post.updateMany({
      where: { slug: 'ieee-day-2026-report', bodyEn: null },
      data: {
        bodyEn:
          '<p>For the first time, three student branches from north-west Iran held IEEE Day together.</p><h2>The programme</h2><p>A project fair, an industry panel and a cake.</p>',
      },
    }),
  );
  for (const [slug, v] of Object.entries(POSTS)) {
    count(await prisma.post.updateMany({ where: { slug, titleEn: null }, data: { titleEn: v.titleEn } }));
    count(await prisma.post.updateMany({ where: { slug, summaryEn: null }, data: { summaryEn: v.summaryEn } }));
  }
  for (const [slug, nameEn] of Object.entries(CATEGORIES)) count(await prisma.postCategory.updateMany({ where: { slug, nameEn: null }, data: { nameEn } }));
  for (const [fa, [name, pos]] of Object.entries(TEAM)) {
    count(await prisma.teamMember.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: name } }));
    count(await prisma.teamMember.updateMany({ where: { fullNameFa: fa, positionEn: null }, data: { positionEn: pos } }));
  }
  for (const [fa, [name, headline]] of Object.entries(SPEAKERS)) {
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: name } }));
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, headlineEn: null }, data: { headlineEn: headline } }));
  }
  for (const [fa, [title, rank]] of Object.entries(ACHIEVEMENTS)) {
    count(await prisma.achievement.updateMany({ where: { titleFa: fa, titleEn: null }, data: { titleEn: title } }));
    count(await prisma.achievement.updateMany({ where: { titleFa: fa, rankLabelEn: null }, data: { rankLabelEn: rank } }));
  }
  for (const [slug, [title, desc]] of Object.entries(ISSUES)) {
    count(await prisma.publicationIssue.updateMany({ where: { slug, titleEn: null }, data: { titleEn: title } }));
    count(await prisma.publicationIssue.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn: desc } }));
  }
  for (const [slug, [title, desc]] of Object.entries(EPISODES)) {
    count(await prisma.podcastEpisode.updateMany({ where: { slug, titleEn: null }, data: { titleEn: title } }));
    count(await prisma.podcastEpisode.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn: desc } }));
  }
  for (const [slug, titleEn] of Object.entries(ELECTIONS)) count(await prisma.election.updateMany({ where: { slug, titleEn: null }, data: { titleEn } }));
  for (const [fa, nameEn] of Object.entries(SPONSORS)) count(await prisma.sponsor.updateMany({ where: { nameFa: fa, nameEn: null }, data: { nameEn } }));
  for (const [settingKey, valueEn] of Object.entries(SETTINGS)) count(await prisma.siteSetting.updateMany({ where: { settingKey, valueEn: null }, data: { valueEn } }));
  // the demo's deadline banner
  count(
    await prisma.banner.updateMany({
      where: { kind: 'deadline', titleFa: 'پوسترت رو توی همایش نشون بده', titleEn: null },
      data: {
        tagEn: 'Call for posters · AI in Power Systems conference',
        titleEn: 'Show your poster at the conference',
        bodyEn: 'Send your abstract — the top 10 posters are shown at the conference and win prizes.',
        buttonLabelEn: 'Submit abstract',
        secondaryLabelEn: 'Conference details',
        countdownLabelEn: 'Until the deadline',
      },
    }),
  );
  return n;
}

/** Asks the running site to drop its cached pages (same signed call the API makes after an admin edit). */
async function refreshSite() {
  const url = process.env.FRONTEND_REVALIDATE_URL;
  const secret = process.env.FRONTEND_REVALIDATE_SECRET;
  if (!url || !secret) return 'FRONTEND_REVALIDATE_URL is not set: the site picks the text up within an hour.';
  const body = JSON.stringify({ tags: ['events', 'courses', 'posts', 'team', 'speakers', 'achievements', 'publications', 'podcasts', 'elections', 'sponsors', 'site'] });
  const ts = Math.floor(Date.now() / 1000);
  const sig = `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-ieee-signature': sig }, body, signal: AbortSignal.timeout(8000) });
    return r.ok ? 'The site was told to refresh its pages.' : `The site answered ${r.status}; it picks the text up within an hour.`;
  } catch {
    return 'The site is not running; it shows the new text when it starts.';
  }
}

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    console.error('the test fixtures are for development databases only');
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) });
  addEnglish(prisma)
    .then(async (n) => {
      console.log(
        n
          ? `English text added (${n} fields). The English landing is at /en.`
          : 'Nothing changed: either this database has no demo content (run fixtures/seed/demo.ts first) or its English text is already filled in.',
      );
      if (n) console.log(await refreshSite());
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
