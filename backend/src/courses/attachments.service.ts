import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { forbidden, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { PrivateStorage, StorageService } from '../storage/storage.service';
import { CourseAccess } from './course-access';
import { BLOCKED_MESSAGE, PlaybackService } from './playback.service';

/** How lesson attachments are stored: `private:<key>` in private storage (a public URL is from before v31). */
export const PRIVATE_PREFIX = 'private:';
export const isPrivateAttachment = (ref: string) => /^private:attachments\/\d{4}\/\d{2}\/[A-Za-z0-9_-]{16}\.(pdf|zip)$/.test(ref);
const OPEN = ['published', 'archived'];

/**
 * Lesson attachments (slides, code). They live in private storage; nobody gets a link that works for someone else:
 * the site's own /api/me/attachments/:id checks the signed-in account each time (enrolled, the course's staff, or a
 * free-preview lesson) and streams the file (on S3: a 60-second link made for that request).
 */
@Injectable()
export class AttachmentsService implements OnApplicationBootstrap {
  private log = new Logger('Attachments');
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private priv: PrivateStorage,
    private access: CourseAccess,
    private playback: PlaybackService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.JEST_WORKER_ID) return;
    void this.moveLegacy().catch((e: Error) => this.log.error(`moving old attachments failed: ${e.message}`));
  }

  /** Attachments uploaded before v31 sat in public storage: copied to private storage, the public copy removed. */
  async moveLegacy() {
    const rows = await this.prisma.lessonAttachment.findMany({ where: { NOT: { fileUrl: { startsWith: PRIVATE_PREFIX } } }, select: { fileUrl: true }, distinct: ['fileUrl'] });
    let moved = 0;
    for (const { fileUrl } of rows) {
      const key = this.storage.keyFromUrl(fileUrl);
      if (!key?.startsWith('attachments/')) continue;
      const body = await this.storage.get(key).catch(() => null);
      if (!body) continue;
      await this.priv.put(key, body, key.endsWith('.zip') ? 'application/zip' : 'application/pdf');
      await this.prisma.lessonAttachment.updateMany({ where: { fileUrl }, data: { fileUrl: `${PRIVATE_PREFIX}${key}`, sizeBytes: body.length } });
      await this.storage.remove(key).catch(() => undefined);
      moved++;
    }
    if (moved) this.log.log(`${moved} attachment file(s) moved to private storage`);
    return moved;
  }

  /** The file behind /me/attachments/:id, for this viewer. 404 for anyone who may not have it (doesn't confirm it exists). */
  async open(u: AuthUser, id: bigint) {
    const a = await this.prisma.lessonAttachment.findUnique({
      where: { id },
      include: { lesson: { select: { isFreePreview: true, section: { select: { course: { select: { id: true, status: true } } } } } } },
    });
    if (!a) throw notFound();
    const c = a.lesson.section.course;
    const teaches = this.access.isAdmin(u) || (await this.access.isInstructor(u, c.id));
    if (!teaches) {
      const preview = a.lesson.isFreePreview && c.status === 'published';
      const enrolled = OPEN.includes(c.status) && (await this.prisma.enrollment.count({ where: { courseId: c.id, userId: u.id, status: 'active' } })) > 0;
      if (!preview && !enrolled) throw notFound();
      if (await this.playback.isBlocked(u.id)) throw forbidden('playback_blocked', BLOCKED_MESSAGE);
    }
    if (!a.fileUrl.startsWith(PRIVATE_PREFIX)) return { kind: 'redirect' as const, url: a.fileUrl }; // not moved yet
    const key = a.fileUrl.slice(PRIVATE_PREFIX.length);
    const ext = key.slice(key.lastIndexOf('.') + 1);
    // the browser saves it under the attachment's title (RFC 5987 for Persian names; a plain fallback for old clients)
    const safe = [...a.title].map((ch) => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? ' ' : ch)).join('');
    const name = `${safe.replace(/\s+/g, ' ').trim() || 'attachment'}.${ext}`;
    const disposition = `attachment; filename="lesson-file.${ext}"; filename*=UTF-8''${encodeURIComponent(name)}`;
    const type = ext === 'zip' ? 'application/zip' : 'application/pdf';
    if (this.priv.isS3) return { kind: 'redirect' as const, url: await this.priv.presign(key, 60, disposition) };
    return { kind: 'file' as const, path: this.priv.localPath(key), disposition, type };
  }
}
