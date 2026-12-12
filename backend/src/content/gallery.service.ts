import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFile, unlink } from 'node:fs/promises';
import { badRequest, notFound } from '../common/errors';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { ImagesService } from '../storage/images.service';
import { sniffMime, StorageService, UPLOAD_KINDS } from '../storage/storage.service';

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
      if (!files?.length) throw badRequest('file_required', 'فایلی ارسال نشده');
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
    if (p.status !== 'failed') throw badRequest('not_failed', 'این عکس خطا نداشته');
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
    if (album?.coverUrl && [p.urlThumb, p.urlMedium, p.urlOriginal].includes(album.coverUrl))
      await this.prisma.galleryAlbum.update({ where: { id: p.albumId }, data: { coverUrl: null } });
    for (const u of [p.urlOriginal, p.urlMedium, p.urlThumb]) {
      const k = this.storage.keyFromUrl(u);
      if (k) await this.storage.remove(k).catch(() => undefined);
    }
    return { ok: true };
  }
}
