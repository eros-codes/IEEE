import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { contextOf, SecurityService } from '../security/security.service';
import { ProtectedFiles, ProtectedRef } from '../storage/protected-files';
import { EventAccess } from './event-access.service';

const TYPES: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };

/**
 * Private uploads (registration-form files, call-for-papers submissions). Login required. Who may open one:
 * the person who uploaded it, the person whose registration / submission uses it, and whoever can manage that
 * event. Everyone else gets 404 (not 403: the URL doesn't confirm that a file exists), and the attempt is logged.
 */
@ApiTags('files')
@SkipThrottle()
@Controller('files')
export class FilesController {
  constructor(private files: ProtectedFiles, private prisma: PrismaService, private access: EventAccess, private security: SecurityService) {}

  @Get(':folder/:owner/:year/:month/:name')
  file(@CurrentUser() u: AuthUser, @Param() p: Record<string, string>, @Req() req: Request, @Res() res: Response) {
    return this.serve(u, `${this.files.base()}${p.folder}/${p.owner}/${p.year}/${p.month}/${p.name}`, req, res);
  }

  /** Files uploaded before v15 lived in public storage; /files/forms/… now redirects here. Staff and owners only. */
  @Get(':folder/:year/:month/:name')
  legacy(@CurrentUser() u: AuthUser, @Param() p: Record<string, string>, @Req() req: Request, @Res() res: Response) {
    return this.serve(u, this.files.legacyUrl(`${p.folder}/${p.year}/${p.month}/${p.name}`), req, res);
  }

  private async serve(u: AuthUser, url: string | null, req: Request, res: Response) {
    const ref = this.files.parse(url);
    if (!ref || !(await this.allowed(u, ref))) {
      await this.security.record('file_denied', contextOf(req), { userId: u.id });
      throw notFound();
    }
    const body = await this.files.read(ref);
    if (!body) throw notFound();
    const ext = ref.key.slice(ref.key.lastIndexOf('.') + 1);
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(body.length));
    res.setHeader('Content-Disposition', `inline; filename="${ref.key.slice(ref.key.lastIndexOf('/') + 1)}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'");
    res.end(body);
  }

  private async allowed(u: AuthUser, ref: ProtectedRef) {
    if (ref.ownerId !== null && ref.ownerId === u.id) return true;
    const url = this.files.urlOf(ref);
    const uses =
      ref.kind === 'form'
        ? (await this.prisma.registrationAnswer.findMany({ where: { value: url }, select: { registration: { select: { userId: true, eventId: true } } }, take: 20 })).map((a) => a.registration)
        : await this.prisma.eventSubmission.findMany({ where: { fileUrl: url }, select: { userId: true, eventId: true }, take: 20 });
    if (uses.some((x) => x.userId === u.id)) return true;
    for (const x of uses) if (await this.access.canManage(u, x.eventId)) return true;
    return false;
  }
}
