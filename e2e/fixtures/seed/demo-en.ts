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

const EVENTS: Record<string, { titleEn: string; venueEn: string; summaryEn: string; descriptionEn?: string; outcomesEn?: string; sessions?: string[]; sessionVenueEn?: string }> = {
  'ieee-day-2026': {
    titleEn: 'IEEE Day 2026',
    venueEn: 'Vahdat Hall, University of Tabriz',
    summaryEn: 'The yearly IEEE Day celebration with three student branches from north-west Iran: a project fair and an industry panel.',
  },
  'robotabriz-1405': {
    titleEn: 'RoboTabriz robotics competition — finals',
    venueEn: 'Shahid Fahmideh Sports Hall',
    summaryEn: 'Autonomous rescue robots must find the victims on a simulated earthquake field and bring them to a safe zone. Three days, three rounds.',
    descriptionEn:
      '<h3>Rules</h3><ul><li>Robots may be at most 30×30 cm</li><li>Each team has 3 minutes per round</li><li>Points: 100 for each victim found, 200 for reaching the safe zone</li></ul>',
  },
  'kicad-pcb-workshop': {
    titleEn: 'PCB design with KiCad, from scratch',
    venueEn: 'Room 203, ECE Faculty',
    summaryEn: 'From schematic to ordering the board: six hands-on sessions, ending with a complete ESP32 board you design and send off for manufacturing.',
    descriptionEn:
      '<p>This workshop is for students who know circuits but have never designed a board. Each session takes one step of the design process together, with weekly exercises.</p><p>Bring a laptop with <strong>KiCad 8</strong> installed.</p>',
    outcomesEn: 'Drawing professional schematics\nMaking component footprints\nDRC and ERC rules\nTwo-layer routing\nGerber and BOM output\nA real ESP32 project',
    sessions: [
      'Getting started with KiCad and drawing the schematic',
      'Component libraries and footprints',
      'Placement and design rules (DRC)',
      'Routing and copper layers',
      'Gerber output and ordering the board',
      'Final project: an ESP32 board',
    ],
    sessionVenueEn: 'Room 203',
  },
  'ai-in-power-systems-1405': {
    titleEn: 'AI in Power Systems conference',
    venueEn: 'Imam Khomeini Hall, University of Tabriz',
    summaryEn: 'A day with researchers and industry experts on machine learning for load forecasting, fault detection and the smart grid, with a student poster session.',
    descriptionEn: '<p>A one-day conference with talks, a panel and a hands-on workshop. Every participant receives a certificate of attendance.</p>',
    sessions: [
      'Registration and badges',
      'Opening and a talk by the Chair of the IEEE Iran Section',
      'Deep learning for grid load forecasting',
      'Refreshments and posters',
      'Fault detection on transmission lines with AI',
      'Panel: the future of the smart grid in Iran',
      'Lunch',
      'Workshop: load modelling with Python',
      'Closing and best poster awards',
    ],
  },
  'software-career-webinar': {
    titleEn: 'Software engineering careers in industry',
    venueEn: 'Online — link after registration',
    summaryEn: 'From the first interview to becoming senior: three software engineers working at Iranian and international companies share their experience.',
  },
  'sofian-power-plant-visit': {
    titleEn: 'Field trip: Sufian combined-cycle power plant',
    venueEn: 'Leaves from the university main gate',
    summaryEn: 'A one-day visit to the gas and steam units, the control room and the substation, explained by the plant’s engineers. Lunch and transport provided by the branch.',
  },
};
/** the RoboTabriz registration form's questions (their choices are a JSON list with no English column) */
const FORM_LABELS: Record<string, string> = {
  'سطح آشنایی با رباتیک': 'Your robotics experience',
  'بردی که استفاده می‌کنید': 'The board you use',
  'لینک ویدیوی معرفی ربات': 'Link to a video introducing your robot',
  'توضیح کوتاه دربارهٔ ربات': 'A short description of your robot',
};
const COURSE_TAIL =
  '<p>Each session is a short video with an exercise; the exercise files are under each lesson. The course ends with a multiple-choice exam, and a passing score earns a certificate with a verification code.</p>';
