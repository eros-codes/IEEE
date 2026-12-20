import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

/** No heartbeat and no media request for this long: the playback is over (a paused tab left open). */
export const PLAYBACK_IDLE_MS = 2 * 3600_000;
/** How often a media request may write last_seen_at (range requests come many times a minute). */
const TOUCH_EVERY_MS = 60_000;
/** Answers about a playback being open are reused this long (media range requests); replacing one clears it. */
const CACHE_MS = 15_000;
/** Watermark-friendly: no 0/O, 1/I/L. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const REPLACED_MESSAGE = 'این حساب اکنون روی دستگاه یا زبانهٔ دیگری ویدیو پخش می‌کند؛ هر حساب تنها یک پخش هم‌زمان دارد.';
export const REVOKED_MESSAGE = 'پخش ویدیو برای این حساب متوقف شده است؛ با انجمن تماس بگیرید.';
export const BLOCKED_MESSAGE = 'دسترسی این حساب به ویدیو و فایل‌های دوره‌ها به‌خاطر استفادهٔ غیرعادی بسته شده است؛ برای پیگیری با انجمن تماس بگیرید.';

export interface PlaybackStart {
  userId: bigint;
  lessonId: bigint;
  courseId: bigint;
  authSessionId: bigint | null;
  /** a student: counts toward one stream at a time (the course's staff checking videos don't) */
  limited: boolean;
  ip: string | null;
  userAgent: string | null;
}

export type PlaybackState = 'open' | 'replaced' | 'revoked' | 'expired' | 'missing';

/**
 * Playback sessions: one row per play of a lesson by a signed-in viewer.
 * A student starting a playback ends their other open ones ('replaced'); every media link and heartbeat carries the
 * session id and stops working once it's ended. The id (12 characters) is printed in the player's watermark.
 */
@Injectable()
export class PlaybackService {
  private cache = new Map<string, { state: PlaybackState; at: number; touched: number }>();
  constructor(private prisma: PrismaService) {}

