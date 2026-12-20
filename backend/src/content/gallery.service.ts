import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFile, unlink } from 'node:fs/promises';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { hasEnglishTitle, LangQuery, pageArgs, paged, PageQuery, toBigInt } from '../common/dto/common.dto';
import { badRequest, notFound } from '../common/errors';
import { uniqueSlug } from '../common/utils/slug';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { ImagesService } from '../storage/images.service';
import { sniffMime, StorageService, UPLOAD_KINDS } from '../storage/storage.service';
import { AlbumDto, aparatHash, PhotoDto, ReorderDto, VideoDto } from './gallery.dto';
export const READY = { status: 'ready' };
/** The album's first picture (a photo, or a video's poster): its cover when none was chosen. */
export const FIRST_PICTURE = {
  where: { ...READY, urlThumb: { not: null } },
  orderBy: [{ sortOrder: 'asc' as const }, { id: 'asc' as const }],
  take: 1,
  select: { urlThumb: true },
};

/** Album cards: the cover (chosen, or the first picture) and how many photos and videos are ready. */
export async function albumCards<T extends { id: bigint; coverUrl: string | null; galleryPhotos: { urlThumb: string | null }[] }>(prisma: PrismaService, rows: T[]) {
  const counts = await prisma.galleryPhoto.groupBy({ by: ['albumId', 'mediaType'], where: { ...READY, albumId: { in: rows.map((r) => r.id) } }, _count: { _all: true } });
  const count = (id: bigint, photo: boolean) => counts.filter((c) => c.albumId === id && (c.mediaType === 'photo') === photo).reduce((n, c) => n + c._count._all, 0);
  return rows.map(({ galleryPhotos, ...a }) => ({
    ...a,
    coverUrl: a.coverUrl ?? galleryPhotos[0]?.urlThumb ?? null,
    photoCount: count(a.id, true),
    videoCount: count(a.id, false),
  }));
}
export const MAX_FILES = 30;

interface ProcessJob {
  photoId: string;
  tmpKey: string;
}

/**
 * Upload: the raw file is stored under tmp/gallery, a gallery_photos row is created with status=processing, and a
 * 'gallery.process' job makes original/medium/thumb WebPs (EXIF stripped), then marks it ready and deletes the raw file.
 */
