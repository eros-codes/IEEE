import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDate, IsIn, IsOptional } from 'class-validator';
import { diskStorage } from 'multer';
import { tmpdir } from 'node:os';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged, toBigInt } from '../common/dto/common.dto';
import { OptSlug, OptText, Text } from '../common/dto/fields';
import { badRequest, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { uniqueSlug } from '../common/utils/slug';
import { PrismaService } from '../prisma/prisma.service';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { GalleryService } from './gallery.service';

const MAX_FILES = 30;

class AlbumDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'events.id (phase 3)' }) @IsOptional() @BigIntField() eventId?: bigint | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() takenAt?: Date | null;
  @ApiPropertyOptional({ enum: ['draft', 'published'] }) @IsOptional() @IsIn(['draft', 'published']) status?: 'draft' | 'published';
  @ApiPropertyOptional({ type: String, nullable: true, description: 'a photo of this album to use as cover' }) @IsOptional() @BigIntField() coverPhotoId?: bigint | null;
}
class PhotoDto {
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionEn?: string | null;
}
class ReorderDto {
  @ApiProperty({ type: [String], description: 'photo ids in the new order' }) @IsArray() @ArrayMaxSize(2000) photoIds: string[];
}

const READY = { status: 'ready' };

@ApiTags('gallery')
@Public()
@Controller('gallery')
export class PublicGalleryController {
  constructor(private prisma: PrismaService) {}

  @Get('albums') async albums(@Query() q: PageQuery) {
    const where = { status: 'published', galleryPhotos: { some: READY } };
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
          _count: { select: { galleryPhotos: { where: READY } } },
          galleryPhotos: { where: READY, orderBy: { sortOrder: 'asc' }, take: 1, select: { urlThumb: true } },
        },
      }),
      this.prisma.galleryAlbum.count({ where }),
    ]);
    // no cover chosen → first photo
    const items = rows.map(({ _count, galleryPhotos, event, ...a }) => ({
      ...a,
      event: event && event.status !== 'draft' && !event.archivedAt ? { slug: event.slug, titleFa: event.titleFa } : null,
      coverUrl: a.coverUrl ?? galleryPhotos[0]?.urlThumb ?? null,
      photoCount: _count.galleryPhotos,
    }));
    return paged(items, total, q);
  }

  @Get('albums/:slug') async album(@Param('slug') slug: string) {
    const a = await this.prisma.galleryAlbum.findFirst({
      where: { slug, status: 'published' },
      include: {
        event: { select: { slug: true, titleFa: true, status: true, archivedAt: true } },
        galleryPhotos: {
          where: READY,
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, urlOriginal: true, urlMedium: true, urlThumb: true, width: true, height: true, captionFa: true, captionEn: true },
        },
      },
    });
    if (!a) throw notFound('album_not_found', 'آلبوم پیدا نشد');
    const { galleryPhotos, event, ...rest } = a;
    // the event link only when its page is public
    const ev = event && event.status !== 'draft' && !event.archivedAt ? { slug: event.slug, titleFa: event.titleFa } : null;
    return { ...rest, event: ev, coverUrl: rest.coverUrl ?? galleryPhotos[0]?.urlThumb ?? null, photos: galleryPhotos };
  }
}

@ApiTags('admin · gallery')
@RequirePermission('content.manage')
@Controller('admin/gallery')
export class AdminGalleryController {
  constructor(
    private prisma: PrismaService,
    private gallery: GalleryService,
    private audit: AuditService,
  ) {}

