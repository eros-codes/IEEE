import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { badRequest } from '../common/errors';
import { hmac, safeEqualHex } from '../common/utils/crypto';
import { AppConfig } from '../config/app-config';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { PrivateStorage, randomKey, sniffMime, UPLOAD_KINDS } from '../storage/storage.service';
import { mp4DurationSeconds } from './mp4';

export interface PlaybackInfo {
  kind: 'mp4' | 'hls' | 'player';
  url: string;
  expiresAt: Date;
}

const PLAY_TTL_S = 4 * 3600;

/**
 * Lesson videos.
 *  local  — the MP4 is kept in private storage and streamed (with Range) through /api/media/stream/:token,
 *           a link signed for one user and expiring in 4h. Good for development and small deployments.
 *  arvan  — the MP4 goes to private storage, Arvan VOD pulls it from a signed link, transcodes it, and the job
 *           'vod.poll' marks the lesson ready. Playback uses Arvan's secure links (IP + expiry).
 *           The Arvan calls follow VOD API 2.0 but haven't been run against a live account yet — check the field
 *           names in ArvanAdapter against a real response before relying on it.
 * video_asset_id: "local:<key>" or "arvan:<videoId>|<sourceKey>".
 */
@Injectable()
export class VodService implements OnModuleInit {
  private readonly log = new Logger('VOD');
  constructor(
    private prisma: PrismaService,
    private priv: PrivateStorage,
    private cfg: AppConfig,
    private jobs: JobsService,
  ) {}

  onModuleInit() {
    this.jobs.handle<{ lessonId: string; tries: number }>('vod.poll', (d) => this.poll(BigInt(d.lessonId), d.tries));
  }

  private sign(payload: string) {
    return hmac(this.cfg.get('OTP_SECRET'), `media:${payload}`);
  }
  /** token = base64url(json).sig */
  token(data: Record<string, string | number>) {
    const body = Buffer.from(JSON.stringify(data)).toString('base64url');
    return `${body}.${this.sign(body)}`;
  }
  readToken<T>(token: string): T | null {
    const [body, sig] = token.split('.');
    if (!body || !sig || !/^[0-9a-f]{64}$/.test(sig) || !safeEqualHex(sig, this.sign(body))) return null;
    try {
      const d = JSON.parse(Buffer.from(body, 'base64url').toString()) as T & { exp: number };
      return d.exp > Date.now() / 1000 ? d : null;
    } catch {
      return null;
    }
  }

  /** Stores an uploaded MP4 for a lesson (replacing an older one). */
  async upload(lessonId: bigint, userId: bigint, file: Express.Multer.File | undefined) {
    if (!file?.path) throw badRequest('file_required', 'فایلی ارسال نشده');
    try {
      const head = Buffer.alloc(16);
      const { open } = await import('node:fs/promises');
      const fh = await open(file.path, 'r');
      await fh.read(head, 0, 16, 0);
      await fh.close();
      if (sniffMime(head) !== 'video/mp4') throw badRequest('file_type', 'فقط ویدیوی MP4');
      if (file.size > UPLOAD_KINDS.video.maxBytes) throw badRequest('file_too_large', 'حجم ویدیو حداکثر ۴ گیگابایت');
      const lesson = await this.prisma.courseLesson.findUniqueOrThrow({ where: { id: lessonId } });
      const duration = await mp4DurationSeconds(file.path);
      const key = `videos/${lessonId}/${randomKey()}.mp4`;
      await this.priv.putFile(key, file.path, 'video/mp4');
      const old = lesson.videoAssetId;
      if (this.cfg.get('VOD_DRIVER') === 'local') {
        await this.prisma.courseLesson.update({
          where: { id: lessonId },
          data: {
            videoAssetId: `local:${key}`,
            videoStatus: 'ready',
            videoError: null,
            durationSeconds: duration ?? lesson.durationSeconds,
            uploadedBy: userId,
            uploadedAt: new Date(),
          },
        });
      } else {
        const src = `${this.cfg.get('API_PUBLIC_URL')}/media/source/${this.token({ k: key, exp: Math.floor(Date.now() / 1000) + 12 * 3600 })}`;
        const videoId = await this.arvan().create(lesson.titleFa, src);
        await this.prisma.courseLesson.update({
          where: { id: lessonId },
          data: {
            videoAssetId: `arvan:${videoId}|${key}`,
            videoStatus: 'processing',
            videoError: null,
            durationSeconds: duration ?? lesson.durationSeconds,
            uploadedBy: userId,
            uploadedAt: new Date(),
          },
        });
        await this.jobs.add('vod.poll', { lessonId: lessonId.toString(), tries: 0 }, { attempts: 1 });
      }
      if (old) await this.removeAsset(old);
      return this.prisma.courseLesson.findUniqueOrThrow({ where: { id: lessonId }, select: { id: true, videoStatus: true, durationSeconds: true, uploadedAt: true } });
    } finally {
      await unlink(file.path).catch(() => undefined);
    }
  }

