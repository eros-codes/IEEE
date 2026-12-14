import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { EventAccess } from './event-access.service';
import type { ScoresDto } from './events.dto';

/** Competitions: scores (one row per entrant per round), standings, teams. */
@Injectable()
export class CompetitionService {
  constructor(
    private prisma: PrismaService,
    private access: EventAccess,
    private audit: AuditService,
  ) {}

  /** Standings: disqualified last, then total (desc), then best time (asc); ties share a rank. */
  async leaderboard(eventId: bigint, round?: number) {
    const scores = await this.prisma.competitionScore.findMany({
      // a participant whose registration was cancelled afterwards drops off the board (a team stays: it's the team's result)
      where: { eventId, roundNo: round, OR: [{ teamId: { not: null } }, { registration: { status: 'confirmed' } }] },
      include: { team: { select: { id: true, name: true } }, registration: { select: { id: true, user: { select: { firstNameFa: true, lastNameFa: true } } } } },
    });
    const rows = new Map<
      string,
      {
        key: string;
        teamId: bigint | null;
        registrationId: bigint | null;
        name: string;
        total: number;
        bestTimeMs: number | null;
        rounds: Record<number, number>;
        disqualified: boolean;
      }
    >();
    for (const s of scores) {
      const key = s.teamId ? `t${s.teamId}` : `r${s.registrationId}`;
      const name = s.team?.name ?? `${s.registration?.user.firstNameFa} ${s.registration?.user.lastNameFa}`;
      const r = rows.get(key) ?? { key, teamId: s.teamId, registrationId: s.registrationId, name, total: 0, bestTimeMs: null, rounds: {}, disqualified: false };
      r.total += s.score;
      r.rounds[s.roundNo] = s.score;
      if (s.bestTimeMs !== null) r.bestTimeMs = r.bestTimeMs === null ? s.bestTimeMs : Math.min(r.bestTimeMs, s.bestTimeMs);
      r.disqualified ||= s.isDisqualified;
      rows.set(key, r);
    }
    const sorted = [...rows.values()].sort(
      (a, b) => Number(a.disqualified) - Number(b.disqualified) || b.total - a.total || (a.bestTimeMs ?? Infinity) - (b.bestTimeMs ?? Infinity),
    );
    let rank = 0;
    return sorted.map((r, i) => {
      const prev = sorted[i - 1];
      if (!prev || prev.total !== r.total || prev.bestTimeMs !== r.bestTimeMs || prev.disqualified !== r.disqualified) rank = i + 1;
      return { rank: r.disqualified ? null : rank, ...r };
    });
  }