  @Get('albums') async albums(@Query() q: PageQuery) {
    const where = q.q ? { titleFa: { contains: q.q } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.galleryAlbum.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: {
          _count: { select: { galleryPhotos: true } },
          event: { select: { id: true, titleFa: true } },
          galleryPhotos: { where: READY, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], take: 1, select: { urlThumb: true } },
        },
      }),
      this.prisma.galleryAlbum.count({ where }),
    ]);
    const processing = await this.prisma.galleryPhoto.groupBy({
      by: ['albumId', 'status'],
      where: { albumId: { in: rows.map((r) => r.id) }, status: { not: 'ready' } },
      _count: { _all: true },
    });
    return paged(
      rows.map(({ _count, galleryPhotos, ...a }) => ({
        ...a,
        thumbUrl: a.coverUrl ?? galleryPhotos[0]?.urlThumb ?? null,
        photoCount: _count.galleryPhotos,
        notReady: Object.fromEntries(processing.filter((p) => p.albumId === a.id).map((p) => [p.status, p._count._all])),
      })),
      total,
      q,
    );
  }

  @Get('albums/:id') async album(@Param('id', ParseBigIntPipe) id: bigint) {
    const a = await this.prisma.galleryAlbum.findUnique({
      where: { id },
      include: { event: { select: { id: true, titleFa: true } }, galleryPhotos: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
    });
    if (!a) throw notFound();
    const { galleryPhotos, ...rest } = a;
    return { ...rest, photos: galleryPhotos };
  }

  private async cover(albumId: bigint | null, photoId: bigint | null | undefined) {
    if (photoId === undefined) return undefined;
    if (photoId === null) return null;
    const p = await this.prisma.galleryPhoto.findUnique({ where: { id: photoId } });
    if (!p || (albumId !== null && p.albumId !== albumId)) throw badRequest('bad_cover', 'این عکس متعلق به این آلبوم نیست');
    if (p.status !== 'ready') throw badRequest('cover_not_ready', 'عکس هنوز آماده نشده');
    return p.urlMedium;
  }

  @Post('albums') async create(@CurrentUser() me: AuthUser, @Body() d: AlbumDto) {
    if (d.coverPhotoId) throw badRequest('bad_cover', 'کاور را بعد از آپلود عکس‌ها انتخاب کنید');
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.galleryAlbum.findUnique({ where: { slug: s } })), 'album'));
    const a = await this.prisma.galleryAlbum.create({
      data: { slug, titleFa: d.titleFa, titleEn: d.titleEn ?? null, eventId: d.eventId ?? null, takenAt: d.takenAt ?? null, status: d.status ?? 'draft' },
    });
    await this.audit.log({ actorId: me.id, action: 'album.create', entityType: 'gallery_albums', entityId: a.id });
    return a;
  }

  @Patch('albums/:id') async update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AlbumDto) {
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
  @Delete('albums/:id') async remove(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const photos = await this.prisma.galleryPhoto.findMany({ where: { albumId: id }, select: { id: true } });
    for (const p of photos) await this.gallery.removePhoto(p.id);
    await this.prisma.galleryAlbum.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'album.delete', entityType: 'gallery_albums', entityId: id, details: { photos: photos.length } });
    return { ok: true };
  }

  /** Up to 30 images per request (field "files"); each is resized in the background. Poll the album to see status. */
  @Post('albums/:id/photos')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } } })
  @UseInterceptors(FilesInterceptor('files', MAX_FILES, { storage: diskStorage({ destination: tmpdir() }), limits: uploadLimits(UPLOAD_KINDS.gallery.maxBytes, MAX_FILES) }))
  async upload(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @UploadedFiles() files: Express.Multer.File[]) {
    const r = await this.gallery.addPhotos(id, files);
    await this.audit.log({ actorId: me.id, action: 'album.upload', entityType: 'gallery_albums', entityId: id, details: { queued: r.queued.length, rejected: r.rejected.length } });
    return r;
  }

  @Put('albums/:id/order') async reorder(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReorderDto) {
    const ids = d.photoIds.map((x) => toBigInt(x, 'photoIds'));
    const owned = await this.prisma.galleryPhoto.count({ where: { albumId: id, id: { in: ids } } });
    if (owned !== ids.length) throw badRequest('bad_photo', 'بعضی عکس‌ها متعلق به این آلبوم نیستند');
    await this.prisma.$transaction(ids.map((pid, i) => this.prisma.galleryPhoto.update({ where: { id: pid }, data: { sortOrder: i } })));
    return { ok: true };
  }

  @Patch('photos/:id') caption(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PhotoDto) {
    return this.prisma.galleryPhoto.update({ where: { id }, data: { captionFa: d.captionFa, captionEn: d.captionEn } });
  }
  @Post('photos/:id/retry') retry(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.gallery.retry(id);
  }
  @Delete('photos/:id') removePhoto(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.gallery.removePhoto(id);
  }
}