@Injectable()
export class GalleryService implements OnModuleInit {
  private readonly log = new Logger('Gallery');
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private images: ImagesService,
    private jobs: JobsService,
  ) {}

  onModuleInit() {
    this.jobs.handle<ProcessJob>('gallery.process', (d, attempt) => this.process(d, attempt));
  }

  async addPhotos(albumId: bigint, files: Express.Multer.File[]) {
    try {
      const album = await this.prisma.galleryAlbum.findUnique({ where: { id: albumId }, select: { id: true } });
      if (!album) throw notFound();
      if (!files?.length) throw badRequest('file_required', 'فایلی ارسال نشده است');
      const rule = UPLOAD_KINDS.gallery;
      const last = await this.prisma.galleryPhoto.aggregate({ where: { albumId }, _max: { sortOrder: true } });
      let order = (last._max.sortOrder ?? -1) + 1;
      const created: { id: bigint; name: string }[] = [];
      const rejected: { name: string; reason: string }[] = [];
      for (const f of files) {
        const buf = await readFile(f.path);
        const mime = sniffMime(buf);
        if (f.size > rule.maxBytes) {
          rejected.push({ name: f.originalname, reason: 'file_too_large' });
          continue;
        }
        if (!mime || !(rule.mimes as readonly string[]).includes(mime)) {
          rejected.push({ name: f.originalname, reason: 'file_type' });
          continue;
        }
        const tmpKey = this.storage.newKey(rule.folder, mime.split('/')[1]);
        await this.storage.put(tmpKey, buf, mime);
        const tmpUrl = this.storage.url(tmpKey);
        const p = await this.prisma.galleryPhoto.create({ data: { albumId, urlOriginal: tmpUrl, status: 'processing', sortOrder: order++ } });
        await this.jobs.add<ProcessJob>('gallery.process', { photoId: p.id.toString(), tmpKey });
        created.push({ id: p.id, name: f.originalname });
      }
      return { queued: created, rejected };
    } finally {
      await Promise.all((files ?? []).map((f) => unlink(f.path).catch(() => undefined)));
    }
  }

  /** A file of ours in the given upload folder (a URL from elsewhere, or of another kind, is refused). */
  private ours(url: string, folder: string, what: string) {
    const key = this.storage.keyFromUrl(url);
    if (!key?.startsWith(`${folder}/`)) throw badRequest('bad_file', `${what} باید از آپلود همین سایت باشد`);
  }

  /** A video at the end of the album: an MP4 from POST /admin/uploads/clip, or a video on Aparat. Ready at once. */
  async addVideo(albumId: bigint, d: VideoDto) {
    const album = await this.prisma.galleryAlbum.findUnique({ where: { id: albumId }, select: { id: true } });
    if (!album) throw notFound();
    if (!d.videoUrl === !d.aparatUrl) throw badRequest('video_source', 'یا فایل ویدیو را آپلود کنید یا لینک آپارات را بدهید (یکی از این دو)');
    const hash = d.aparatUrl ? aparatHash(d.aparatUrl) : null;
    if (d.aparatUrl && !hash) throw badRequest('bad_aparat', 'این لینک ویدیوی آپارات نیست؛ لینک صفحهٔ ویدیو (aparat.com/v/…) را بدهید');
    if (d.videoUrl) this.ours(d.videoUrl, UPLOAD_KINDS.clip.folder, 'فایل ویدیو');
    if (d.posterUrl) this.ours(d.posterUrl, UPLOAD_KINDS.image.folder, 'تصویر کاور');
    const last = await this.prisma.galleryPhoto.aggregate({ where: { albumId }, _max: { sortOrder: true } });
    return this.prisma.galleryPhoto.create({
      data: {
        albumId,
        mediaType: hash ? 'aparat' : 'video',
        videoUrl: d.videoUrl ?? null,
        aparatHash: hash,
        durationSeconds: d.durationSeconds ?? null,
        urlMedium: d.posterUrl ?? null,
        urlThumb: d.posterUrl ?? null,
        captionFa: d.captionFa ?? null,
        captionEn: d.captionEn ?? null,
        status: 'ready',
        sortOrder: (last._max?.sortOrder ?? -1) + 1,
      },
    });
  }

  /** Caption of any item; for a video also its poster (a photo's pictures come from the photo itself). */
  async edit(id: bigint, d: PhotoDto) {
    const p = await this.prisma.galleryPhoto.findUnique({ where: { id }, select: { mediaType: true } });
    if (!p) throw notFound();
    if (d.posterUrl !== undefined && p.mediaType === 'photo') throw badRequest('not_video', 'کاور فقط برای ویدیو است');
    if (d.posterUrl) this.ours(d.posterUrl, UPLOAD_KINDS.image.folder, 'تصویر کاور');
    // a replaced poster file is removed by the hourly sweep of unused uploads (FileGc)
    const poster = d.posterUrl !== undefined ? { urlMedium: d.posterUrl, urlThumb: d.posterUrl } : {};
    return this.prisma.galleryPhoto.update({ where: { id }, data: { captionFa: d.captionFa, captionEn: d.captionEn, ...poster } });
  }

  private async process({ photoId, tmpKey }: ProcessJob, attempt: number) {
    const id = BigInt(photoId);
    const photo = await this.prisma.galleryPhoto.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!photo || photo.status === 'ready') return; // deleted meanwhile, or a retried job that already finished
    try {
      const raw = await this.storage.get(tmpKey);
      const v = await this.images.gallery(raw);
      await this.prisma.galleryPhoto.update({
        where: { id },
        data: { urlOriginal: v.original.url, urlMedium: v.medium.url, urlThumb: v.thumb.url, width: v.original.width, height: v.original.height, status: 'ready', error: null },
      });
      await this.storage.remove(tmpKey).catch(() => undefined);
    } catch (e) {
      const msg = (e as Error).message.slice(0, 300);
      this.log.warn(`photo ${photoId}: ${msg}`);
      // a broken image won't get better on retry
      const permanent = /bad_image|تصویر خراب/.test(msg) || attempt >= 3;
      if (permanent) {
        await this.prisma.galleryPhoto.update({ where: { id }, data: { status: 'failed', error: 'تصویر قابل پردازش نبود' } }).catch(() => undefined);
        return;
      }
      throw e;
    }
  }

  async retry(photoId: bigint) {
    const p = await this.prisma.galleryPhoto.findUnique({ where: { id: photoId } });
    if (!p) throw notFound();
    if (p.status !== 'failed' || !p.urlOriginal) throw badRequest('not_failed', 'این عکس خطا نداشته');
    const tmpKey = this.storage.keyFromUrl(p.urlOriginal);
    if (!tmpKey?.startsWith(UPLOAD_KINDS.gallery.folder)) throw badRequest('no_source', 'فایل اصلی دیگر موجود نیست؛ دوباره آپلود کنید');
    await this.prisma.galleryPhoto.update({ where: { id: photoId }, data: { status: 'processing', error: null } });
    await this.jobs.add<ProcessJob>('gallery.process', { photoId: photoId.toString(), tmpKey });
    return { ok: true };
  }

  /** Deletes the row and every file it points to. */
  async removePhoto(photoId: bigint) {
    const p = await this.prisma.galleryPhoto.findUnique({ where: { id: photoId } });
    if (!p) throw notFound();
    await this.prisma.galleryPhoto.delete({ where: { id: photoId } });
    const album = await this.prisma.galleryAlbum.findUnique({ where: { id: p.albumId }, select: { coverUrl: true } });
    const cover = album?.coverUrl;
    // a video's poster may be the cover through another video that has the same poster
    if (cover && [p.urlThumb, p.urlMedium, p.urlOriginal].includes(cover)) {
      const sharedBy = await this.prisma.galleryPhoto.count({ where: { albumId: p.albumId, OR: [{ urlThumb: cover }, { urlMedium: cover }, { urlOriginal: cover }] } });
      if (!sharedBy) await this.prisma.galleryAlbum.update({ where: { id: p.albumId }, data: { coverUrl: null } });
    }
    // A photo's three sizes were made for it alone. A video's poster is an ordinary upload that something else may
    // show too (another video, a post): the sweep of unused uploads (FileGc) removes it once nothing does. Its MP4
    // goes now unless another item plays the same file.
    const own = p.mediaType === 'photo' ? [p.urlOriginal, p.urlMedium, p.urlThumb] : [];
    if (p.videoUrl && !(await this.prisma.galleryPhoto.count({ where: { videoUrl: p.videoUrl } }))) own.push(p.videoUrl);
    for (const u of new Set(own)) {
      if (!u) continue;
      const k = this.storage.keyFromUrl(u);
      if (k) await this.storage.remove(k).catch(() => undefined);
    }
    return { ok: true };
  }
}

