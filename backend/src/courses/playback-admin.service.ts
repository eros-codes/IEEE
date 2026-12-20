import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { PlaybackService } from './playback.service';

/**
 * What counts as "suspicious" for one account's paid-lesson playbacks in a window. One person moves between home,
 * the university and mobile data, and has a phone and a laptop; an account shared by a group, or sold, shows up as
 * many addresses, networks and browsers, and as playbacks that keep taking over from each other.
 */
export const SUSPICIOUS = {
  24: { ips: 4, networks: 3, devices: 3, replaced: 10 },
  168: { ips: 8, networks: 5, devices: 4, replaced: 30 },
} as const;
export type SuspiciousWindow = keyof typeof SUSPICIOUS;

interface Counts {
  userId: bigint;
  sessions: number;
  ips: number;
  networks: number;
  devices: number;
  replaced: number;
  courses: number;
  lastSeenAt: Date;
}

const SESSION_SELECT = {
  id: true,
  ip: true,
  userAgent: true,
  limited: true,
  startedAt: true,
  lastSeenAt: true,
  endedAt: true,
  endReason: true,
  lesson: { select: { id: true, titleFa: true } },
  course: { select: { id: true, slug: true, titleFa: true } },
} as const;

/** The network part of an address: the first two parts of an IPv4 (a /16), the first three groups of an IPv6. */
const NETWORK_SQL = `COALESCE(substring(ip from '^([0-9]+[.][0-9]+)[.]'), substring(lower(ip) from '^([0-9a-f]*:[0-9a-f]*:[0-9a-f]*)'))`;

/** Admin side of playback sessions: who is behind a watermark code, accounts that look shared, and blocking them. */
@Injectable()
export class PlaybackAdminService {
  constructor(
    private prisma: PrismaService,
    private playback: PlaybackService,
    private audit: AuditService,
  ) {}

