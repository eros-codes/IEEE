import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public } from '../common/decorators/auth.decorators';
import { forbidden, notFound, tooMany } from '../common/errors';
import { PrivateStorage } from '../storage/storage.service';
import { HlsService } from './hls.service';
import { PlaybackService, REPLACED_MESSAGE } from './playback.service';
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
    private playback: PlaybackService,
    private hls: HlsService,
  ) {}

  /** Key requests per playback session (a player asks once or twice; a script looping on it doesn't get far). */
  private keyCount = new Map<string, number>();

  /**
   * Encrypted HLS (VOD_DRIVER=hls), per viewer: master.m3u8 → <rendition>.m3u8 → key. The playlists need a valid
   * link and an open playback session; the key also needs the session's own account signed in (the cookie), and
   * its link lives 10 minutes. Segments come from storage, encrypted.
   */
  @Get('hls/:token/:file') async hlsFile(@Param('token') token: string, @Param('file') file: string, @Res() res: Response, @CurrentUser() u?: AuthUser) {
    const t = this.vod.readToken<{ a: string; s?: string; key?: 1 }>(token);
    if (!t?.a) throw forbidden('link_expired', 'لینک منقضی شده است؛ صفحه را دوباره باز کنید');
    if (t.s) {
      const state = await this.playback.touch(t.s);
      if (state === 'replaced') throw forbidden('playback_replaced', REPLACED_MESSAGE);
      if (state !== 'open') throw forbidden('link_expired', 'لینک منقضی شده است؛ صفحه را دوباره باز کنید');
    }
    const a = await this.hls.asset(t.a);
    if (!a) throw notFound();
    res.setHeader('Cache-Control', 'private, no-store');
    const base = `${this.vodBase()}/media/hls`;
    if (file === 'key') {
      if (!t.key) throw forbidden('link_expired', 'لینک منقضی شده است؛ صفحه را دوباره باز کنید');
      if (t.s) {
        if (!u || (await this.playback.ownerOf(t.s)) !== u.id) throw forbidden('not_your_playback', 'برای پخش، با همان حسابی وارد شوید که ویدیو را باز کرده است');
        const n = (this.keyCount.get(t.s) ?? 0) + 1;
        this.keyCount.set(t.s, n);
        if (this.keyCount.size > 20_000) this.keyCount.clear();
        if (n > 40) throw tooMany('too_many_key_requests', 'تعداد درخواست‌ها بیش از حد مجاز است؛ لطفاً صفحه را دوباره باز کنید');
      } else if (!a.lesson.isFreePreview) throw forbidden('not_enrolled', 'برای دیدن این درس در دوره ثبت‌نام کنید');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.end(this.hls.key(a));
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    if (file === 'master.m3u8') {
      res.end(this.hls.master(a.renditions, `${base}/${token}`));
      return;
    }
    const r = a.renditions.find((x) => `${x.name}.m3u8` === file);
    if (!r) throw notFound();
    // the key's own link: short-lived (a playlist copied out of the page is no good minutes later)
    const keyToken = this.vod.token({ a: t.a, ...(t.s ? { s: t.s } : {}), key: 1, exp: Math.floor(Date.now() / 1000) + 600 });
    res.end(this.hls.variant(t.a, r, `${base}/${keyToken}/key`));
  }

  private vodBase() {
    return this.vod.apiBase();
  }

  @Get('stream/:token') stream(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    return this.send(token, req, res, 'inline');
  }
  /** Arvan pulls the original from here (local private storage). */
  @Get('source/:token') source(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    return this.send(token, req, res, 'attachment');
  }

  private async send(token: string, req: Request, res: Response, disposition: string) {
    const t = this.vod.readToken<{ k: string; s?: string }>(token);
    if (!t) throw forbidden('link_expired', 'لینک منقضی شده است؛ صفحه را دوباره باز کنید');
    // a signed-in viewer's link lives only as long as their playback (another device took over → it stops)
    if (t.s) {
      const state = await this.playback.touch(t.s);
      if (state === 'replaced') throw forbidden('playback_replaced', REPLACED_MESSAGE);
      if (state !== 'open') throw forbidden('link_expired', 'لینک منقضی شده است؛ صفحه را دوباره باز کنید');
    }
    const path = this.priv.localPath(t.k);
    const st = await stat(path).catch(() => null);
    if (!st) throw notFound();
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('Cache-Control', 'private, no-store');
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
