import { Controller, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiParam, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { RequireAnyPermission } from '../common/decorators/auth.decorators';
import { badRequest } from '../common/errors';
import { mp4DurationSeconds } from '../courses/mp4';
import { ImagesService } from '../storage/images.service';
import { checkUpload, EXT, MAX_UPLOAD_BYTES, PrivateStorage, sniffMime, StorageService, UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';

/**
 * Admin file upload. Returns a URL to put in cover_url / pdf_url / audio_url / logo_url…
 * image → resized WebP (≤1600px, no EXIF) · pdf → as is (≤80MB) · audio → mp3/m4a as is (≤300MB)
 * · attachment → pdf/zip (≤100MB) into PRIVATE storage: its `url` is a `private:attachments/…` reference for
 *   POST /admin/lessons/:id/attachments, not a link (students download through /me/attachments/:id)
 * · clip → an MP4 for the gallery, as is (≤300MB; its length is read from the file and returned as durationSeconds).
 * Files go to a temp file on disk first, so a 300MB podcast doesn't sit in memory.
 */
@ApiTags('admin · uploads')
@Controller('admin/uploads')
export class UploadsController {
  constructor(
    private storage: StorageService,
    private images: ImagesService,
    private priv: PrivateStorage,
  ) {}

  @Post(':kind')
  @RequireAnyPermission('content.manage', 'events.manage', 'courses.manage', 'courses.manage_own', 'settings.manage')
  @ApiParam({ name: 'kind', enum: ['image', 'pdf', 'audio', 'attachment', 'clip'] })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { storage: diskStorage({ destination: tmpdir() }), limits: uploadLimits(MAX_UPLOAD_BYTES) }))
  async upload(@Param('kind') kind: string, @UploadedFile() file: Express.Multer.File) {
    if (kind === 'attachment') {
      try {
        const mime = await checkUpload(kind, file);
        const key = this.storage.newKey(UPLOAD_KINDS.attachment.folder, EXT[mime]);
        await this.priv.putFile(key, file.path, mime);
        return { key, url: `private:${key}`, mime, size: file.size };
      } finally {
        if (file?.path) await unlink(file.path).catch(() => undefined);
      }
    }
    if (kind === 'pdf' || kind === 'audio') return this.storage.upload(kind, file);
    if (kind === 'clip') {
      // read before upload() moves the temp file away; a file that isn't an MP4 is refused by upload() itself
      const durationSeconds = file?.path ? await mp4DurationSeconds(file.path).catch(() => null) : null;
      return { ...(await this.storage.upload(kind, file)), durationSeconds };
    }
    if (kind !== 'image') {
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw badRequest('bad_kind', 'نوع آپلود نامعتبر است');
    }
    try {
      if (!file?.path) throw badRequest('file_required', 'فایلی ارسال نشده است');
      const rule = UPLOAD_KINDS.image;
      if (file.size > rule.maxBytes) throw badRequest('file_too_large', `حجم تصویر حداکثر ${rule.maxBytes / 1024 / 1024} مگابایت است`);
      const buf = await readFile(file.path);
      const mime = sniffMime(buf);
      if (!mime || !(rule.mimes as readonly string[]).includes(mime)) throw badRequest('file_type', 'نوع فایل مجاز نیست');
      return await this.images.single(buf);
    } finally {
      if (file?.path) await unlink(file.path).catch(() => undefined);
    }
  }
}
