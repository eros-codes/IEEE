import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDate, IsEmail, IsIn, IsInt, IsOptional, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged, toBigInt } from '../common/dto/common.dto';
import { OptText, OptUrl, Text } from '../common/dto/fields';
import { badRequest, conflict, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const Sort = () => (t: object, k: string) => {
  IsOptional()(t, k);
  Type(() => Number)(t, k);
  IsInt()(t, k);
  Min(0)(t, k);
};
class ReorderDto {
  @ApiProperty({ type: [String], description: 'ids in display order' }) @IsArray() @ArrayMaxSize(500) ids: string[];
}

// ───────────────────────── team ─────────────────────────
const TEAM_GROUPS = ['council', 'secretary'] as const;
class TeamMemberDto {
  @ApiPropertyOptional({ type: String, nullable: true, description: 'link to an account (optional)' }) @IsOptional() @BigIntField() userId?: bigint | null;
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiProperty({ enum: TEAM_GROUPS, description: 'council = شورا, secretary = دبیرخانه' }) @IsIn(TEAM_GROUPS) teamGroup: (typeof TEAM_GROUPS)[number];
  @ApiProperty({ example: 'رئیس' }) @Text(2, 150) positionFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(150) positionEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'کمیتهٔ آموزش' }) @OptText(100) committeeFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) committeeEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(3000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(3000) bioEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, v) => v !== null)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() linkedinUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() githubUrl?: string | null;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}

// ───────────────────────── achievements ─────────────────────────
class AchievementDto {
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) competitionName?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'مقام اول' }) @OptText(100) rankLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) rankLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'names of the members involved' }) @OptText(500) people?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() imageUrl?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() achievedAt?: Date | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}

// ───────────────────────── sponsors ─────────────────────────
const TIERS = ['gold', 'silver', 'bronze', 'partner', 'media'] as const;
class SponsorDto {
  @ApiProperty() @Text(2, 200) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() logoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() website?: string | null;
  @ApiPropertyOptional({ enum: TIERS, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(TIERS) tier?: (typeof TIERS)[number] | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}

// ───────────────────────── speakers ─────────────────────────
class SpeakerDto {
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'دکترای مخابرات، دانشگاه تبریز' }) @OptText(200) headlineFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) headlineEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() linkedinUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
class SpeakerQuery extends PageQuery {
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() active?: boolean;
}
/** payout IBAN / holder are phase 4 (instructor earnings) and never leave through these endpoints */
const SPEAKER_PUBLIC = { id: true, fullNameFa: true, fullNameEn: true, headlineFa: true, headlineEn: true, bioFa: true, bioEn: true, photoUrl: true, linkedinUrl: true } as const;