@Injectable()
export class PublicGalleryService {
  constructor(private prisma: PrismaService) {}

  async albums(q: LangQuery) {
    const where = { status: 'published', galleryPhotos: { some: READY }, ...hasEnglishTitle(q.lang) };
    const [rows, total] = await Promise.all([
      this.prisma.galleryAlbum.findMany({
        where,
        orderBy: [{ takenAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
        ...pageArgs(q),
        select: {
          id: true,
          slug: true,
          titleFa: true,
          titleEn: true,
          coverUrl: true,
          takenAt: true,
          eventId: true,
          event: { select: { slug: true, titleFa: true, status: true, archivedAt: true } },
          galleryPhotos: FIRST_PICTURE,
        },
      }),
      this.prisma.galleryAlbum.count({ where }),
    ]);
    const items = (await albumCards(this.prisma, rows)).map(({ event, ...a }) => ({
      ...a,
      event: event && event.status !== 'draft' && !event.archivedAt ? { slug: event.slug, titleFa: event.titleFa } : null,
    }));
    return paged(items, total, q);
  }

  async album(slug: string) {
    const a = await this.prisma.galleryAlbum.findFirst({
      where: { slug, status: 'published' },
      include: {
        event: { select: { slug: true, titleFa: true, status: true, archivedAt: true } },
        galleryPhotos: {
          where: READY,
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            mediaType: true,
            urlOriginal: true,
            urlMedium: true,
            urlThumb: true,
            width: true,
            height: true,
            videoUrl: true,
            aparatHash: true,
            durationSeconds: true,
            captionFa: true,
            captionEn: true,
          },
        },
      },
    });
    if (!a) throw notFound('album_not_found', 'آلبوم پیدا نشد');
    const { galleryPhotos, event, ...rest } = a;
    // the event link only when its page is public
    const ev = event && event.status !== 'draft' && !event.archivedAt ? { slug: event.slug, titleFa: event.titleFa } : null;
    return { ...rest, event: ev, coverUrl: rest.coverUrl ?? galleryPhotos.find((p) => p.urlThumb)?.urlThumb ?? null, photos: galleryPhotos };
  }
}

@Injectable()
export class AdminGalleryService {
  constructor(
    private prisma: PrismaService,
    private gallery: GalleryService,
    private audit: AuditService,
  ) {}

