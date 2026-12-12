import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Public } from '../common/decorators/auth.decorators';
import { forbidden, notFound } from '../common/errors';
import { PrivateStorage } from '../storage/storage.service';
import { VodService } from './vod.service';

/** Streams private files to whoever holds a valid signed link (the player can't send cookies cross-origin reliably). */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('media')
export class MediaController {
  constructor(
    private vod: VodService,
    private priv: PrivateStorage,
  ) {}

  @Get('stream/:token') stream(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    return this.send(token, req, res, 'inline');
  }
  /** Arvan pulls the original from here (local private storage). */
  @Get('source/:token') source(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    return this.send(token, req, res, 'attachment');
  }

  private async send(token: string, req: Request, res: Response, disposition: string) {
    const t = this.vod.readToken<{ k: string }>(token);
    if (!t) throw forbidden('link_expired', 'لینک منقضی شده؛ صفحه را دوباره باز کنید');
    const path = this.priv.localPath(t.k);
    const st = await stat(path).catch(() => null);
    if (!st) throw notFound();
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (range) {
      const start = range[1] ? Number(range[1]) : st.size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : st.size - 1;
      if (!range[1]) end = st.size - 1;
      if (start >= st.size || start > end || start < 0) {
        res.status(416).setHeader('Content-Range', `bytes */${st.size}`).end();
        return;
      }
      end = Math.min(end, st.size - 1);
      res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      createReadStream(path, { start, end }).pipe(res);
      return;
    }
    res.setHeader('Content-Length', String(st.size));
    createReadStream(path).pipe(res);
  }
}