  static newId() {
    let s = '';
    for (let i = 0; i < 12; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    return s;
  }

  /** XXXX-XXXX-XXXX, as the watermark shows it. */
  static code(id: string) {
    return id.replace(/(.{4})(?=.)/g, '$1-');
  }

  async start(p: PlaybackStart) {
    const id = PlaybackService.newId();
    const replaced = await this.prisma.$transaction(async (tx) => {
      // two plays at the same moment (two tabs) can't both survive: per-user lock, namespace 4
      if (p.limited) await tx.$executeRaw`SELECT pg_advisory_xact_lock(4, ${Number(p.userId % 2147483647n)}::int)`;
      const open = p.limited ? await tx.playbackSession.findMany({ where: { userId: p.userId, limited: true, endedAt: null }, select: { id: true } }) : [];
      if (open.length) await tx.playbackSession.updateMany({ where: { id: { in: open.map((o) => o.id) }, endedAt: null }, data: { endedAt: new Date(), endReason: 'replaced' } });
      await tx.playbackSession.create({
        data: {
          id,
          userId: p.userId,
          lessonId: p.lessonId,
          courseId: p.courseId,
          authSessionId: p.authSessionId,
          limited: p.limited,
          ip: p.ip,
          userAgent: p.userAgent?.slice(0, 300) ?? null,
        },
      });
      return open.map((o) => o.id);
    });
    for (const r of replaced) this.cache.set(r, { state: 'replaced', at: Date.now(), touched: 0 });
    return id;
  }

  private stateOf(row: { endedAt: Date | null; endReason: string | null; lastSeenAt: Date } | null): PlaybackState {
    if (!row) return 'missing';
    if (row.endedAt) return row.endReason === 'revoked' ? 'revoked' : 'replaced';
    return Date.now() - row.lastSeenAt.getTime() > PLAYBACK_IDLE_MS ? 'expired' : 'open';
  }

  /**
   * A media request (a video byte range, an HLS key or playlist): is its playback still open? Keeps it alive
   * (last_seen_at at most once a minute) and caches the answer briefly, so a stream doesn't query on every range.
   */
  async touch(id: string): Promise<PlaybackState> {
    const now = Date.now();
    const c = this.cache.get(id);
    if (c && now - c.at < CACHE_MS && c.state !== 'open') return c.state;
    if (c && c.state === 'open' && now - c.at < CACHE_MS && now - c.touched < TOUCH_EVERY_MS) return 'open';
    const row = await this.prisma.playbackSession.findUnique({ where: { id }, select: { endedAt: true, endReason: true, lastSeenAt: true } });
    const state = this.stateOf(row);
    let touched = c?.touched ?? 0;
    if (state === 'open' && now - touched >= TOUCH_EVERY_MS) {
      await this.prisma.playbackSession.updateMany({ where: { id, endedAt: null }, data: { lastSeenAt: new Date() } });
      touched = now;
    }
    this.cache.set(id, { state, at: now, touched });
    if (this.cache.size > 5000) for (const [k, v] of this.cache) if (now - v.at > CACHE_MS) this.cache.delete(k);
    return state;
  }

  /**
   * The player's heartbeat for its playback: must be the viewer's own and still open (409 playback_replaced
   * otherwise, so the player stops and offers to play here instead). Returns the row.
   */
  async heartbeat(userId: bigint, id: string, lessonId: bigint) {
    const row = await this.prisma.playbackSession.findUnique({ where: { id } });
    if (!row || row.userId !== userId || row.lessonId !== lessonId) throw notFound('playback_not_found', 'این پخش یافت نشد؛ لطفاً صفحه را دوباره باز کنید');
    const state = this.stateOf(row);
    if (state === 'replaced') throw conflict('playback_replaced', REPLACED_MESSAGE);
    if (state === 'revoked') throw conflict('playback_revoked', REVOKED_MESSAGE);
    await this.prisma.playbackSession.updateMany({ where: { id, endedAt: null }, data: { lastSeenAt: new Date() } });
    this.cache.set(id, { state: 'open', at: Date.now(), touched: Date.now() });
    return row;
  }

  /** For the player, after its stream failed: why (the viewer's own playbacks only). */
  async status(userId: bigint, id: string) {
    const row = await this.prisma.playbackSession.findUnique({ where: { id }, select: { userId: true, endedAt: true, endReason: true, lastSeenAt: true } });
    if (!row || row.userId !== userId) throw notFound('playback_not_found', 'این پخش پیدا نشد');
    const state = this.stateOf(row);
    return { state, message: state === 'replaced' ? REPLACED_MESSAGE : state === 'revoked' ? REVOKED_MESSAGE : null };
  }

  /** Whose playback this is (null: no such playback). */
  async ownerOf(id: string) {
    return (await this.prisma.playbackSession.findUnique({ where: { id }, select: { userId: true } }))?.userId ?? null;
  }

  /** Ends every open playback of a user (an admin stopping a shared account). */
  async revokeAll(userId: bigint) {
    const open = await this.prisma.playbackSession.findMany({ where: { userId, endedAt: null }, select: { id: true } });
    if (!open.length) return 0;
    await this.prisma.playbackSession.updateMany({ where: { id: { in: open.map((o) => o.id) }, endedAt: null }, data: { endedAt: new Date(), endReason: 'revoked' } });
    for (const o of open) this.cache.set(o.id, { state: 'revoked', at: Date.now(), touched: 0 });
    return open.length;
  }

  /** An admin shut this account out of course videos and attachments. */
  async isBlocked(userId: bigint) {
    return (await this.prisma.playbackBlock.count({ where: { userId } })) > 0;
  }

  /** Blocks (or re-words the reason of) an account and ends its open playbacks. Returns how many were ended. */
  async block(userId: bigint, reason: string, by: bigint) {
    await this.prisma.playbackBlock.upsert({ where: { userId }, create: { userId, reason, blockedBy: by }, update: { reason, blockedBy: by } });
    return this.revokeAll(userId);
  }

  async unblock(userId: bigint) {
    return (await this.prisma.playbackBlock.deleteMany({ where: { userId } })).count > 0;
  }
}