  async albums(q: PageQuery) {
    const where = q.q ? { titleFa: { contains: q.q } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.galleryAlbum.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: {
          event: { select: { id: true, titleFa: true } },
          galleryPhotos: FIRST_PICTURE,
        },
      }),
      this.prisma.galleryAlbum.count({ where }),
    ]);
    const kinds = await this.prisma.galleryPhoto.groupBy({ by: ['albumId', 'mediaType'], where: { albumId: { in: rows.map((r) => r.id) } }, _count: { _all: true } });
    const kind = (id: bigint, photo: boolean) => kinds.filter((k) => k.albumId === id && (k.mediaType === 'photo') === photo).reduce((n, k) => n + k._count._all, 0);
    const processing = await this.prisma.galleryPhoto.groupBy({
      by: ['albumId', 'status'],
      where: { albumId: { in: rows.map((r) => r.id) }, status: { not: 'ready' } },
      _count: { _all: true },
    });
    return paged(
      rows.map(({ galleryPhotos, ...a }) => ({
        ...a,
        thumbUrl: a.coverUrl ?? galleryPhotos[0]?.urlThumb ?? null,
        photoCount: kind(a.id, true),
        videoCount: kind(a.id, false),
        notReady: Object.fromEntries(processing.filter((p) => p.albumId === a.id).map((p) => [p.status, p._count._all])),
      })),
      total,
      q,
    );
  }

  async album(id: bigint) {
    const a = await this.prisma.galleryAlbum.findUnique({
      where: { id },
      include: { event: { select: { id: true, titleFa: true } }, galleryPhotos: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
    });
    if (!a) throw notFound();
    const { galleryPhotos, ...rest } = a;
    return { ...rest, photos: galleryPhotos };
  }

  public async cover(albumId: bigint | null, photoId: bigint | null | undefined) {
    if (photoId === undefined) return undefined;
    if (photoId === null) return null;
    const p = await this.prisma.galleryPhoto.findUnique({ where: { id: photoId } });
    if (!p || (albumId !== null && p.albumId !== albumId)) throw badRequest('bad_cover', 'این عکس متعلق به این آلبوم نیست');
    if (p.status !== 'ready') throw badRequest('cover_not_ready', 'عکس هنوز آماده نشده است');
    if (!p.urlMedium) throw badRequest('bad_cover', 'این ویدیو تصویر کاور ندارد؛ اول برایش کاور بگذارید');
    return p.urlMedium;
  }

  async create(me: AuthUser, d: AlbumDto) {
    if (d.coverPhotoId) throw badRequest('bad_cover', 'کاور را بعد از آپلود عکس‌ها انتخاب کنید');
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.galleryAlbum.findUnique({ where: { slug: s } })), 'album'));
    const a = await this.prisma.galleryAlbum.create({
      data: { slug, titleFa: d.titleFa, titleEn: d.titleEn ?? null, eventId: d.eventId ?? null, takenAt: d.takenAt ?? null, status: d.status ?? 'draft' },
    });
    await this.audit.log({ actorId: me.id, action: 'album.create', entityType: 'gallery_albums', entityId: a.id });
    return a;
  }

  async update(me: AuthUser, id: bigint, d: AlbumDto) {
    const cur = await this.prisma.galleryAlbum.findUnique({ where: { id } });
    if (!cur) throw notFound();
    const coverUrl = await this.cover(id, d.coverPhotoId);
    const a = await this.prisma.galleryAlbum.update({
      where: { id },
      data: {
        slug: d.slug ?? cur.slug,
        titleFa: d.titleFa,
        titleEn: d.titleEn,
        eventId: d.eventId,
        takenAt: d.takenAt,
        status: d.status,
        ...(coverUrl !== undefined ? { coverUrl } : {}),
      },
    });
    if (d.status && d.status !== cur.status) await this.audit.log({ actorId: me.id, action: `album.${d.status}`, entityType: 'gallery_albums', entityId: id });
    return a;
  }

  /** Deletes the album with all its photos and files. */
  async remove(me: AuthUser, id: bigint) {
    const photos = await this.prisma.galleryPhoto.findMany({ where: { albumId: id }, select: { id: true } });
    for (const p of photos) await this.gallery.removePhoto(p.id);
    await this.prisma.galleryAlbum.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'album.delete', entityType: 'gallery_albums', entityId: id, details: { photos: photos.length } });
    return { ok: true };
  }

  async reorder(id: bigint, d: ReorderDto) {
    const ids = d.photoIds.map((x) => toBigInt(x, 'photoIds'));
    const owned = await this.prisma.galleryPhoto.count({ where: { albumId: id, id: { in: ids } } });
    if (owned !== ids.length) throw badRequest('bad_photo', 'بعضی عکس‌ها متعلق به این آلبوم نیستند');
    await this.prisma.$transaction(ids.map((pid, i) => this.prisma.galleryPhoto.update({ where: { id: pid }, data: { sortOrder: i } })));
    return { ok: true };
  }

  caption(id: bigint, d: PhotoDto) {
    return this.gallery.edit(id, d);
  }

  async addVideo(me: AuthUser, albumId: bigint, d: VideoDto) {
    const v = await this.gallery.addVideo(albumId, d);
    await this.audit.log({ actorId: me.id, action: 'album.video_add', entityType: 'gallery_albums', entityId: albumId, details: { item: v.id.toString(), type: v.mediaType } });
    return v;
  }
}
