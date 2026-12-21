import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged, toBigInt } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AchievementDto, BannerDto, FaqDto, type FaqPage, ReorderDto, SpeakerDto, SpeakerQuery, SponsorDto, TeamGroupDto, TeamMemberDto } from './site.dto';
/** The one banner the site shows right now (lowest priority, then newest). */
export const liveBannerWhere = (now = new Date()): Prisma.BannerWhereInput => ({
  isActive: true,
  AND: [
    { OR: [{ showFrom: null }, { showFrom: { lte: now } }] },
    { OR: [{ showUntil: null }, { showUntil: { gt: now } }] },
    { OR: [{ countdownTo: null }, { countdownTo: { gt: now } }] },
  ],
});
export function checkBanner(d: BannerDto) {
  if (d.kind === 'release' && d.countdownTo) throw badRequest('banner_countdown', 'بنر «انتشار» شمارش معکوس ندارد');
  if (d.showFrom && d.showUntil && d.showUntil <= d.showFrom) throw badRequest('banner_window', 'پایان نمایش باید بعد از شروعش باشد');
  for (const [k, v] of [
    ['linkUrl', d.linkUrl],
    ['secondaryUrl', d.secondaryUrl],
  ] as const)
    if (v && !LINK_RE.test(v)) throw badRequest('banner_link', 'لینک باید آدرس کامل یا مسیری مثل /events/... باشد', { field: k });
  if (d.buttonLabelFa && !d.linkUrl) throw badRequest('banner_link', 'دکمه بدون لینک است', { field: 'linkUrl' });
  if (d.secondaryLabelFa && !d.secondaryUrl) throw badRequest('banner_link', 'دکمهٔ دوم بدون لینک است', { field: 'secondaryUrl' });
}
export const LINK_RE = /^(https?:\/\/\S+|\/[^\s]*)$/;
/** payout IBAN / holder are phase 4 (instructor earnings) and never leave through these endpoints */
export const SPEAKER_PUBLIC = {
  id: true,
  fullNameFa: true,
  fullNameEn: true,
  headlineFa: true,
  headlineEn: true,
  bioFa: true,
  bioEn: true,
  photoUrl: true,
  linkedinUrl: true,
} as const;

/** What the site shows of a team member: a list of what's public, so a column added later stays private (email, account). */
const TEAM_PUBLIC = {
  id: true,
  fullNameFa: true,
  fullNameEn: true,
  positionFa: true,
  positionEn: true,
  committeeFa: true,
  committeeEn: true,
  bioFa: true,
  bioEn: true,
  photoUrl: true,
  linkedinUrl: true,
  githubUrl: true,
  sortOrder: true,
} satisfies Prisma.TeamMemberSelect;

/** Events the public site shows (events.service PUBLIC; kept here to avoid a module cycle: events imports content). */
const PUBLIC_EVENT = { status: { in: ['published', 'cancelled'] }, archivedAt: null } satisfies Prisma.EventWhereInput;

