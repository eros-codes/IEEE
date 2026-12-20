import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { PiiService } from '../common/pii.service';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { PrivateStorage, StorageService } from '../storage/storage.service';
import { PlaybackService } from './playback.service';

const run = promisify(execFile);

/** The ladder: each rendition up to the source's own height (the lowest one always, at most the source's height). */
const LADDER = [
  { name: '360p', height: 360, maxrate: 900_000, audio: 96_000 },
  { name: '720p', height: 720, maxrate: 2_800_000, audio: 128_000 },
  { name: '1080p', height: 1080, maxrate: 5_000_000, audio: 128_000 },
] as const;
const SEGMENT_S = 6;
/** Stands for the key's link in a stored playlist; replaced per viewer when the playlist is served. */
const KEY_PLACEHOLDER = '__KEY__';

export interface Rendition {
  name: string;
  height: number;
  width: number;
  bandwidth: number;
  /** the variant playlist as ffmpeg wrote it: segment file names, the key line with KEY_PLACEHOLDER */
  playlist: string;
}

/**
 * Lesson videos as encrypted HLS (VOD_DRIVER=hls).
 *
 * After an upload the job 'vod.hls' runs ffmpeg on the MP4 (one conversion at a time per process): 360p, 720p and
 * 1080p (as far as the source goes), 6-second segments, every segment encrypted with one AES-128 key per video.
 * The segments go to public storage under hls/<asset>/<rendition>/ (they're useless without the key and can sit
 * behind a CDN); the key (encrypted with PII_KEY) and the playlists stay in the database.
 *
 * Playing: the API serves each viewer their own master and variant playlists, with a key link signed for their
 * playback session. The key is given only while that session is open, only to the account it belongs to (the
 * sign-in cookie must match), and the key link stops working after a few minutes. A copied playlist link is no good
 * to someone else, or later.
 */
@Injectable()
export class HlsService implements OnModuleInit, OnApplicationBootstrap {
  private readonly log = new Logger('HLS');
  private queue: Promise<unknown> = Promise.resolve();
  constructor(
    private prisma: PrismaService,
    private priv: PrivateStorage,
    private storage: StorageService,
    private pii: PiiService,
    private jobs: JobsService,
    private cfg: AppConfig,
  ) {}

  onModuleInit() {
    this.jobs.handle<{ assetId: string }>('vod.hls', (d) => this.serial(() => this.convert(d.assetId)));
  }

