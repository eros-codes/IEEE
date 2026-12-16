import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { notFound } from '../common/errors';
import { contextOf, SecurityService } from '../security/security.service';
import { ProtectedFiles } from '../storage/protected-files';
import { DOCX } from '../storage/storage.service';
import { EventAccess } from './event-access.service';

const TYPES: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', docx: DOCX };

/**
 * Private uploads (registration-form files, call-for-papers submissions, articles for the publication). Login required. Who may open one:
 * the person who uploaded it, the person whose registration / submission uses it, and whoever can manage that
 * event. Everyone else gets 404 (not 403: the URL doesn't confirm that a file exists), and the attempt is logged.
 */
@ApiTags('files')
@SkipThrottle()
@Controller('files')
export class FilesController {
  constructor(
    private files: ProtectedFiles,
    private access: EventAccess,
    private security: SecurityService,
  ) {}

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
    if (!ref || !(await this.access.canReadFile(u, ref, this.files.urlOf(ref)))) {
      await this.security.record('file_denied', contextOf(req), { userId: u.id });
      throw notFound();
    }
    const body = await this.files.read(ref);
    if (!body) throw notFound();
    const ext = ref.key.slice(ref.key.lastIndexOf('.') + 1);
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(body.length));
    // a Word file is downloaded, never shown in the browser
    res.setHeader('Content-Disposition', `${ext === 'docx' ? 'attachment' : 'inline'}; filename="${ref.key.slice(ref.key.lastIndexOf('/') + 1)}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'");
    res.end(body);
  }
}