  async removeAsset(assetId: string) {
    try {
      if (assetId.startsWith('local:')) await this.priv.remove(assetId.slice(6));
      else if (assetId.startsWith('arvan:')) {
        const [vid, key] = assetId.slice(6).split('|');
        await this.priv.remove(key).catch(() => undefined);
        await this.arvan().remove(vid);
      }
    } catch (e) {
      this.log.warn(`could not remove ${assetId}: ${(e as Error).message}`);
    }
  }

  /** Arvan: checks transcoding every minute for up to 6 hours. */
  private async poll(lessonId: bigint, tries: number) {
    const l = await this.prisma.courseLesson.findUnique({ where: { id: lessonId } });
    if (!l?.videoAssetId?.startsWith('arvan:') || l.videoStatus !== 'processing') return;
    const [vid, key] = l.videoAssetId.slice(6).split('|');
    const v = await this.arvan().get(vid);
    if (v.status === 'ready') {
      await this.prisma.courseLesson.update({ where: { id: lessonId }, data: { videoStatus: 'ready', durationSeconds: v.duration ?? l.durationSeconds } });
      await this.priv.remove(key).catch(() => undefined); // Arvan has its own copy now
      return;
    }
    if (v.status === 'failed' || tries >= 360) {
      await this.prisma.courseLesson.update({
        where: { id: lessonId },
        data: { videoStatus: 'failed', videoError: v.status === 'failed' ? 'پردازش ویدیو در آروان ناموفق بود' : 'پردازش ویدیو بیش از حد طول کشید' },
      });
      return;
    }
    await new Promise((r) => setTimeout(r, this.cfg.get('NODE_ENV') === 'test' ? 10 : 60_000));
    await this.jobs.add('vod.poll', { lessonId: lessonId.toString(), tries: tries + 1 }, { attempts: 1 });
  }

  async playback(assetId: string, userId: bigint, ip: string | null): Promise<PlaybackInfo> {
    const exp = Math.floor(Date.now() / 1000) + PLAY_TTL_S;
    const expiresAt = new Date(exp * 1000);
    if (assetId.startsWith('local:')) {
      const key = assetId.slice(6);
      if (this.priv.isS3) return { kind: 'mp4', url: await this.priv.presign(key, PLAY_TTL_S), expiresAt };
      return { kind: 'mp4', url: `${this.cfg.get('API_PUBLIC_URL')}/media/stream/${this.token({ k: key, u: userId.toString(), exp })}`, expiresAt };
    }
    const [vid] = assetId.slice(6).split('|');
    const v = await this.arvan().get(vid, ip ?? undefined, exp);
    if (!v.playUrl) throw badRequest('video_not_ready', 'ویدیو هنوز آماده نیست');
    return { kind: v.hls ? 'hls' : 'player', url: v.playUrl, expiresAt };
  }

  private arvan() {
    return new ArvanAdapter(this.cfg.get('ARVAN_API_KEY')!, this.cfg.get('ARVAN_VOD_CHANNEL_ID')!);
  }
}

/** ArvanCloud VOD 2.0 (https://napi.arvancloud.ir/vod/2.0). */
export class ArvanAdapter {
  private readonly base = 'https://napi.arvancloud.ir/vod/2.0';
  constructor(
    private key: string,
    private channel: string,
  ) {}
  private async call(method: string, path: string, body?: object) {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        Authorization: this.key.startsWith('Apikey ') ? this.key : `Apikey ${this.key}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>; message?: string };
    if (!res.ok) throw new Error(`arvan ${method} ${path}: ${res.status} ${json.message ?? ''}`);
    return json.data ?? {};
  }
  async create(title: string, videoUrl: string) {
    const d = await this.call('POST', `/channels/${this.channel}/videos`, { title: title.slice(0, 200), video_url: videoUrl, convert_mode: 'auto' });
    return String(d.id);
  }
  async get(id: string, secureIp?: string, secureExpire?: number) {
    const q = new URLSearchParams();
    if (secureIp) q.set('secure_ip', secureIp);
    if (secureExpire) q.set('secure_expire_time', String(secureExpire));
    const d = await this.call('GET', `/videos/${id}${q.size ? `?${q}` : ''}`);
    const status = String(d.status ?? '').toLowerCase();
    const hls = typeof d.hls_playlist === 'string' ? d.hls_playlist : null;
    return {
      status: ['complete', 'completed', 'ready', 'done'].includes(status) ? 'ready' : ['failed', 'error'].includes(status) ? 'failed' : 'processing',
      duration:
        typeof d.file_info === 'object' && d.file_info && typeof (d.file_info as { general?: { duration?: number } }).general?.duration === 'number'
          ? Math.round((d.file_info as { general: { duration: number } }).general.duration)
          : null,
      hls,
      playUrl: hls ?? (typeof d.player_url === 'string' ? d.player_url : null),
    };
  }
  async remove(id: string) {
    await this.call('DELETE', `/videos/${id}`);
  }
}
