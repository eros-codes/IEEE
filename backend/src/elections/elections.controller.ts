import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDate, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, toBigInt } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { uniqueSlug } from '../common/utils/slug';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class ElectionDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty({ example: 'انتخابات شورای مرکزی دورهٔ پنجم' }) @Text(3, 300) titleFa: string;
  @ApiPropertyOptional() @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional() @OptText(10000) descriptionFa?: string | null;
  @ApiPropertyOptional() @OptText(10000) descriptionEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) termNumber?: number | null;
  @ApiProperty({ description: 'council seats' }) @Type(() => Number) @IsInt() @Min(1) @Max(50) seats: number;
  @ApiProperty({ description: 'how many candidates one voter may pick' }) @Type(() => Number) @IsInt() @Min(1) @Max(50) maxChoices: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() membersOnly?: boolean;
  @ApiPropertyOptional({ type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() candidacyOpensAt?: Date | null;
  @ApiPropertyOptional({ type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() candidacyClosesAt?: Date | null;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() votingStartsAt: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() votingEndsAt: Date;
}
class CandidacyDto {
  @ApiPropertyOptional({ description: 'plans / manifesto' }) @OptText(10000) statementFa?: string | null;
  @ApiPropertyOptional() @OptText(10000) statementEn?: string | null;
  @ApiPropertyOptional() @OptUrl() photoUrl?: string | null;
}
class CandidateDto extends CandidacyDto {
  @ApiPropertyOptional({ type: String, description: 'link to an account (optional for manual entries)' }) @IsOptional() @BigIntField() userId?: bigint | null;
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional() @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional() @OptText(150) major?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1360) @Max(1500) entryYear?: number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class ReviewCandidateDto {
  @ApiProperty({ enum: ['approved', 'rejected'] }) @IsIn(['approved', 'rejected']) status: 'approved' | 'rejected';
}
class VoteDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsString({ each: true }) candidateIds: string[];
}
class PublishDto {
  @ApiPropertyOptional({ type: [String], description: 'only when there is a tie at the last seat: who takes the seats' }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) electedIds?: string[];
}

type E = Prisma.ElectionGetPayload<object>;
/** Where an election is now, from its times (status only says draft / published). */
export function phase(e: E, now = new Date()) {
  if (e.status === 'draft') return 'draft';
  if (e.resultsPublishedAt) return 'published';
  if (now >= e.votingEndsAt) return 'closed';
  if (now >= e.votingStartsAt) return 'voting';
  if (e.candidacyOpensAt && now >= e.candidacyOpensAt && (!e.candidacyClosesAt || now < e.candidacyClosesAt)) return 'candidacy';
  return 'upcoming';
}
const stored = (p: string) => (p === 'upcoming' ? 'candidacy' : p);
const shuffle = <T>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

@ApiTags('elections')
@Controller()
export class ElectionsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async bySlug(slug: string) {
    const e = await this.prisma.election.findUnique({ where: { slug } });
    if (!e || e.status === 'draft') throw notFound('election_not_found', 'انتخابات پیدا نشد');
    return e;
  }
  private async eligible(e: E, userId: bigint) {
    if (!e.membersOnly) return true;
    return (await this.prisma.membership.findUnique({ where: { userId }, select: { status: true } }))?.status === 'approved';
  }
  /** Keeps the stored status column in step with the clock (it's informational; phase() is the truth). */
  private async sync(e: E) {
    const s = stored(phase(e));
    if (s !== e.status && e.status !== 'draft') await this.prisma.election.update({ where: { id: e.id }, data: { status: s } });
  }

  private async tally(electionId: bigint) {
    const [counts, voters, cands] = await Promise.all([
      this.prisma.electionVote.groupBy({ by: ['candidateId'], where: { electionId }, _count: { _all: true } }),
      this.prisma.electionVoter.count({ where: { electionId } }),
      this.prisma.electionCandidate.findMany({ where: { electionId, status: 'approved' }, select: { id: true, fullNameFa: true, fullNameEn: true, photoUrl: true, isElected: true } }),
    ]);
    const rows = cands.map((c) => ({ ...c, votes: counts.find((x) => x.candidateId === c.id)?._count._all ?? 0 })).sort((a, b) => b.votes - a.votes);
    return { voters, rows };
  }

  // ───────── public ─────────
  @Public() @Get('elections') async list() {
    const rows = await this.prisma.election.findMany({ where: { status: { not: 'draft' } }, orderBy: { votingStartsAt: 'desc' }, omit: { descriptionFa: true, descriptionEn: true } });
    return rows.map((e) => ({ ...e, phase: phase(e as E) }));
  }

  @Public() @Get('elections/:slug') async one(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    const e = await this.bySlug(slug);
    await this.sync(e);
    const p = phase(e);
    const candidates = await this.prisma.electionCandidate.findMany({ where: { electionId: e.id, status: 'approved' }, orderBy: [{ sortOrder: 'asc' }, { fullNameFa: 'asc' }], select: { id: true, fullNameFa: true, fullNameEn: true, photoUrl: true, major: true, entryYear: true, statementFa: true, statementEn: true, isElected: true } });
    let me = null;
    if (u) {
      const [voted, cand, ok] = await Promise.all([
        this.prisma.electionVoter.findUnique({ where: { electionId_userId: { electionId: e.id, userId: u.id } }, select: { id: true } }),
        this.prisma.electionCandidate.findUnique({ where: { electionId_userId: { electionId: e.id, userId: u.id } }, select: { id: true, status: true } }),
        this.eligible(e, u.id),
      ]);
      me = { eligible: ok, hasVoted: !!voted, canVote: ok && !voted && p === 'voting', candidacy: cand, canApply: ok && !cand && p === 'candidacy' };
    }
    const results = p === 'published' ? await this.tally(e.id) : null;
    return { ...e, phase: p, candidates: results ? undefined : candidates, results, me };
  }

  @Post('elections/:slug/candidacy') async apply(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: CandidacyDto) {
    const e = await this.bySlug(slug);
    if (phase(e) !== 'candidacy') throw badRequest('candidacy_closed', 'زمان ثبت‌نام نامزدها نیست');
    if (!(await this.eligible(e, u.id))) throw forbidden('members_only', 'فقط اعضای تأییدشدهٔ شاخه می‌توانند نامزد شوند');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { firstNameFa: true, lastNameFa: true, firstNameEn: true, lastNameEn: true, avatarUrl: true, userEducation: { select: { entryYear: true, major: { select: { nameFa: true } } } } } });
    if (await this.prisma.electionCandidate.findUnique({ where: { electionId_userId: { electionId: e.id, userId: u.id } } })) throw conflict('already_candidate', 'قبلاً نامزد شده‌اید');
    return this.prisma.electionCandidate.create({
      data: {
        electionId: e.id, userId: u.id, fullNameFa: `${user.firstNameFa} ${user.lastNameFa}`, fullNameEn: user.firstNameEn && user.lastNameEn ? `${user.firstNameEn} ${user.lastNameEn}` : null,
        photoUrl: d.photoUrl ?? user.avatarUrl, major: user.userEducation?.major?.nameFa ?? null, entryYear: user.userEducation?.entryYear ?? null, statementFa: d.statementFa ?? null, statementEn: d.statementEn ?? null,
      },
    });
  }

  @Delete('elections/:slug/candidacy') async withdraw(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    const e = await this.bySlug(slug);
    if (!['candidacy', 'upcoming'].includes(phase(e))) throw badRequest('candidacy_closed', 'بعد از شروع رأی‌گیری انصراف ممکن نیست');
    const r = await this.prisma.electionCandidate.deleteMany({ where: { electionId: e.id, userId: u.id } });
    if (!r.count) throw notFound();
    return { ok: true };
  }

  /**
   * One ballot per person. Who voted (election_voters) and what was voted (election_votes) are stored apart, with
   * nothing to join them: votes have random UUID keys, are inserted in random order, and voted_at keeps only the day.
   */
  @Post('elections/:slug/vote') @HttpCode(200) async vote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: VoteDto) {
    const e = await this.bySlug(slug);
    if (phase(e) !== 'voting') throw badRequest('voting_closed', 'زمان رأی‌گیری نیست');
    if (!(await this.eligible(e, u.id))) throw forbidden('members_only', 'فقط اعضای تأییدشدهٔ شاخه رأی می‌دهند');
    const ids = d.candidateIds.map((x) => toBigInt(x, 'candidateIds'));
    if (new Set(ids.map(String)).size !== ids.length) throw badRequest('duplicate_choice', 'یک نامزد دو بار انتخاب شده');
    if (ids.length > e.maxChoices) throw badRequest('too_many_choices', `حداکثر ${e.maxChoices} نامزد را انتخاب کنید`);
    if ((await this.prisma.electionCandidate.count({ where: { electionId: e.id, status: 'approved', id: { in: ids } } })) !== ids.length) throw badRequest('bad_candidate', 'نامزد معتبر نیست');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.electionVoter.create({ data: { electionId: e.id, userId: u.id } });
        await tx.electionVote.createMany({ data: shuffle(ids).map((candidateId) => ({ electionId: e.id, candidateId })) });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw conflict('already_voted', 'قبلاً رأی داده‌اید');
      throw err;
    }
    return { ok: true };
  }

  // ───────── admin ─────────
  @RequirePermission('elections.manage') @Get('admin/elections') async adminList() {
    const rows = await this.prisma.election.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { electionCandidates: true, electionVoters: true } } } });
    return rows.map((e) => ({ ...e, phase: phase(e) }));
  }

  /** One election for the admin page: its phase, the candidates by status and the turnout so far (never per-candidate counts before the end). */
  @RequirePermission('elections.manage') @Get('admin/elections/:id') async adminOne(@Param('id', ParseBigIntPipe) id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    const [byStatus, voters, eligible] = await Promise.all([
      this.prisma.electionCandidate.groupBy({ by: ['status'], where: { electionId: id }, _count: { _all: true } }),
      this.prisma.electionVoter.count({ where: { electionId: id } }),
      e.membersOnly ? this.prisma.membership.count({ where: { status: 'approved' } }) : Promise.resolve(null),
    ]);
    return { ...e, phase: phase(e), candidates: Object.fromEntries(byStatus.map((c) => [c.status, c._count._all])), voters, eligible };
  }

  /** Ends voting now (e.g. everyone has voted); results can then be counted and published. */
  @RequirePermission('elections.manage') @Post('admin/elections/:id/close') @HttpCode(200) async close(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    if (phase(e) !== 'voting') throw badRequest('not_voting', 'رأی‌گیری در جریان نیست');
    await this.prisma.election.update({ where: { id }, data: { votingEndsAt: new Date(Math.floor(Date.now() / 60_000) * 60_000), status: 'closed' } });
    await this.audit.log({ actorId: u.id, action: 'election.close', entityType: 'elections', entityId: id });
    return { ok: true };
  }

  /** Only a draft (never opened, so no candidacies or votes) can be deleted. */
  @RequirePermission('elections.manage') @Delete('admin/elections/:id') async remove(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    if (e.status !== 'draft') throw badRequest('election_live', 'انتخاباتی که باز شده حذف نمی‌شود');
    await this.prisma.$transaction([this.prisma.electionCandidate.deleteMany({ where: { electionId: id } }), this.prisma.election.delete({ where: { id } })]);
    await this.audit.log({ actorId: u.id, action: 'election.delete', entityType: 'elections', entityId: id, details: { titleFa: e.titleFa } });
    return { ok: true };
  }

  private check(d: ElectionDto) {
    if (d.votingEndsAt <= d.votingStartsAt) throw badRequest('election_window', 'پایان رأی‌گیری باید بعد از شروعش باشد');
    if (d.candidacyOpensAt && d.candidacyClosesAt && d.candidacyClosesAt <= d.candidacyOpensAt) throw badRequest('election_window', 'پایان نامزدی باید بعد از شروعش باشد');
    if (d.candidacyClosesAt && d.candidacyClosesAt > d.votingStartsAt) throw badRequest('election_window', 'نامزدی باید قبل از رأی‌گیری تمام شود');
    if (d.maxChoices > d.seats) throw badRequest('max_choices', 'تعداد انتخاب هر نفر نباید از تعداد کرسی‌ها بیشتر باشد');
  }
  private fields(d: ElectionDto) {
    return { titleFa: d.titleFa, titleEn: d.titleEn ?? null, descriptionFa: d.descriptionFa ?? null, descriptionEn: d.descriptionEn ?? null, termNumber: d.termNumber ?? null, seats: d.seats, maxChoices: d.maxChoices, membersOnly: d.membersOnly ?? true, candidacyOpensAt: d.candidacyOpensAt ?? null, candidacyClosesAt: d.candidacyClosesAt ?? null, votingStartsAt: d.votingStartsAt, votingEndsAt: d.votingEndsAt };
  }

  @RequirePermission('elections.manage') @Post('admin/elections') async create(@CurrentUser() u: AuthUser, @Body() d: ElectionDto) {
    this.check(d);
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.election.findUnique({ where: { slug: s } })), 'election'));
    const e = await this.prisma.election.create({ data: { ...this.fields(d), slug } });
    await this.audit.log({ actorId: u.id, action: 'election.create', entityType: 'elections', entityId: e.id });
    return e;
  }

  @RequirePermission('elections.manage') @Put('admin/elections/:id') async update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ElectionDto) {
    const cur = await this.prisma.election.findUnique({ where: { id } });
    if (!cur) throw notFound();
    this.check(d);
    const p = phase(cur);
    // the panel edits times to the minute: an unchanged minute keeps the stored value (seconds included)
    const minute = (x: Date | null | undefined) => (x ? Math.floor(+x / 60_000) : null);
    for (const k of ['candidacyOpensAt', 'candidacyClosesAt', 'votingStartsAt', 'votingEndsAt'] as const) if (d[k] && cur[k] && minute(d[k]) === minute(cur[k])) d[k] = cur[k];
    // once voting has begun the rules are frozen; only texts can change, and the end can be pushed later while voting runs
    if (['voting', 'closed', 'published'].includes(p) && (d.maxChoices !== cur.maxChoices || d.seats !== cur.seats || (d.membersOnly ?? true) !== cur.membersOnly || +d.votingStartsAt !== +cur.votingStartsAt || minute(d.candidacyOpensAt) !== minute(cur.candidacyOpensAt) || minute(d.candidacyClosesAt) !== minute(cur.candidacyClosesAt)))
      throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فقط متن‌ها و تمدید زمان پایان ممکن است');
    if (+d.votingEndsAt !== +cur.votingEndsAt) {
      if (p === 'closed' || p === 'published') throw badRequest('election_frozen', 'رأی‌گیری تمام شده؛ زمان پایانش عوض نمی‌شود');
      if (p === 'voting' && +d.votingEndsAt <= Date.now()) throw badRequest('election_frozen', 'زمان پایان باید در آینده باشد؛ برای پایان فوری «پایان رأی‌گیری» را بزنید');
    }
    const e = await this.prisma.election.update({ where: { id }, data: { ...this.fields(d), slug: d.slug ?? cur.slug } });
    await this.audit.log({ actorId: u.id, action: 'election.update', entityType: 'elections', entityId: id });
    return e;
  }

  /** draft → live (shown on the site; phases follow the clock). */
  @RequirePermission('elections.manage') @Post('admin/elections/:id/open') @HttpCode(200) async open(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    if (e.status !== 'draft') throw badRequest('bad_status', 'انتخابات قبلاً باز شده');
    await this.prisma.election.update({ where: { id }, data: { status: stored(phase({ ...e, status: 'candidacy' })) } });
    await this.audit.log({ actorId: u.id, action: 'election.open', entityType: 'elections', entityId: id });
    return { ok: true };
  }

  @RequirePermission('elections.manage') @Get('admin/elections/:id/candidates') candidates(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.electionCandidate.findMany({ where: { electionId: id }, orderBy: [{ status: 'asc' }, { sortOrder: 'asc' }], include: { user: { select: { id: true, phone: true, membership: { select: { status: true } } } } } });
  }
  @RequirePermission('elections.manage') @Post('admin/elections/:id/candidates') async addCandidate(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: CandidateDto) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    if (['voting', 'closed', 'published'].includes(phase(e))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری نامزد اضافه نمی‌شود');
    if (d.userId && (await this.prisma.electionCandidate.findUnique({ where: { electionId_userId: { electionId: id, userId: d.userId } } }))) throw conflict('already_candidate', 'این کاربر قبلاً نامزد شده');
    return this.prisma.electionCandidate.create({ data: { ...d, electionId: id, status: 'approved' } });
  }
  @RequirePermission('elections.manage') @Put('admin/candidates/:id') editCandidate(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: CandidateDto) {
    return this.prisma.electionCandidate.update({ where: { id }, data: d });
  }
  @RequirePermission('elections.manage') @Post('admin/candidates/:id/review') @HttpCode(200) async reviewCandidate(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReviewCandidateDto) {
    const c = await this.prisma.electionCandidate.findUnique({ where: { id }, include: { election: true } });
    if (!c) throw notFound();
    if (['voting', 'closed', 'published'].includes(phase(c.election))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فهرست نامزدها ثابت است');
    await this.prisma.electionCandidate.update({ where: { id }, data: { status: d.status } });
    await this.audit.log({ actorId: u.id, action: `candidate.${d.status}`, entityType: 'election_candidates', entityId: id });
    return { ok: true };
  }
  @RequirePermission('elections.manage') @Delete('admin/candidates/:id') async delCandidate(@Param('id', ParseBigIntPipe) id: bigint) {
    if (await this.prisma.electionVote.count({ where: { candidateId: id } })) throw badRequest('candidate_has_votes', 'این نامزد رأی دارد');
    await this.prisma.electionCandidate.delete({ where: { id } });
    return { ok: true };
  }

  /** Counts (after voting ends), turnout among eligible members, and the tentative winners. */
  @RequirePermission('elections.manage') @Get('admin/elections/:id/results') async results(@Param('id', ParseBigIntPipe) id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    if (!['closed', 'published'].includes(phase(e))) throw badRequest('voting_not_over', 'نتیجه بعد از پایان رأی‌گیری نمایش داده می‌شود');
    const t = await this.tally(id);
    const eligible = e.membersOnly ? await this.prisma.membership.count({ where: { status: 'approved' } }) : null;
    const cut = t.rows[e.seats - 1]?.votes;
    const tie = cut !== undefined && t.rows.filter((r) => r.votes === cut).length > t.rows.slice(0, e.seats).filter((r) => r.votes === cut).length;
    return { ...t, eligible, turnoutPercent: eligible ? Math.round((t.voters * 1000) / eligible) / 10 : null, seats: e.seats, tieAtLastSeat: tie, provisional: t.rows.slice(0, e.seats).map((r) => r.id) };
  }

  /** Marks winners and makes results public. A tie at the last seat needs electedIds (e.g. after a draw). */
  @RequirePermission('elections.manage') @Post('admin/elections/:id/publish') @HttpCode(200) async publish(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: PublishDto) {
    const r = await this.results(id);
    const e = await this.prisma.election.findUniqueOrThrow({ where: { id } });
    if (e.resultsPublishedAt) throw badRequest('already_published', 'نتایج قبلاً اعلام شده');
    let elected = r.provisional;
    if (d.electedIds) {
      elected = d.electedIds.map((x) => toBigInt(x, 'electedIds'));
      if (elected.length !== e.seats || elected.some((x) => !r.rows.some((row) => row.id === x))) throw badRequest('bad_elected', `دقیقاً ${e.seats} نامزد تأییدشده انتخاب کنید`);
    } else if (r.tieAtLastSeat) throw conflict('tie', 'برای کرسی آخر تساوی هست؛ برندگان را با electedIds مشخص کنید');
    await this.prisma.$transaction([
      this.prisma.electionCandidate.updateMany({ where: { electionId: id }, data: { isElected: false } }),
      this.prisma.electionCandidate.updateMany({ where: { id: { in: elected } }, data: { isElected: true } }),
      this.prisma.election.update({ where: { id }, data: { status: 'published', resultsPublishedAt: new Date() } }),
    ]);
    await this.audit.log({ actorId: u.id, action: 'election.publish', entityType: 'elections', entityId: id, details: { elected: elected.map(String), override: !!d.electedIds } });
    return { ok: true, elected };
  }
}