// ───────────────────────── banners ─────────────────────────
const BANNER_KINDS = ['deadline', 'live', 'release'] as const;
class BannerDto {
  @ApiProperty({ enum: BANNER_KINDS }) @IsIn(BANNER_KINDS) kind: (typeof BANNER_KINDS)[number];
  @ApiPropertyOptional({ nullable: true, example: 'فراخوان · همایش AI' }) @OptText(150) tagFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(150) tagEn?: string | null;
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) bodyFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) bodyEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'empty = default illustration of the kind' }) @OptUrl() imageUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) buttonLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) buttonLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'absolute URL or a site path like /events/x' }) @OptText(500) linkUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) secondaryLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) secondaryLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) secondaryUrl?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() showFrom?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() showUntil?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time', description: 'not for kind=release; the banner hides when it reaches zero' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  countdownTo?: Date | null;
  @ApiPropertyOptional({ nullable: true, example: 'تا پایان مهلت ارسال' }) @OptText(100) countdownLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) countdownLabelEn?: string | null;
  @ApiPropertyOptional({ description: 'lower wins' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
const LINK_RE = /^(https?:\/\/\S+|\/[^\s]*)$/;
function checkBanner(d: BannerDto) {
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
/** The one banner the site shows right now (lowest priority, then newest). */
export const liveBannerWhere = (now = new Date()): Prisma.BannerWhereInput => ({
  isActive: true,
  AND: [
    { OR: [{ showFrom: null }, { showFrom: { lte: now } }] },
    { OR: [{ showUntil: null }, { showUntil: { gt: now } }] },
    { OR: [{ countdownTo: null }, { countdownTo: { gt: now } }] },
  ],
});

// ───────────────────────── public ─────────────────────────
@ApiTags('site content')
@Public()
@Controller()
export class PublicSiteController {
  constructor(private prisma: PrismaService) {}

  @Get('team') async team() {
    const rows = await this.prisma.teamMember.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], omit: { userId: true, email: true } });
    return { council: rows.filter((r) => r.teamGroup === 'council'), secretary: rows.filter((r) => r.teamGroup === 'secretary') };
  }
  @Get('achievements') achievements(@Query('featured') featured?: string) {
    return this.prisma.achievement.findMany({
      where: featured === 'true' ? { isFeatured: true } : {},
      orderBy: [{ sortOrder: 'asc' }, { achievedAt: { sort: 'desc', nulls: 'last' } }],
    });
  }
  @Get('sponsors') sponsors() {
    return this.prisma.sponsor.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], omit: { isActive: true } });
  }
  @Get('speakers/:id') async speaker(@Param('id', ParseBigIntPipe) id: bigint) {
    const s = await this.prisma.speaker.findFirst({ where: { id, isActive: true }, select: SPEAKER_PUBLIC });
    if (!s) throw notFound('speaker_not_found', 'سخنران پیدا نشد');
    return s;
  }
  /** Banner under the hero; null when none applies. */
  @Get('banners/current') current() {
    return this.prisma.banner.findFirst({
      where: liveBannerWhere(),
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      omit: { createdBy: true, isActive: true, priority: true },
    });
  }
}

