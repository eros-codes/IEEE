import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { tmpdir } from 'node:os';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { LangQuery, PageQuery } from '../common/dto/common.dto';
import { ParseBigIntPipe } from '../common/pipes';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { AlbumDto, PhotoDto, ReorderDto, VideoDto } from './gallery.dto';
import { AdminGalleryService, GalleryService, MAX_FILES, PublicGalleryService } from './gallery.service';

@ApiTags('gallery')
@Public()
@Controller('gallery')
export class PublicGalleryController {
  constructor(private publicGallery: PublicGalleryService) {}

  @Get('albums') albums(@Query() q: LangQuery) {
    return this.publicGallery.albums(q);
  }

  @Get('albums/:slug') album(@Param('slug') slug: string) {
    return this.publicGallery.album(slug);
  }
}

@ApiTags('admin · gallery')
@RequirePermission('content.manage')
@Controller('admin/gallery')
export class AdminGalleryController {
  constructor(
    private gallery: GalleryService,
    private audit: AuditService,
    private adminGallery: AdminGalleryService,
  ) {}

  @Get('albums') albums(@Query() q: PageQuery) {
    return this.adminGallery.albums(q);
  }

  @Get('albums/:id') album(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminGallery.album(id);
  }

  @Post('albums') create(@CurrentUser() me: AuthUser, @Body() d: AlbumDto) {
    return this.adminGallery.create(me, d);
  }

  @Patch('albums/:id') update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AlbumDto) {
    return this.adminGallery.update(me, id, d);
  }

  /** Deletes the album with all its photos and files. */
  @Delete('albums/:id') remove(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminGallery.remove(me, id);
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

  /** A video at the end of the album: an MP4 from POST /admin/uploads/clip, or a link to a video on Aparat. */
  @Post('albums/:id/videos') addVideo(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: VideoDto) {
    return this.adminGallery.addVideo(me, id, d);
  }

  @Put('albums/:id/order') reorder(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReorderDto) {
    return this.adminGallery.reorder(id, d);
  }

  @Patch('photos/:id') caption(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PhotoDto) {
    return this.adminGallery.caption(id, d);
  }
  @Post('photos/:id/retry') retry(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.gallery.retry(id);
  }
  @Delete('photos/:id') removePhoto(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.gallery.removePhoto(id);
  }
}