/** A link into the elections section (/elections, /en/elections, or an absolute link to it). */
const ELECTIONS_LINK = /^(https?:\/\/[^/]+)?(\/en)?\/elections(?=[/?#]|$)/;
const toElections = (url: string | null) => !!url && ELECTIONS_LINK.test(url.trim());

@Injectable()
export class PublicSiteService {
  constructor(private prisma: PrismaService) {}

  /**
   * elections.service enabled(), read here to keep content free of the elections module. Switched off, no public
   * answer links to them: a section heading's link is dropped and a banner pointing there isn't shown.
   */
  private async electionsOn() {
    const s = await this.prisma.siteSetting.findUnique({ where: { settingKey: 'elections.enabled' }, select: { valueFa: true } });
    return !['false', '0', 'off', 'no'].includes((s?.valueFa ?? '').trim().toLowerCase());
  }

  /** The team page's sections in order, each with its members; a section with nobody in it isn't shown. */
  async team() {
    const groups = await this.prisma.teamGroup.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      omit: { createdAt: true },
      include: { teamMembers: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: TEAM_PUBLIC } },
    });
    const on = await this.electionsOn();
    return groups
      .filter((g) => g.teamMembers.length)
      .map(({ teamMembers, ...g }) => ({
        ...g,
        ...(on || !toElections(g.linkUrl) ? {} : { linkLabelFa: null, linkLabelEn: null, linkUrl: null }),
        members: teamMembers,
      }));
  }

  achievements(featured?: string) {
    return this.prisma.achievement.findMany({
      where: featured === 'true' ? { isFeatured: true } : {},
      orderBy: [{ sortOrder: 'asc' }, { achievedAt: { sort: 'desc', nulls: 'last' } }],
    });
  }

  sponsors() {
    return this.prisma.sponsor.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], omit: { isActive: true } });
  }

  /** A speaker or instructor's page: who they are, the courses they teach and the events they spoke at (public ones). */
  async speaker(id: bigint) {
    const s = await this.prisma.speaker.findFirst({
      where: { id, isActive: true },
      select: {
        ...SPEAKER_PUBLIC,
        courseInstructors: {
          where: { course: { status: 'published' } },
          orderBy: { course: { publishedAt: 'desc' } },
          select: {
            course: { select: { id: true, slug: true, titleFa: true, titleEn: true, summaryFa: true, coverUrl: true, level: true, delivery: true, hasCertificate: true } },
          },
        },
        eventSpeakers: {
          where: { event: PUBLIC_EVENT },
          orderBy: [{ event: { startsAt: 'desc' } }, { sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            role: true,
            event: { select: { id: true, slug: true, titleFa: true, titleEn: true, eventType: true, startsAt: true, coverUrl: true, isOnline: true, venueFa: true, status: true } },
          },
        },
      },
    });
    if (!s) throw notFound('speaker_not_found', 'سخنران پیدا نشد');
    const { courseInstructors, eventSpeakers, ...speaker } = s;
    // a speaker can have several roles in one event (speaker and judge): one card per event, roles together
    const events = new Map<string, { event: (typeof eventSpeakers)[number]['event']; roles: string[] }>();
    for (const e of eventSpeakers) {
      const k = e.event.id.toString();
      if (events.has(k)) events.get(k)!.roles.push(e.role);
      else events.set(k, { event: e.event, roles: [e.role] });
    }
    return { ...speaker, courses: courseInstructors.map((c) => c.course), events: [...events.values()].map(({ event, roles }) => ({ ...event, roles })) };
  }

  /** The published questions of one page, in order. */
  faqs(page: FaqPage) {
    return this.prisma.faq.findMany({
      where: { page, isPublished: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, questionFa: true, answerFa: true, questionEn: true, answerEn: true },
    });
  }

  /** Banner under the hero; null when none applies. */
  async current() {
    const live = await this.prisma.banner.findMany({
      where: liveBannerWhere(),
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      omit: { createdBy: true, isActive: true, priority: true },
      take: 20,
    });
    if (await this.electionsOn()) return live[0] ?? null;
    // elections switched off: a banner about them stays hidden, and a second button into them is dropped
    const b = live.find((x) => !toElections(x.linkUrl));
    if (!b) return null;
    return toElections(b.secondaryUrl) ? { ...b, secondaryUrl: null, secondaryLabelFa: null, secondaryLabelEn: null } : b;
  }
}