  /** Switching to hls: lessons still playing a plain MP4 are converted in the background (they keep playing it meanwhile). */
  async onApplicationBootstrap() {
    if (this.cfg.get('VOD_DRIVER') !== 'hls' || process.env.JEST_WORKER_ID) return; // the API's own tests set up their videos
    const lessons = await this.prisma.courseLesson.findMany({
      where: { videoStatus: 'ready', videoAssetId: { startsWith: 'local:' }, hlsAssets: { none: { status: 'processing' } } },
      select: { id: true, videoAssetId: true },
    });
    for (const l of lessons) {
      this.log.log(`lesson ${l.id}: converting its MP4 to HLS`);
      await this.start(l.id, l.videoAssetId!.slice(6), { replaceWhenReady: true });
    }
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  /**
   * A new HLS asset from an MP4 in private storage, converted in the background. `replaceWhenReady`: the lesson keeps
   * its current video until the conversion is done (an MP4 being converted); otherwise the lesson waits as
   * 'processing' (a new upload).
   */
  async start(lessonId: bigint, sourceKey: string, opts: { replaceWhenReady?: boolean } = {}) {
    const id = PlaybackService.newId();
    const key = randomBytes(16);
    await this.prisma.hlsAsset.create({
      data: { id, lessonId, sourceKey, keyEnc: this.pii.encrypt('video_key', key.toString('base64')), keyIv: randomBytes(16).toString('hex') },
    });
    if (!opts.replaceWhenReady) await this.prisma.courseLesson.update({ where: { id: lessonId }, data: { videoStatus: 'processing', videoError: null } });
    await this.jobs.add('vod.hls', { assetId: id }, { attempts: 2 });
    return id;
  }

  private async probe(path: string) {
    const { stdout } = await run(
      this.cfg.get('FFPROBE_PATH'),
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', path],
      { timeout: 60_000 },
    );
    const j = JSON.parse(stdout) as { streams?: { width?: number; height?: number }[]; format?: { duration?: string } };
    const s = j.streams?.[0];
    if (!s?.width || !s?.height) throw new Error('no video stream');
    return { width: s.width, height: s.height, duration: j.format?.duration ? Math.round(Number(j.format.duration)) : null };
  }

  /** The job: MP4 → encrypted HLS renditions → storage; then the lesson plays it. */
  async convert(assetId: string) {
    const a = await this.prisma.hlsAsset.findUnique({ where: { id: assetId } });
    if (!a || a.status !== 'processing' || !a.sourceKey) return;
    const work = join(tmpdir(), `hls-${assetId}`);
    try {
      await rm(work, { recursive: true, force: true });
      await mkdir(work, { recursive: true });
      const key = Buffer.from(this.pii.decrypt('video_key', a.keyEnc)!, 'base64');
      await writeFile(join(work, 'enc.key'), key);
      await writeFile(join(work, 'keyinfo'), `${KEY_PLACEHOLDER}\n${join(work, 'enc.key')}\n${a.keyIv}\n`);

      const renditions = await this.priv.withLocalFile(a.sourceKey, async (src) => {
        const info = await this.probe(src);
        const out: Rendition[] = [];
        const steps = LADDER.filter((r, i) => i === 0 || info.height >= r.height);
        for (const r of steps) {
          const height = Math.min(r.height, info.height - (info.height % 2));
          const width = Math.round((info.width * height) / info.height / 2) * 2;
          const dir = join(work, r.name);
          await mkdir(dir);
          await run(
            this.cfg.get('FFMPEG_PATH'),
            [
              ...['-hide_banner', '-loglevel', 'error', '-y', '-i', src],
              ...['-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=${width}:${height}`],
              ...['-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-crf', '23', '-pix_fmt', 'yuv420p'],
              ...['-maxrate', String(r.maxrate), '-bufsize', String(r.maxrate * 2)],
              ...['-force_key_frames', `expr:gte(t,n_forced*${SEGMENT_S})`, '-sc_threshold', '0'],
              ...['-c:a', 'aac', '-b:a', String(r.audio), '-ac', '2'],
              ...['-f', 'hls', '-hls_time', String(SEGMENT_S), '-hls_playlist_type', 'vod', '-hls_key_info_file', join(work, 'keyinfo')],
              ...['-hls_segment_filename', join(dir, 'seg_%05d.ts'), join(dir, 'index.m3u8')],
            ],
            { timeout: 6 * 3600_000, maxBuffer: 16 * 1024 * 1024 },
          );
          const files = (await readdir(dir)).filter((f) => f.endsWith('.ts'));
          let bytes = 0;
          for (const f of files) {
            const full = join(dir, f);
            bytes += (await stat(full)).size;
            await this.storage.putFile(`hls/${assetId}/${r.name}/${f}`, full, 'video/mp2t');
          }
          const playlist = await readFile(join(dir, 'index.m3u8'), 'utf8');
          const seconds = [...playlist.matchAll(/#EXTINF:([\d.]+)/g)].reduce((t, m) => t + Number(m[1]), 0) || 1;
          out.push({ name: r.name, height, width, bandwidth: Math.ceil(((bytes * 8) / seconds) * 1.1), playlist });
        }
        return { out, duration: info.duration };
      });

      const lesson = await this.prisma.courseLesson.findUnique({ where: { id: a.lessonId }, select: { videoAssetId: true, durationSeconds: true } });
      await this.prisma.$transaction([
        this.prisma.hlsAsset.update({
          where: { id: assetId },
          data: { status: 'ready', readyAt: new Date(), renditions: renditions.out as unknown as Prisma.InputJsonValue, durationSeconds: renditions.duration, sourceKey: null },
        }),
        this.prisma.courseLesson.update({
          where: { id: a.lessonId },
          data: { videoAssetId: `hls:${assetId}`, videoStatus: 'ready', videoError: null, durationSeconds: lesson?.durationSeconds ?? renditions.duration },
        }),
      ]);
      await this.priv.remove(a.sourceKey).catch(() => undefined);
      // the lesson's previous video (the MP4 being converted, or one replaced by this upload)
      const old = lesson?.videoAssetId;
      if (old && old !== `hls:${assetId}`) await this.removeAsset(old, a.sourceKey);
      this.log.log(`asset ${assetId} (lesson ${a.lessonId}) ready: ${renditions.out.map((r) => r.name).join(', ')}`);
    } catch (e) {
      const msg = (e as Error).message.slice(0, 400);
      this.log.error(`asset ${assetId} failed: ${msg}`);
      await this.prisma.hlsAsset.update({ where: { id: assetId }, data: { status: 'failed', error: msg } });
      await this.storage.removeFolder(`hls/${assetId}`).catch(() => undefined);
      // a lesson that still has a video keeps playing it; a new upload says it failed
      const l = await this.prisma.courseLesson.findUnique({ where: { id: a.lessonId }, select: { videoAssetId: true, videoStatus: true } });
      if (l?.videoStatus === 'processing')
        await this.prisma.courseLesson.update({
          where: { id: a.lessonId },
          data: l.videoAssetId
            ? { videoStatus: 'ready', videoError: 'تبدیل ویدیوی جدید ناموفق بود؛ ویدیوی قبلی همچنان پخش می‌شود' }
            : { videoStatus: 'failed', videoError: 'تبدیل ویدیو ناموفق بود؛ فایل MP4 سالم دیگری بفرست' },
        });
    } finally {
      await rm(work, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Removes a video asset of any kind: an HLS asset's segments and row, or a plain MP4 (not the one being converted). */
  async removeAsset(assetId: string, keepSource?: string | null) {
    if (assetId.startsWith('hls:')) {
      const id = assetId.slice(4);
      const a = await this.prisma.hlsAsset.findUnique({ where: { id } });
      await this.storage.removeFolder(`hls/${id}`).catch((e: Error) => this.log.warn(`could not remove hls/${id}: ${e.message}`));
      if (a?.sourceKey) await this.priv.remove(a.sourceKey).catch(() => undefined);
      await this.prisma.hlsAsset.deleteMany({ where: { id } });
    } else if (assetId.startsWith('local:') && assetId.slice(6) !== keepSource) await this.priv.remove(assetId.slice(6)).catch(() => undefined);
  }

  /** Assets still converting for a lesson (an upload replacing another one cancels the older conversion). */
  async cancelPending(lessonId: bigint) {
    const pending = await this.prisma.hlsAsset.findMany({ where: { lessonId, status: 'processing' } });
    for (const p of pending) {
      await this.prisma.hlsAsset.updateMany({ where: { id: p.id, status: 'processing' }, data: { status: 'failed', error: 'replaced by a newer upload' } });
      if (p.sourceKey) await this.priv.remove(p.sourceKey).catch(() => undefined);
    }
  }

  // ───────── playing ─────────

  async asset(id: string) {
    const a = await this.prisma.hlsAsset.findUnique({ where: { id }, include: { lesson: { select: { id: true, isFreePreview: true, videoAssetId: true } } } });
    if (!a || a.status !== 'ready' || a.lesson.videoAssetId !== `hls:${id}`) return null;
    return { ...a, renditions: a.renditions as unknown as Rendition[] };
  }

  /** The master playlist: one line per rendition, each to this viewer's variant playlist. */
  master(renditions: Rendition[], base: string) {
    const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
    for (const r of [...renditions].sort((x, y) => x.height - y.height))
      lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},RESOLUTION=${r.width}x${r.height},NAME="${r.name}"`, `${base}/${r.name}.m3u8`);
    return lines.join('\n') + '\n';
  }

  /** A variant playlist: the key line pointing to this viewer's key link, the segments to storage. */
  variant(assetId: string, r: Rendition, keyUrl: string) {
    return r.playlist
      .split('\n')
      .map((line) => {
        if (line.startsWith('#EXT-X-KEY')) return line.replace(KEY_PLACEHOLDER, keyUrl);
        if (/^seg_\d+\.ts$/.test(line.trim())) return this.storage.url(`hls/${assetId}/${r.name}/${line.trim()}`);
        return line;
      })
      .join('\n');
  }

  key(a: { keyEnc: string }) {
    return Buffer.from(this.pii.decrypt('video_key', a.keyEnc)!, 'base64');
  }
}
