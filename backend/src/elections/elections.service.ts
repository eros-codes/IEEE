import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { toBigInt } from '../common/dto/common.dto';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { uniqueSlug } from '../common/utils/slug';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { type Election, frozen, phase, shuffle, stored, tieAtLastSeat } from './election-rules';
import type { CandidacyDto, CandidateDto, ElectionDto } from './elections.dto';

/** Branch council elections: candidacy, a secret ballot, the count and publishing the result. */
@Injectable()
export class ElectionsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ───────── helpers ─────────
  private async bySlug(slug: string) {
    const e = await this.prisma.election.findUnique({ where: { slug } });
    if (!e || e.status === 'draft') throw notFound('election_not_found', 'انتخابات پیدا نشد');
    return e;
  }
  private async byId(id: bigint) {
    const e = await this.prisma.election.findUnique({ where: { id } });
    if (!e) throw notFound();
    return e;
  }
  private async eligible(e: Election, userId: bigint) {
    if (!e.membersOnly) return true;
    return (await this.prisma.membership.findUnique({ where: { userId }, select: { status: true } }))?.status === 'approved';
  }
  private eligibleCount(e: Election) {
    return e.membersOnly ? this.prisma.membership.count({ where: { status: 'approved' } }) : Promise.resolve(null);
  }
  /** Keeps the stored status column in step with the clock (it's informational; phase() is the truth). */
  private async sync(e: Election) {
    const s = stored(phase(e));
    if (s !== e.status && e.status !== 'draft') await this.prisma.election.update({ where: { id: e.id }, data: { status: s } });
  }
  private async tally(electionId: bigint) {
    const [counts, voters, cands] = await Promise.all([
      this.prisma.electionVote.groupBy({ by: ['candidateId'], where: { electionId }, _count: { _all: true } }),
      this.prisma.electionVoter.count({ where: { electionId } }),
      this.prisma.electionCandidate.findMany({
        where: { electionId, status: 'approved' },
        select: { id: true, fullNameFa: true, fullNameEn: true, photoUrl: true, isElected: true },
      }),
    ]);
    const rows = cands.map((c) => ({ ...c, votes: counts.find((x) => x.candidateId === c.id)?._count._all ?? 0 })).sort((a, b) => b.votes - a.votes);
    return { voters, rows };
  }

  // ───────── public ─────────
  async listPublic() {
    const rows = await this.prisma.election.findMany({
      where: { status: { not: 'draft' } },
      orderBy: { votingStartsAt: 'desc' },
      omit: { descriptionFa: true, descriptionEn: true },
    });
    return rows.map((e) => ({ ...e, phase: phase(e as Election) }));
  }

  async getPublic(slug: string, u?: AuthUser) {
    const e = await this.bySlug(slug);
    await this.sync(e);
    const p = phase(e);
    const candidates = await this.prisma.electionCandidate.findMany({
      where: { electionId: e.id, status: 'approved' },
      orderBy: [{ sortOrder: 'asc' }, { fullNameFa: 'asc' }],
      select: { id: true, fullNameFa: true, fullNameEn: true, photoUrl: true, major: true, entryYear: true, statementFa: true, statementEn: true, isElected: true },
    });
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

  async apply(u: AuthUser, slug: string, d: CandidacyDto) {
    const e = await this.bySlug(slug);
    if (phase(e) !== 'candidacy') throw badRequest('candidacy_closed', 'زمان ثبت‌نام نامزدها نیست');
    if (!(await this.eligible(e, u.id))) throw forbidden('members_only', 'فقط اعضای تأییدشدهٔ شاخه می‌توانند نامزد شوند');
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: u.id },
      select: {
        firstNameFa: true,
        lastNameFa: true,
        firstNameEn: true,
        lastNameEn: true,
        avatarUrl: true,
        userEducation: { select: { entryYear: true, major: { select: { nameFa: true } } } },
      },
    });
    if (await this.prisma.electionCandidate.findUnique({ where: { electionId_userId: { electionId: e.id, userId: u.id } } }))
      throw conflict('already_candidate', 'قبلاً نامزد شده‌اید');
    return this.prisma.electionCandidate.create({
      data: {
        electionId: e.id,
        userId: u.id,
        fullNameFa: `${user.firstNameFa} ${user.lastNameFa}`,
        fullNameEn: user.firstNameEn && user.lastNameEn ? `${user.firstNameEn} ${user.lastNameEn}` : null,
        photoUrl: d.photoUrl ?? user.avatarUrl,
        major: user.userEducation?.major?.nameFa ?? null,
        entryYear: user.userEducation?.entryYear ?? null,
        statementFa: d.statementFa ?? null,
        statementEn: d.statementEn ?? null,
      },
    });
  }

  async withdraw(u: AuthUser, slug: string) {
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
  async vote(u: AuthUser, slug: string, candidateIds: string[]) {
    const e = await this.bySlug(slug);
    if (phase(e) !== 'voting') throw badRequest('voting_closed', 'زمان رأی‌گیری نیست');
    if (!(await this.eligible(e, u.id))) throw forbidden('members_only', 'فقط اعضای تأییدشدهٔ شاخه رأی می‌دهند');
    const ids = candidateIds.map((x) => toBigInt(x, 'candidateIds'));
    if (new Set(ids.map(String)).size !== ids.length) throw badRequest('duplicate_choice', 'یک نامزد دو بار انتخاب شده');
    if (ids.length > e.maxChoices) throw badRequest('too_many_choices', `حداکثر ${e.maxChoices} نامزد را انتخاب کنید`);
    if ((await this.prisma.electionCandidate.count({ where: { electionId: e.id, status: 'approved', id: { in: ids } } })) !== ids.length)
      throw badRequest('bad_candidate', 'نامزد معتبر نیست');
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
  async listAdmin() {
    const rows = await this.prisma.election.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { electionCandidates: true, electionVoters: true } } } });
    return rows.map((e) => ({ ...e, phase: phase(e) }));
  }

  /** Its phase, the candidates by status and the turnout so far (never per-candidate counts before the end). */
  async getAdmin(id: bigint) {
    const e = await this.byId(id);
    const [byStatus, voters, eligible] = await Promise.all([
      this.prisma.electionCandidate.groupBy({ by: ['status'], where: { electionId: id }, _count: { _all: true } }),
      this.prisma.electionVoter.count({ where: { electionId: id } }),
      this.eligibleCount(e),
    ]);
    return { ...e, phase: phase(e), candidates: Object.fromEntries(byStatus.map((c) => [c.status, c._count._all])), voters, eligible };
  }

  /** Ends voting now (e.g. everyone has voted); results can then be counted and published. */
  async close(u: AuthUser, id: bigint) {
    const e = await this.byId(id);
    if (phase(e) !== 'voting') throw badRequest('not_voting', 'رأی‌گیری در جریان نیست');
    await this.prisma.election.update({ where: { id }, data: { votingEndsAt: new Date(Math.floor(Date.now() / 60_000) * 60_000), status: 'closed' } });
    await this.audit.log({ actorId: u.id, action: 'election.close', entityType: 'elections', entityId: id });
    return { ok: true };
  }

  /** Only a draft (never opened, so no candidacies or votes) can be deleted. */
  async remove(u: AuthUser, id: bigint) {
    const e = await this.byId(id);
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
    return {
      titleFa: d.titleFa,
      titleEn: d.titleEn ?? null,
      descriptionFa: d.descriptionFa ?? null,
      descriptionEn: d.descriptionEn ?? null,
      termNumber: d.termNumber ?? null,
      seats: d.seats,
      maxChoices: d.maxChoices,
      membersOnly: d.membersOnly ?? true,
      candidacyOpensAt: d.candidacyOpensAt ?? null,
      candidacyClosesAt: d.candidacyClosesAt ?? null,
      votingStartsAt: d.votingStartsAt,
      votingEndsAt: d.votingEndsAt,
    };
  }

  async create(u: AuthUser, d: ElectionDto) {
    this.check(d);
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.election.findUnique({ where: { slug: s } })), 'election'));
    const e = await this.prisma.election.create({ data: { ...this.fields(d), slug } });
    await this.audit.log({ actorId: u.id, action: 'election.create', entityType: 'elections', entityId: e.id });
    return e;
  }

  async update(u: AuthUser, id: bigint, d: ElectionDto) {
    const cur = await this.byId(id);
    this.check(d);
    const p = phase(cur);
    // the panel edits times to the minute: an unchanged minute keeps the stored value (seconds included)
    const minute = (x: Date | null | undefined) => (x ? Math.floor(+x / 60_000) : null);
    for (const k of ['candidacyOpensAt', 'candidacyClosesAt', 'votingStartsAt', 'votingEndsAt'] as const) if (d[k] && cur[k] && minute(d[k]) === minute(cur[k])) d[k] = cur[k];
    // once voting has begun the rules are frozen; only texts can change, and the end can be pushed later while voting runs
    const rulesChanged =
      d.maxChoices !== cur.maxChoices ||
      d.seats !== cur.seats ||
      (d.membersOnly ?? true) !== cur.membersOnly ||
      +d.votingStartsAt !== +cur.votingStartsAt ||
      minute(d.candidacyOpensAt) !== minute(cur.candidacyOpensAt) ||
      minute(d.candidacyClosesAt) !== minute(cur.candidacyClosesAt);
    if (frozen(p) && rulesChanged) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فقط متن‌ها و تمدید زمان پایان ممکن است');
    if (+d.votingEndsAt !== +cur.votingEndsAt) {
      if (p === 'closed' || p === 'published') throw badRequest('election_frozen', 'رأی‌گیری تمام شده؛ زمان پایانش عوض نمی‌شود');
      if (p === 'voting' && +d.votingEndsAt <= Date.now()) throw badRequest('election_frozen', 'زمان پایان باید در آینده باشد؛ برای پایان فوری «پایان رأی‌گیری» را بزنید');
    }
    const e = await this.prisma.election.update({ where: { id }, data: { ...this.fields(d), slug: d.slug ?? cur.slug } });
    await this.audit.log({ actorId: u.id, action: 'election.update', entityType: 'elections', entityId: id });
    return e;
  }

  /** draft → live (shown on the site; phases follow the clock). */
  async open(u: AuthUser, id: bigint) {
    const e = await this.byId(id);
    if (e.status !== 'draft') throw badRequest('bad_status', 'انتخابات قبلاً باز شده');
    await this.prisma.election.update({ where: { id }, data: { status: stored(phase({ ...e, status: 'candidacy' })) } });
    await this.audit.log({ actorId: u.id, action: 'election.open', entityType: 'elections', entityId: id });
    return { ok: true };
  }

  // candidates
  candidates(electionId: bigint) {
    return this.prisma.electionCandidate.findMany({
      where: { electionId },
      orderBy: [{ status: 'asc' }, { sortOrder: 'asc' }],
      include: { user: { select: { id: true, phone: true, membership: { select: { status: true } } } } },
    });
  }

  async addCandidate(electionId: bigint, d: CandidateDto) {
    const e = await this.byId(electionId);
    if (frozen(phase(e))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری نامزد اضافه نمی‌شود');
    if (d.userId && (await this.prisma.electionCandidate.findUnique({ where: { electionId_userId: { electionId, userId: d.userId } } })))
      throw conflict('already_candidate', 'این کاربر قبلاً نامزد شده');
    return this.prisma.electionCandidate.create({ data: { ...d, electionId, status: 'approved' } });
  }

  /**
   * Once voting has begun, who a candidate is (account, name, major, year) and where they stand on the ballot are
   * fixed: renaming one would hand their votes to someone else. Their statement and photo can still be corrected.
   */
  async editCandidate(u: AuthUser, id: bigint, d: CandidateDto) {
    const c = await this.prisma.electionCandidate.findUnique({ where: { id }, include: { election: true } });
    if (!c) throw notFound();
    if (frozen(phase(c.election))) {
      // a field left out of the request isn't being changed
      const same = (a: unknown, b: unknown) => a === undefined || (a ?? null) === (b ?? null);
      const fixed = [
        [d.userId, c.userId],
        [d.fullNameFa, c.fullNameFa],
        [d.fullNameEn, c.fullNameEn],
        [d.major, c.major],
        [d.entryYear, c.entryYear],
        [d.sortOrder, c.sortOrder],
      ];
      if (fixed.some(([a, b]) => !same(a, b))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فقط بیانیه و عکس نامزد عوض می‌شود');
    }
    const r = await this.prisma.electionCandidate.update({ where: { id }, data: d });
    await this.audit.log({ actorId: u.id, action: 'candidate.update', entityType: 'election_candidates', entityId: id });
    return r;
  }

  async reviewCandidate(u: AuthUser, id: bigint, status: 'approved' | 'rejected') {
    const c = await this.prisma.electionCandidate.findUnique({ where: { id }, include: { election: true } });
    if (!c) throw notFound();
    if (frozen(phase(c.election))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فهرست نامزدها ثابت است');
    await this.prisma.electionCandidate.update({ where: { id }, data: { status } });
    await this.audit.log({ actorId: u.id, action: `candidate.${status}`, entityType: 'election_candidates', entityId: id });
    return { ok: true };
  }

  async deleteCandidate(u: AuthUser, id: bigint) {
    const c = await this.prisma.electionCandidate.findUnique({ where: { id }, include: { election: true } });
    if (!c) throw notFound();
    // the ballot is fixed once voting starts, even for a candidate nobody has voted for yet
    if (frozen(phase(c.election))) throw badRequest('election_frozen', 'بعد از شروع رأی‌گیری فهرست نامزدها ثابت است');
    if (await this.prisma.electionVote.count({ where: { candidateId: id } })) throw badRequest('candidate_has_votes', 'این نامزد رأی دارد');
    await this.prisma.electionCandidate.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'candidate.delete', entityType: 'election_candidates', entityId: id, details: { fullNameFa: c.fullNameFa } });
    return { ok: true };
  }

  // results
  /** Counts (after voting ends), turnout among eligible members, and the tentative winners. */
  async results(id: bigint) {
    const e = await this.byId(id);
    if (!['closed', 'published'].includes(phase(e))) throw badRequest('voting_not_over', 'نتیجه بعد از پایان رأی‌گیری نمایش داده می‌شود');
    const t = await this.tally(id);
    const eligible = await this.eligibleCount(e);
    return {
      ...t,
      eligible,
      turnoutPercent: eligible ? Math.round((t.voters * 1000) / eligible) / 10 : null,
      seats: e.seats,
      tieAtLastSeat: tieAtLastSeat(t.rows, e.seats),
      provisional: t.rows.slice(0, e.seats).map((r) => r.id),
    };
  }

  /** Marks winners and makes results public. A tie at the last seat needs electedIds (e.g. after a draw). */
  async publish(u: AuthUser, id: bigint, electedIds?: string[]) {
    const r = await this.results(id);
    const e = await this.byId(id);
    if (e.resultsPublishedAt) throw badRequest('already_published', 'نتایج قبلاً اعلام شده');
    let elected = r.provisional;
    if (electedIds) {
      elected = electedIds.map((x) => toBigInt(x, 'electedIds'));
      if (elected.length !== e.seats || elected.some((x) => !r.rows.some((row) => row.id === x))) throw badRequest('bad_elected', `دقیقاً ${e.seats} نامزد تأییدشده انتخاب کنید`);
    } else if (r.tieAtLastSeat) throw conflict('tie', 'برای کرسی آخر تساوی هست؛ برندگان را با electedIds مشخص کنید');
    await this.prisma.$transaction(async (tx) => {
      // conditional: two admins pressing "publish" at once can't both mark winners
      const done = await tx.election.updateMany({ where: { id, resultsPublishedAt: null }, data: { status: 'published', resultsPublishedAt: new Date() } });
      if (done.count !== 1) throw badRequest('already_published', 'نتایج قبلاً اعلام شده');
      await tx.electionCandidate.updateMany({ where: { electionId: id }, data: { isElected: false } });
      await tx.electionCandidate.updateMany({ where: { id: { in: elected } }, data: { isElected: true } });
    });
    await this.audit.log({ actorId: u.id, action: 'election.publish', entityType: 'elections', entityId: id, details: { elected: elected.map(String), override: !!electedIds } });
    return { ok: true, elected };
  }
}