  /** Public board of a published event (optionally one round). */
  async publicBoard(slug: string, round?: string) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published', archivedAt: null }, select: { id: true } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const r = round ? Number(round) : undefined;
    if (r !== undefined && (!Number.isInteger(r) || r < 1)) throw badRequest('bad_round', 'شمارهٔ راند معتبر نیست');
    const rounds = await this.prisma.competitionScore.findMany({
      where: { eventId: e.id },
      distinct: ['roundNo'],
      select: { roundNo: true, roundLabelFa: true },
      orderBy: { roundNo: 'asc' },
    });
    return { rounds, rows: await this.leaderboard(e.id, r) };
  }

  async teams(u: AuthUser, eventId: bigint) {
    await this.access.assertManage(u, eventId);
    return this.prisma.eventTeam.findMany({
      where: { eventId },
      orderBy: { createdAt: 'asc' },
      include: {
        leaderUser: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } },
        eventRegistrations: { where: { status: { not: 'cancelled' } }, select: { id: true, status: true, user: { select: { firstNameFa: true, lastNameFa: true } } } },
      },
    });
  }

  async setScores(u: AuthUser, eventId: bigint, d: ScoresDto) {
    await this.access.assertManage(u, eventId);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    for (const s of d.entries) {
      if (e.isTeamBased ? !s.teamId || s.registrationId : !s.registrationId || s.teamId)
        throw badRequest('score_entrant', e.isTeamBased ? 'برای رویداد تیمی teamId بفرستید' : 'برای رویداد انفرادی registrationId بفرستید');
    }
    const teamIds = d.entries.filter((s) => s.teamId).map((s) => s.teamId!);
    const regIds = d.entries.filter((s) => s.registrationId).map((s) => s.registrationId!);
    if (teamIds.length && (await this.prisma.eventTeam.count({ where: { id: { in: teamIds }, eventId } })) !== new Set(teamIds.map(String)).size)
      throw badRequest('bad_entrant', 'تیم متعلق به این رویداد نیست');
    // a team under the minimum size doesn't compete: it gets no score (removing one or disqualifying it is fine)
    const scored = d.entries.filter((s) => s.teamId && s.score !== null && !s.isDisqualified).map((s) => s.teamId!);
    if (e.minTeamSize && scored.length) {
      const teams = await this.prisma.eventTeam.findMany({
        where: { id: { in: scored } },
        select: { name: true, _count: { select: { eventRegistrations: { where: { status: 'confirmed' } } } } },
      });
      const bad = teams.find((t) => t._count.eventRegistrations < e.minTeamSize!);
      if (bad) throw badRequest('team_incomplete', `تیم «${bad.name}» ${bad._count.eventRegistrations} عضو قطعی دارد؛ حداقل ${e.minTeamSize} نفر لازم است`);
    }
    if (regIds.length && (await this.prisma.eventRegistration.count({ where: { id: { in: regIds }, eventId, status: 'confirmed' } })) !== new Set(regIds.map(String)).size)
      throw badRequest('bad_entrant', 'شرکت‌کننده متعلق به این رویداد نیست');
    await this.prisma.$transaction(async (tx) => {
      // one save at a time per event (namespace 2 = scores): two judges saving the same round can't both insert a row for one entrant
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(2, ${Number(eventId)}::int)`;
      for (const s of d.entries) {
        const where = s.teamId ? { teamId: s.teamId, roundNo: s.roundNo } : { registrationId: s.registrationId, roundNo: s.roundNo };
        if (s.score === null) {
          // a score entered by mistake: the entrant isn't in this round at all (0 would still rank them)
          await tx.competitionScore.deleteMany({ where: { ...where, eventId } });
          continue;
        }
        const data = {
          score: s.score,
          roundLabelFa: s.roundLabelFa ?? null,
          bestTimeMs: s.bestTimeMs ?? null,
          isDisqualified: s.isDisqualified ?? false,
          note: s.note ?? null,
          recordedBy: u.id,
          recordedAt: new Date(),
        };
        const cur = await tx.competitionScore.findFirst({ where });
        if (cur) await tx.competitionScore.update({ where: { id: cur.id }, data });
        else await tx.competitionScore.create({ data: { ...data, eventId, teamId: s.teamId ?? null, registrationId: s.registrationId ?? null, roundNo: s.roundNo } });
      }
      // a round has one name: renaming it in this save renames it for everyone already in the round
      for (const [roundNo, label] of new Map(d.entries.filter((s) => s.score !== null).map((s) => [s.roundNo, s.roundLabelFa ?? null])))
        await tx.competitionScore.updateMany({ where: { eventId, roundNo }, data: { roundLabelFa: label } });
    });
    await this.audit.log({ actorId: u.id, action: 'event.scores', entityType: 'competition_scores', entityId: eventId, details: { entries: d.entries.length } });
    return { rows: await this.leaderboard(eventId) };
  }

  /** Every recorded score and the standings they make. */
  async scoreRows(u: AuthUser, eventId: bigint) {
    await this.access.assertManage(u, eventId);
    const [scores, rows] = await Promise.all([
      this.prisma.competitionScore.findMany({
        where: { eventId },
        orderBy: [{ roundNo: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          teamId: true,
          registrationId: true,
          roundNo: true,
          roundLabelFa: true,
          score: true,
          bestTimeMs: true,
          isDisqualified: true,
          note: true,
          recordedAt: true,
          recordedBy2: { select: { firstNameFa: true, lastNameFa: true } },
        },
      }),
      this.leaderboard(eventId),
    ]);
    return { scores, rows };
  }
}