@Injectable()
export class AdminSiteService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  /** New rows go to the end of the list unless a position is given. */
  public async last(model: 'teamMember' | 'achievement' | 'sponsor' | 'faq', where: object = {}) {
    const m = this.prisma[model] as unknown as { aggregate(a: object): Promise<{ _max: { sortOrder: number | null } }> };
    return ((await m.aggregate({ where, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
  }

  public async reorder(model: 'teamMember' | 'achievement' | 'sponsor' | 'faq', ids: string[]) {
    const big = ids.map((x) => toBigInt(x, 'ids'));
    const m = this.prisma[model] as unknown as { update(a: object): Prisma.PrismaPromise<unknown> };
    await this.prisma.$transaction(big.map((id, i) => m.update({ where: { id }, data: { sortOrder: i } })));
    return { ok: true };
  }

  team() {
    return this.prisma.teamMember.findMany({
      orderBy: [{ group: { sortOrder: 'asc' } }, { groupId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } } },
    });
  }

  private async groupExists(id: bigint) {
    if (!(await this.prisma.teamGroup.count({ where: { id } }))) throw badRequest('bad_group', 'این بخش وجود ندارد');
  }

  async addTeam(me: AuthUser, d: TeamMemberDto) {
    await this.groupExists(d.groupId);
    const r = await this.prisma.teamMember.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('teamMember', { groupId: d.groupId })) } });
    await this.log(me, 'team.create', 'team_members', r.id);
    return r;
  }

  async editTeam(me: AuthUser, id: bigint, d: TeamMemberDto) {
    const cur = await this.prisma.teamMember.findUnique({ where: { id }, select: { groupId: true } });
    if (!cur) throw notFound();
    await this.groupExists(d.groupId);
    // moved to another section: goes to its end, unless a position is given
    const sortOrder = d.sortOrder ?? (cur.groupId === d.groupId ? undefined : await this.last('teamMember', { groupId: d.groupId }));
    const r = await this.prisma.teamMember.update({ where: { id }, data: { ...d, sortOrder } });
    await this.log(me, 'team.update', 'team_members', id);
    return r;
  }

  async delTeam(me: AuthUser, id: bigint) {
    await this.prisma.teamMember.delete({ where: { id } });
    await this.log(me, 'team.delete', 'team_members', id);
    return { ok: true };
  }

  orderTeam(d: ReorderDto) {
    return this.reorder('teamMember', d.ids);
  }

  // ── team sections ──
  teamGroups() {
    return this.prisma.teamGroup.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { _count: { select: { teamMembers: true } } } });
  }

  /** The heading link needs both its text and its address; the slug (the section's anchor) is unique. */
  private async checkGroup(d: TeamGroupDto, id?: bigint) {
    if (!d.linkLabelFa !== !d.linkUrl) throw badRequest('group_link', 'برای لینک کنار عنوان، هم متن و هم نشانی لازم است (یا هیچ‌کدام)');
    if (await this.prisma.teamGroup.count({ where: { slug: d.slug, ...(id ? { id: { not: id } } : {}) } }))
      throw conflict('slug_taken', 'این شناسه برای بخش دیگری استفاده شده است');
  }

  async addTeamGroup(me: AuthUser, d: TeamGroupDto) {
    await this.checkGroup(d);
    const r = await this.prisma.teamGroup.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.lastGroup()) } });
    await this.log(me, 'team_group.create', 'team_groups', r.id);
    return r;
  }

  async editTeamGroup(me: AuthUser, id: bigint, d: TeamGroupDto) {
    await this.checkGroup(d, id);
    const r = await this.prisma.teamGroup.update({ where: { id }, data: d });
    await this.log(me, 'team_group.update', 'team_groups', id);
    return r;
  }

  /** Only an empty section: its members are moved to another one or deleted first (the database refuses too). */
  async delTeamGroup(me: AuthUser, id: bigint) {
    const n = await this.prisma.teamMember.count({ where: { groupId: id } });
    if (n) throw conflict('group_has_members', `این بخش ${n.toLocaleString('fa-IR')} عضو دارد؛ اول آن‌ها را به بخش دیگری ببرید یا حذف کنید`, { members: n });
    await this.prisma.teamGroup.delete({ where: { id } });
    await this.log(me, 'team_group.delete', 'team_groups', id);
    return { ok: true };
  }

  async orderTeamGroups(d: ReorderDto) {
    const ids = d.ids.map((x) => toBigInt(x, 'ids'));
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.teamGroup.update({ where: { id }, data: { sortOrder: i } })));
    return { ok: true };
  }

  private async lastGroup() {
    return ((await this.prisma.teamGroup.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
  }

  achievements() {
    return this.prisma.achievement.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }] });
  }

  async addAch(me: AuthUser, d: AchievementDto) {
    const r = await this.prisma.achievement.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('achievement')) } });
    await this.log(me, 'achievement.create', 'achievements', r.id);
    return r;
  }

  async editAch(me: AuthUser, id: bigint, d: AchievementDto) {
    const r = await this.prisma.achievement.update({ where: { id }, data: d });
    await this.log(me, 'achievement.update', 'achievements', id);
    return r;
  }

  async delAch(me: AuthUser, id: bigint) {
    await this.prisma.achievement.delete({ where: { id } });
    await this.log(me, 'achievement.delete', 'achievements', id);
    return { ok: true };
  }

  orderAch(d: ReorderDto) {
    return this.reorder('achievement', d.ids);
  }

  sponsors() {
    return this.prisma.sponsor.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { _count: { select: { eventSponsors: true } } } });
  }

  async addSponsor(me: AuthUser, d: SponsorDto) {
    const r = await this.prisma.sponsor.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('sponsor')) } });
    await this.log(me, 'sponsor.create', 'sponsors', r.id);
    return r;
  }

  async editSponsor(me: AuthUser, id: bigint, d: SponsorDto) {
    const r = await this.prisma.sponsor.update({ where: { id }, data: d });
    await this.log(me, 'sponsor.update', 'sponsors', id);
    return r;
  }

  async delSponsor(me: AuthUser, id: bigint) {
    const used = await this.prisma.eventSponsor.count({ where: { sponsorId: id } });
    if (used) throw conflict('sponsor_in_use', `این حامی در ${used.toLocaleString('fa-IR')} رویداد آمده است؛ به‌جای حذف، آن را غیرفعال کنید`);
    await this.prisma.sponsor.delete({ where: { id } });
    await this.log(me, 'sponsor.delete', 'sponsors', id);
    return { ok: true };
  }

  orderSponsors(d: ReorderDto) {
    return this.reorder('sponsor', d.ids);
  }

  faqs() {
    return this.prisma.faq.findMany({ orderBy: [{ page: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }] });
  }

  async addFaq(me: AuthUser, d: FaqDto) {
    const r = await this.prisma.faq.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('faq', { page: d.page })) } });
    await this.log(me, 'faq.create', 'faqs', r.id);
    return r;
  }

  async editFaq(me: AuthUser, id: bigint, d: FaqDto) {
    const r = await this.prisma.faq.update({ where: { id }, data: d });
    await this.log(me, 'faq.update', 'faqs', id);
    return r;
  }

  async delFaq(me: AuthUser, id: bigint) {
    await this.prisma.faq.delete({ where: { id } });
    await this.log(me, 'faq.delete', 'faqs', id);
    return { ok: true };
  }

  orderFaqs(d: ReorderDto) {
    return this.reorder('faq', d.ids);
  }

  async speakers(q: SpeakerQuery) {
    const where: Prisma.SpeakerWhereInput = {
      isActive: q.active,
      ...(q.q ? { OR: [{ fullNameFa: { contains: q.q } }, { fullNameEn: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.speaker.findMany({
        where,
        orderBy: { fullNameFa: 'asc' },
        ...pageArgs(q),
        select: { ...SPEAKER_PUBLIC, isActive: true, userId: true, createdAt: true, user: { select: { id: true, phone: true } } },
      }),
      this.prisma.speaker.count({ where }),
    ]);
    return paged(items, total, q);
  }

  async addSpeaker(me: AuthUser, d: SpeakerDto) {
    const r = await this.prisma.speaker.create({ data: { ...d, createdBy: me.id }, select: { ...SPEAKER_PUBLIC, isActive: true } });
    await this.log(me, 'speaker.create', 'speakers', r.id);
    return r;
  }

  editSpeaker(id: bigint, d: SpeakerDto) {
    return this.prisma.speaker.update({ where: { id }, data: d, select: { ...SPEAKER_PUBLIC, isActive: true } });
  }

  async banners() {
    const [rows, live] = await Promise.all([
      this.prisma.banner.findMany({ orderBy: [{ isActive: 'desc' }, { priority: 'asc' }, { createdAt: 'desc' }] }),
      this.prisma.banner.findFirst({ where: liveBannerWhere(), orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }], select: { id: true } }),
    ]);
    const now = new Date();
    return rows.map((b) => ({
      ...b,
      showingNow: b.id === live?.id,
      state: !b.isActive
        ? 'inactive'
        : b.showFrom && b.showFrom > now
          ? 'scheduled'
          : (b.showUntil && b.showUntil <= now) || (b.countdownTo && b.countdownTo <= now)
            ? 'ended'
            : b.id === live?.id
              ? 'showing'
              : 'queued',
    }));
  }

  async addBanner(me: AuthUser, d: BannerDto) {
    checkBanner(d);
    const r = await this.prisma.banner.create({ data: { ...d, createdBy: me.id } });
    await this.log(me, 'banner.create', 'banners', r.id);
    return r;
  }

  async editBanner(me: AuthUser, id: bigint, d: BannerDto) {
    checkBanner(d);
    const r = await this.prisma.banner.update({ where: { id }, data: { ...d, updatedAt: new Date() } });
    await this.log(me, 'banner.update', 'banners', id);
    return r;
  }

  async delBanner(me: AuthUser, id: bigint) {
    await this.prisma.banner.delete({ where: { id } });
    await this.log(me, 'banner.delete', 'banners', id);
    return { ok: true };
  }

  public log(me: AuthUser, action: string, entityType: string, entityId?: bigint) {
    return this.audit.log({ actorId: me.id, action, entityType, entityId });
  }
}