// ───────────────────────── admin ─────────────────────────
@ApiTags('admin · site content')
@Controller('admin')
export class AdminSiteController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private log(me: AuthUser, action: string, entityType: string, entityId?: bigint) {
    return this.audit.log({ actorId: me.id, action, entityType, entityId });
  }
  /** New rows go to the end of the list unless a position is given. */
  private async last(model: 'teamMember' | 'achievement' | 'sponsor', where: object = {}) {
    const m = this.prisma[model] as unknown as { aggregate(a: object): Promise<{ _max: { sortOrder: number | null } }> };
    return ((await m.aggregate({ where, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
  }
  private async reorder(model: 'teamMember' | 'achievement' | 'sponsor', ids: string[]) {
    const big = ids.map((x) => toBigInt(x, 'ids'));
    const m = this.prisma[model] as unknown as { update(a: object): Prisma.PrismaPromise<unknown> };
    await this.prisma.$transaction(big.map((id, i) => m.update({ where: { id }, data: { sortOrder: i } })));
    return { ok: true };
  }

  // team
  @RequirePermission('content.manage') @Get('team') team() {
    return this.prisma.teamMember.findMany({
      orderBy: [{ teamGroup: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } } },
    });
  }
  @RequirePermission('content.manage') @Post('team') async addTeam(@CurrentUser() me: AuthUser, @Body() d: TeamMemberDto) {
    const r = await this.prisma.teamMember.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('teamMember', { teamGroup: d.teamGroup })) } });
    await this.log(me, 'team.create', 'team_members', r.id);
    return r;
  }
  @RequirePermission('content.manage') @Patch('team/:id') async editTeam(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: TeamMemberDto) {
    const r = await this.prisma.teamMember.update({ where: { id }, data: d });
    await this.log(me, 'team.update', 'team_members', id);
    return r;
  }
  @RequirePermission('content.manage') @Delete('team/:id') async delTeam(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.teamMember.delete({ where: { id } });
    await this.log(me, 'team.delete', 'team_members', id);
    return { ok: true };
  }
  @RequirePermission('content.manage') @Put('team/order') orderTeam(@Body() d: ReorderDto) {
    return this.reorder('teamMember', d.ids);
  }

  // achievements
  @RequirePermission('content.manage') @Get('achievements') achievements() {
    return this.prisma.achievement.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }] });
  }
  @RequirePermission('content.manage') @Post('achievements') async addAch(@CurrentUser() me: AuthUser, @Body() d: AchievementDto) {
    const r = await this.prisma.achievement.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('achievement')) } });
    await this.log(me, 'achievement.create', 'achievements', r.id);
    return r;
  }
  @RequirePermission('content.manage') @Patch('achievements/:id') async editAch(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AchievementDto) {
    const r = await this.prisma.achievement.update({ where: { id }, data: d });
    await this.log(me, 'achievement.update', 'achievements', id);
    return r;
  }
  @RequirePermission('content.manage') @Delete('achievements/:id') async delAch(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.achievement.delete({ where: { id } });
    await this.log(me, 'achievement.delete', 'achievements', id);
    return { ok: true };
  }
  @RequirePermission('content.manage') @Put('achievements/order') orderAch(@Body() d: ReorderDto) {
    return this.reorder('achievement', d.ids);
  }

  // sponsors
  @RequirePermission('content.manage') @Get('sponsors') sponsors() {
    return this.prisma.sponsor.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { _count: { select: { eventSponsors: true } } } });
  }
  @RequirePermission('content.manage') @Post('sponsors') async addSponsor(@CurrentUser() me: AuthUser, @Body() d: SponsorDto) {
    const r = await this.prisma.sponsor.create({ data: { ...d, sortOrder: d.sortOrder ?? (await this.last('sponsor')) } });
    await this.log(me, 'sponsor.create', 'sponsors', r.id);
    return r;
  }
  @RequirePermission('content.manage') @Patch('sponsors/:id') async editSponsor(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: SponsorDto) {
    const r = await this.prisma.sponsor.update({ where: { id }, data: d });
    await this.log(me, 'sponsor.update', 'sponsors', id);
    return r;
  }
  @RequirePermission('content.manage') @Delete('sponsors/:id') async delSponsor(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const used = await this.prisma.eventSponsor.count({ where: { sponsorId: id } });
    if (used) throw conflict('sponsor_in_use', `این حامی در ${used.toLocaleString('fa-IR')} رویداد آمده؛ به‌جای حذف غیرفعالش کن`);
    await this.prisma.sponsor.delete({ where: { id } });
    await this.log(me, 'sponsor.delete', 'sponsors', id);
    return { ok: true };
  }
  @RequirePermission('content.manage') @Put('sponsors/order') orderSponsors(@Body() d: ReorderDto) {
    return this.reorder('sponsor', d.ids);
  }

  // speakers (used by events & courses)
  @RequireAnyPermission('events.manage', 'events.manage_own', 'courses.manage', 'content.manage') @Get('speakers') async speakers(@Query() q: SpeakerQuery) {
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
  @RequireAnyPermission('events.manage', 'courses.manage', 'content.manage') @Post('speakers') async addSpeaker(@CurrentUser() me: AuthUser, @Body() d: SpeakerDto) {
    const r = await this.prisma.speaker.create({ data: { ...d, createdBy: me.id }, select: { ...SPEAKER_PUBLIC, isActive: true } });
    await this.log(me, 'speaker.create', 'speakers', r.id);
    return r;
  }
  @RequireAnyPermission('events.manage', 'courses.manage', 'content.manage') @Patch('speakers/:id') editSpeaker(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: SpeakerDto) {
    return this.prisma.speaker.update({ where: { id }, data: d, select: { ...SPEAKER_PUBLIC, isActive: true } });
  }

  // banners
  @RequirePermission('content.manage') @Get('banners') async banners() {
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
  @RequirePermission('content.manage') @Post('banners') async addBanner(@CurrentUser() me: AuthUser, @Body() d: BannerDto) {
    checkBanner(d);
    const r = await this.prisma.banner.create({ data: { ...d, createdBy: me.id } });
    await this.log(me, 'banner.create', 'banners', r.id);
    return r;
  }
  @RequirePermission('content.manage') @Patch('banners/:id') async editBanner(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: BannerDto) {
    checkBanner(d);
    const r = await this.prisma.banner.update({ where: { id }, data: { ...d, updatedAt: new Date() } });
    await this.log(me, 'banner.update', 'banners', id);
    return r;
  }
  @RequirePermission('content.manage') @Delete('banners/:id') async delBanner(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.banner.delete({ where: { id } });
    await this.log(me, 'banner.delete', 'banners', id);
    return { ok: true };
  }
}
