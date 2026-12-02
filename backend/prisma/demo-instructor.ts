/**
 * Makes one user an instructor so the instructor panel (/teach) can be tried before the admin panel exists:
 * gives them the «مدرس» role, links them to the speaker of the demo Python course (مهندس سارا محمدی) and sets
 * their revenue share on that course to 40%.
 *
 *   npm run db:demo-instructor -w backend              # demo user 09900000001
 *   npm run db:demo-instructor -w backend -- 0912xxxxxxx
 *
 * Development only. Safe to run again; it never unlinks a speaker that already belongs to someone else.
 */
import 'dotenv/config';
import { pgAdapter } from '../src/prisma/adapter';
import { PrismaClient } from '../src/generated/prisma/client';

if (process.env.NODE_ENV === 'production') {
  console.error('db:demo-instructor is for development databases only');
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) });
const COURSE = 'python-for-electrical-engineers';

async function main() {
  const phone = process.argv[2] ?? '09900000001';
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) throw new Error(`No user with phone ${phone} (run db:demo, or sign up with that number first)`);
  const role = await prisma.role.findUnique({ where: { roleKey: 'instructor' } });
  if (!role) throw new Error('Run npm run db:seed first (it creates the roles)');
  const course = await prisma.course.findUnique({ where: { slug: COURSE }, include: { courseInstructors: { include: { speaker: true } } } });
  if (!course) throw new Error(`Course ${COURSE} not found (run db:demo first)`);

  if (!(await prisma.userRole.findFirst({ where: { userId: user.id, roleId: role.id } }))) await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });

  const mine = await prisma.speaker.findFirst({ where: { userId: user.id } });
  let speaker = mine;
  if (!speaker) {
    const free = course.courseInstructors.find((i) => !i.speaker.userId)?.speaker;
    if (!free) throw new Error(`Every instructor of ${COURSE} is already linked to another user`);
    speaker = await prisma.speaker.update({ where: { id: free.id }, data: { userId: user.id } });
  }
  const link = course.courseInstructors.find((i) => i.speakerId === speaker.id);
  if (link) await prisma.courseInstructor.update({ where: { id: link.id }, data: { canEdit: true, revenueSharePercent: link.revenueSharePercent ?? 40 } });
  else await prisma.courseInstructor.create({ data: { courseId: course.id, speakerId: speaker.id, canEdit: true, revenueSharePercent: 40 } });

  console.log(`${phone} is now an instructor (speaker «${speaker.fullNameFa}», ${COURSE}). Sign in again and open /teach.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