  /** The playback a watermark code (XXXX-XXXX-XXXX, from a leaked recording or screenshot) belongs to. */
  async lookup(actorId: bigint, code: string, ip: string | null) {
    const id = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{12}$/.test(id)) throw badRequest('bad_code', 'کد واترمارک ۱۲ حرف و رقمه، مثل ABCD-EFGH-JKMN');
    const s = await this.prisma.playbackSession.findUnique({ where: { id }, select: { ...SESSION_SELECT, userId: true } });
    await this.audit.log({ actorId, action: 'playback.lookup', entityType: 'playback_sessions', details: { code: PlaybackService.code(id), found: !!s }, ip });
    if (!s) throw notFound('playback_not_found', 'پخشی با این کد پیدا نشد');
    const { userId, ...session } = s;
    return { session: this.row(session), account: await this.account(userId) };
  }

  /** One account: who, blocked or not, its recent playbacks and the last 24 hours in numbers. */
  async account(userId: bigint) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, email: true } });
    if (!u) throw notFound();
    const [block, recent, [day]] = await Promise.all([
      this.prisma.playbackBlock.findUnique({ where: { userId }, select: { reason: true, createdAt: true, actor: { select: { firstNameFa: true, lastNameFa: true } } } }),
      this.prisma.playbackSession.findMany({ where: { userId }, orderBy: { startedAt: 'desc' }, take: 30, select: SESSION_SELECT }),
      this.counts(new Date(Date.now() - 24 * 3600_000), userId),
    ]);
    return {
      user: { id: u.id, name: `${u.firstNameFa} ${u.lastNameFa}`.trim(), phone: u.phone, email: u.email },
      block: block ? { reason: block.reason, createdAt: block.createdAt, by: block.actor ? `${block.actor.firstNameFa} ${block.actor.lastNameFa}`.trim() : null } : null,
      last24h: day
        ? { sessions: day.sessions, ips: day.ips, networks: day.networks, devices: day.devices, replaced: day.replaced }
        : { sessions: 0, ips: 0, networks: 0, devices: 0, replaced: 0 },
      recent: recent.map((r) => this.row(r)),
    };
  }

  /** Accounts over any of the thresholds in the last 24 hours or 7 days, most networks first. */
  async suspicious(hours: SuspiciousWindow) {
    const t = SUSPICIOUS[hours];
    const rows = (await this.counts(new Date(Date.now() - hours * 3600_000))).filter(
      (r) => r.ips >= t.ips || r.networks >= t.networks || r.devices >= t.devices || r.replaced >= t.replaced,
    );
    rows.sort((a, b) => b.networks - a.networks || b.ips - a.ips || b.devices - a.devices || b.replaced - a.replaced);
    const top = rows.slice(0, 100);
    const ids = top.map((r) => r.userId);
    const [users, blocks] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } }),
      this.prisma.playbackBlock.findMany({ where: { userId: { in: ids } }, select: { userId: true } }),
    ]);
    const byId = new Map(users.map((u) => [u.id.toString(), u]));
    const blocked = new Set(blocks.map((b) => b.userId.toString()));
    return {
      hours,
      thresholds: t,
      total: rows.length,
      items: top.map((r) => {
        const u = byId.get(r.userId.toString());
        return {
          user: { id: r.userId, name: u ? `${u.firstNameFa} ${u.lastNameFa}`.trim() : '', phone: u?.phone ?? null },
          sessions: r.sessions,
          ips: r.ips,
          networks: r.networks,
          devices: r.devices,
          replaced: r.replaced,
          courses: r.courses,
          lastSeenAt: r.lastSeenAt,
          blocked: blocked.has(r.userId.toString()),
          reasons: [r.networks >= t.networks && 'networks', r.ips >= t.ips && 'ips', r.devices >= t.devices && 'devices', r.replaced >= t.replaced && 'replaced'].filter(
            (x): x is 'networks' | 'ips' | 'devices' | 'replaced' => !!x,
          ),
        };
      }),
    };
  }

  async blocks() {
    const rows = await this.prisma.playbackBlock.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        reason: true,
        createdAt: true,
        user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } },
        actor: { select: { firstNameFa: true, lastNameFa: true } },
      },
    });
    return rows.map((b) => ({
      user: { id: b.user.id, name: `${b.user.firstNameFa} ${b.user.lastNameFa}`.trim(), phone: b.user.phone },
      reason: b.reason,
      createdAt: b.createdAt,
      by: b.actor ? `${b.actor.firstNameFa} ${b.actor.lastNameFa}`.trim() : null,
    }));
  }

  async revoke(actorId: bigint, userId: bigint, ip: string | null) {
    await this.mustExist(userId);
    const ended = await this.playback.revokeAll(userId);
    await this.audit.log({ actorId, action: 'playback.revoke', entityType: 'users', entityId: userId, details: { ended }, ip });
    return { ended };
  }

  async block(actorId: bigint, userId: bigint, reason: string, ip: string | null) {
    await this.mustExist(userId);
    if (userId === actorId) throw badRequest('self_block', 'نمی‌توانید دسترسی حساب خود را مسدود کنید');
    const ended = await this.playback.block(userId, reason, actorId);
    await this.audit.log({ actorId, action: 'playback.block', entityType: 'users', entityId: userId, details: { reason, ended }, ip });
    return { ended };
  }

  async unblock(actorId: bigint, userId: bigint, ip: string | null) {
    if (!(await this.playback.unblock(userId))) throw notFound('not_blocked', 'دسترسی این حساب بسته نیست');
    await this.audit.log({ actorId, action: 'playback.unblock', entityType: 'users', entityId: userId, ip });
    return { ok: true };
  }

  private async mustExist(userId: bigint) {
    if (!(await this.prisma.user.count({ where: { id: userId } }))) throw notFound('user_not_found', 'کاربر پیدا نشد');
  }

  private row(s: {
    id: string;
    ip: string | null;
    userAgent: string | null;
    limited: boolean;
    startedAt: Date;
    lastSeenAt: Date;
    endedAt: Date | null;
    endReason: string | null;
    lesson: { id: bigint; titleFa: string };
    course: { id: bigint; slug: string; titleFa: string };
  }) {
    const { id, ...rest } = s;
    return { code: PlaybackService.code(id), ...rest };
  }

  /** Per account: playbacks of paid lessons since `since`, distinct addresses / networks / browsers, take-overs. */
  private counts(since: Date, userId?: bigint) {
    return this.prisma.$queryRawUnsafe<Counts[]>(
      `SELECT user_id AS "userId", count(*)::int AS sessions, count(DISTINCT ip)::int AS ips,
              count(DISTINCT ${NETWORK_SQL})::int AS networks, count(DISTINCT user_agent)::int AS devices,
              (count(*) FILTER (WHERE end_reason = 'replaced'))::int AS replaced, count(DISTINCT course_id)::int AS courses,
              max(last_seen_at) AS "lastSeenAt"
         FROM playback_sessions
        WHERE limited AND started_at >= $1 ${userId ? 'AND user_id = $2' : ''}
        GROUP BY user_id`,
      since,
      ...(userId ? [userId] : []),
    );
  }
}