const COURSES: Record<string, { titleEn: string; summaryEn: string; outcomesEn: string[]; prerequisitesEn: string }> = {
  'python-for-electrical-engineers': {
    titleEn: 'Python for electrical engineers',
    summaryEn: 'Learn Python from scratch with real electrical-engineering examples, from signal analysis to reading data from a microcontroller.',
    outcomesEn: ['Python fundamentals', 'Working with NumPy and SciPy', 'Professional plots', 'Signal analysis', 'Serial communication with a microcontroller', 'A real project'],
    prerequisitesEn: 'None; just a laptop.',
  },
  'digital-circuits-fpga-vhdl': {
    titleEn: 'Digital circuits and FPGA with VHDL',
    summaryEn: 'From logic gates to a working design on a real FPGA board, written in VHDL.',
    outcomesEn: ['Combinational and sequential design', 'Writing and simulating VHDL', 'State machines', 'Working with Xilinx boards', 'Testbenches', 'An 8-bit processor project'],
    prerequisitesEn: 'The logic circuits course.',
  },
  'esp32-iot': {
    titleEn: 'ESP32 microcontrollers and IoT',
    summaryEn: 'Sensors, Wi-Fi and a small IoT project of your own with the ESP32.',
    outcomesEn: ['Programming the ESP32', 'Reading sensors', 'Wi-Fi and MQTT', 'Storing data on a server', 'A simple dashboard', 'Low power use'],
    prerequisitesEn: 'Basic C.',
  },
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
/** every demo post has the same body around its summary (demo.ts) */
const postBody = (summaryEn: string) =>
  `<p>${summaryEn}</p><h2>What happened?</h2><p>The programme opened with an introduction to the branch, then each team had a few minutes to show its project. There were more questions from the audience than we expected.</p><blockquote>Our aim was for students from three cities to get to know each other and see their projects side by side.</blockquote><p>Photos and slides will be added to this page soon.</p>`;
const CATEGORIES: Record<string, string> = { news: 'Newsletter', notice: 'Notice', 'event-news': 'Event', experience: 'Experience', guide: 'Guide' };
const TEAM_BIOS: Record<string, string> = {
  'علی رضایی':
    'Master’s student in electrical engineering, communications. He has been a branch member since his first year and ran the robotics competitions twice. His bachelor’s project was a software-defined radio receiver, and he now works on array antennas. If you have a question about the competitions or working with the branch, message him.',
  'مریم نوری': 'Computer engineering student; she started the branch’s Python and machine learning workshops.',
  'حسین مرادی': 'Looks after the branch’s infrastructure and website. If something isn’t working, he probably already knows.',
};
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
  'مهندس سارا محمدی': ['Sara Mohammadi', 'Hardware designer, 8 years of experience'],
  'علی رضایی': ['Ali Rezaei', 'Teaching assistant · MSc student in electronics'],
  'دکتر نگار امینی': ['Dr. Negar Amini', 'Faculty member, power systems group'],
  'دکتر پویا شریفی': ['Dr. Pouya Sharifi', 'Machine learning researcher'],
  'دکتر حسین کریمی': ['Dr. Hossein Karimi', 'Chair, IEEE Iran Section'],
  'دکتر رضا کریمی': ['Dr. Reza Karimi', 'Associate professor of computer engineering'],
  'مهندس نیما احمدی': ['Nima Ahmadi', 'Embedded systems developer'],
};
const SPEAKER_BIOS: Record<string, string> = {
  'مهندس سارا محمدی': 'Board designer in the automotive industry; has designed and produced more than 40 multi-layer boards.',
};
const ACHIEVEMENTS: Record<string, [string, string, string]> = {
  'مقام دوم کشوری IEEEXtreme 19': [
    'Second place nationally, IEEEXtreme 19',
    'Second place nationally',
    'A three-person University of Tabriz team in IEEE’s 24-hour programming competition',
  ],
  'مقام اول IEEE Region 8 Student Paper Contest': ['First place, IEEE Region 8 Student Paper Contest', 'First place', 'The paper “Smart monitoring of distribution cable ageing”'],
  'شاخهٔ برتر بخش ایران IEEE': ['IEEE Iran Section Outstanding Branch', 'Outstanding Branch', 'Outstanding Student Branch Award'],
  'مقام سوم مسابقات رباتیک خوارزمی': ['Third place, Kharazmi Robotics Competition', 'Third place', 'A rescue robot in the student league'],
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
const ELECTION_TEXT: Record<string, string> = {
  'council-6': 'Approved branch members can vote for up to 5 of the candidates. Votes are completely secret.',
};
const CANDIDATES: Record<string, [string, string]> = {
  'امیر کاظمی': ['Amir Kazemi', 'Hands-on workshops every month, and an open lab for members.'],
  'مریم نوری': ['Maryam Nouri', 'A more regular magazine and podcast, and inviting graduates to career-path sessions.'],
  'حسین مرادی': ['Hossein Moradi', 'Competition teams for IEEEXtreme and robotics from the start of term.'],
  'سارا اکبری': ['Sara Akbari', 'Working with the branches of other universities in north-west Iran.'],
  'پارسا قاسمی': ['Parsa Ghasemi', 'A branch website and app, and video recordings of every workshop.'],
  'نرگس جعفری': ['Narges Jafari', 'Finding sponsors so that more events can be free.'],
  'علیرضا نظری': ['Alireza Nazari', 'A newcomers’ committee: guiding first-year students from day one.'],
};
const PUBLICATIONS: Record<string, string> = {
  voltage: 'The scientific magazine of the IEEE Student Branch at the University of Tabriz',
  jaryan: 'The branch’s podcast: conversations with engineers about their careers',
};
/** the demo participants (phones 0990000xxxx and 0990001xxxx), by Persian name */
const PEOPLE: Record<string, [string, string]> = {
  'کیان رحیمی': ['Kian', 'Rahimi'],
  'ترانه جعفری': ['Taraneh', 'Jafari'],
  'آرش قاسمی': ['Arash', 'Ghasemi'],
  'نازنین حیدری': ['Nazanin', 'Heydari'],
  'بردیا صالحی': ['Bardia', 'Salehi'],
  'پریا نوروزی': ['Parya', 'Nowruzi'],
  'سینا کاظمی': ['Sina', 'Kazemi'],
  'هستی مرادی': ['Hasti', 'Moradi'],
  'امید یزدانی': ['Omid', 'Yazdani'],
  'سارا فرهادی': ['Sara', 'Farhadi'],
  'مهدی نیک‌نام': ['Mahdi', 'Niknam'],
  'الناز شریفی': ['Elnaz', 'Sharifi'],
  'پارسا رستمی': ['Parsa', 'Rostami'],
  'یاسمن عباسی': ['Yasaman', 'Abbasi'],
  'نیما اکبری': ['Nima', 'Akbari'],
  'رها کریمی': ['Raha', 'Karimi'],
};
const SPONSORS: Record<string, string> = {
  'شرکت توزیع برق تبریز': 'Tabriz Electricity Distribution Co.',
  'ربات‌سازان آذر': 'Azar Robotics',
  'الکترو پارس': 'Electro Pars',
  'نوآوران شبکه': 'Network Innovators',
  'پارک علم و فناوری آذربایجان شرقی': 'East Azerbaijan Science & Technology Park',
  'رادیو دانشگاه': 'University Radio',
};
/** the same in both languages */
const SAME_IN_ENGLISH = ['site.founded_year', 'site.email', 'site.telegram', 'site.instagram', 'home.stat_members'];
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
    count(await prisma.event.updateMany({ where: { slug, summaryEn: null }, data: { summaryEn: v.summaryEn } }));
    if (v.descriptionEn) count(await prisma.event.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn: v.descriptionEn } }));
    if (v.outcomesEn) count(await prisma.event.updateMany({ where: { slug, outcomesEn: null }, data: { outcomesEn: v.outcomesEn } }));
    // sessions in their order
    const sessions = await prisma.eventSession.findMany({ where: { event: { slug } }, orderBy: { sortOrder: 'asc' }, select: { id: true, venueFa: true } });
    for (const [i, s] of sessions.entries()) {
      if (v.sessions?.[i]) count(await prisma.eventSession.updateMany({ where: { id: s.id, titleEn: null }, data: { titleEn: v.sessions[i] } }));
      if (s.venueFa && v.sessionVenueEn) count(await prisma.eventSession.updateMany({ where: { id: s.id, venueEn: null }, data: { venueEn: v.sessionVenueEn } }));
    }
  }
  for (const [labelFa, labelEn] of Object.entries(FORM_LABELS)) count(await prisma.eventFormField.updateMany({ where: { labelFa, labelEn: null }, data: { labelEn } }));
  for (const [slug, v] of Object.entries(COURSES)) {
    count(await prisma.course.updateMany({ where: { slug, titleEn: null }, data: { titleEn: v.titleEn } }));
    count(await prisma.course.updateMany({ where: { slug, summaryEn: null }, data: { summaryEn: v.summaryEn } }));
    count(await prisma.course.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn: `<p>${v.summaryEn}</p>${COURSE_TAIL}` } }));
    count(await prisma.course.updateMany({ where: { slug, outcomesEn: null }, data: { outcomesEn: v.outcomesEn.join('\n') } }));
    count(await prisma.course.updateMany({ where: { slug, prerequisitesEn: null }, data: { prerequisitesEn: v.prerequisitesEn } }));
  }
  for (const [slug, v] of Object.entries(POSTS)) {
    count(await prisma.post.updateMany({ where: { slug, titleEn: null }, data: { titleEn: v.titleEn } }));
    count(await prisma.post.updateMany({ where: { slug, summaryEn: null }, data: { summaryEn: v.summaryEn } }));
    count(await prisma.post.updateMany({ where: { slug, bodyEn: null }, data: { bodyEn: postBody(v.summaryEn) } }));
  }
  for (const [slug, nameEn] of Object.entries(CATEGORIES)) count(await prisma.postCategory.updateMany({ where: { slug, nameEn: null }, data: { nameEn } }));
  for (const [fa, [name, pos]] of Object.entries(TEAM)) {
    count(await prisma.teamMember.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: name } }));
    count(await prisma.teamMember.updateMany({ where: { fullNameFa: fa, positionEn: null }, data: { positionEn: pos } }));
    if (TEAM_BIOS[fa]) count(await prisma.teamMember.updateMany({ where: { fullNameFa: fa, bioEn: null, bioFa: { not: null } }, data: { bioEn: TEAM_BIOS[fa] } }));
  }
  for (const [fa, [name, headline]] of Object.entries(SPEAKERS)) {
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: name } }));
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, headlineEn: null }, data: { headlineEn: headline } }));
    if (SPEAKER_BIOS[fa]) count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, bioEn: null, bioFa: { not: null } }, data: { bioEn: SPEAKER_BIOS[fa] } }));
  }
  for (const [fa, [title, rank, desc]] of Object.entries(ACHIEVEMENTS)) {
    count(await prisma.achievement.updateMany({ where: { titleFa: fa, titleEn: null }, data: { titleEn: title } }));
    count(await prisma.achievement.updateMany({ where: { titleFa: fa, rankLabelEn: null }, data: { rankLabelEn: rank } }));
    count(await prisma.achievement.updateMany({ where: { titleFa: fa, descriptionEn: null }, data: { descriptionEn: desc } }));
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
  for (const [slug, descriptionEn] of Object.entries(ELECTION_TEXT)) count(await prisma.election.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn } }));
  for (const [fa, [name, statement]] of Object.entries(CANDIDATES)) {
    count(await prisma.electionCandidate.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: name } }));
    count(await prisma.electionCandidate.updateMany({ where: { fullNameFa: fa, statementEn: null, statementFa: { not: null } }, data: { statementEn: statement } }));
  }
  for (const [slug, descriptionEn] of Object.entries(PUBLICATIONS)) count(await prisma.publication.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn } }));
  for (const [fa, [first, last]] of Object.entries(PEOPLE)) {
    const [firstNameFa, lastNameFa] = fa.split(' ');
    count(await prisma.user.updateMany({ where: { firstNameFa, lastNameFa, phone: { startsWith: '099000' }, firstNameEn: null }, data: { firstNameEn: first, lastNameEn: last } }));
  }
  for (const settingKey of SAME_IN_ENGLISH) {
    const s = await prisma.siteSetting.findUnique({ where: { settingKey } });
    if (s?.valueFa && !s.valueEn) count(await prisma.siteSetting.updateMany({ where: { settingKey, valueEn: null }, data: { valueEn: s.valueFa } }));
  }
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
