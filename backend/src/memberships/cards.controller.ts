import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { badRequest } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { CardsService } from './cards.service';
import { CardListQuery, CardPhotoReviewDto, CardSettingsDto, PrintCardsDto, RevokeCardDto } from './memberships.dto';

const side = (s: string) => {
  if (s !== 'front' && s !== 'back') throw badRequest('bad_side', 'front یا back');
  return s;
};
function send(res: Response, type: string, body: Buffer, filename?: string) {
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'private, no-store');
  if (filename) res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(body);
}

/** Printed membership cards: the member's photo, issuing and printing in the panel, and the QR's check page. */
@ApiTags('membership cards')
@Controller()
export class CardsController {
  constructor(private cards: CardsService) {}

  // ───────── the member ─────────
  /** The photo, the card (if issued) and whether it has expired. */
  @Get('me/membership/card')
  mine(@CurrentUser() u: AuthUser) {
    return this.cards.mine(u);
  }

  /** A passport-style photo for the card (an admin approves it). */
  @Post('me/membership/card-photo')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: uploadLimits(UPLOAD_KINDS.image.maxBytes) }))
  uploadPhoto(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.cards.uploadPhoto(u, file);
  }

  @Get('me/membership/card-photo')
  async myPhoto(@CurrentUser() u: AuthUser, @Res() res: Response) {
    send(res, 'image/jpeg', await this.cards.myPhoto(u));
  }

  /** The member's own card, front or back (their digital copy). */
  @Get('me/membership/card/:side')
  async myImage(@CurrentUser() u: AuthUser, @Param('side') s: string, @Res() res: Response) {
    send(res, 'image/png', await this.cards.myImage(u, side(s)));
  }

  // ───────── the panel ─────────
  @Get('admin/cards/settings')
  @RequireAnyPermission('members.review', 'members.view')
  settings() {
    return this.cards.settings();
  }

  @Put('admin/cards/settings')
  @RequirePermission('members.review')
  setSettings(@CurrentUser() me: AuthUser, @Body() d: CardSettingsDto) {
    return this.cards.setSettings(me, d);
  }

  /** view=queue (no card yet) | photos (to review) | issued (active cards and what makes them out of date). */
  @Get('admin/cards')
  @RequireAnyPermission('members.review', 'members.view')
  list(@Query() q: CardListQuery) {
    return this.cards.list(q);
  }

  @Get('admin/memberships/:id/card-photo')
  @RequireAnyPermission('members.review', 'members.view')
  async photo(@Param('id', ParseBigIntPipe) id: bigint, @Res() res: Response) {
    send(res, 'image/jpeg', await this.cards.photo(id));
  }

  @Put('admin/memberships/:id/card-photo')
  @RequirePermission('members.review')
  review(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: CardPhotoReviewDto) {
    return this.cards.reviewPhoto(me, id, d);
  }

  /** The card as it would be printed now, marked SAMPLE. */
  @Get('admin/memberships/:id/card-preview/:side')
  @RequireAnyPermission('members.review', 'members.view')
  async preview(@Param('id', ParseBigIntPipe) id: bigint, @Param('side') s: string, @Res() res: Response) {
    send(res, 'image/png', await this.cards.preview(id, side(s)));
  }

  /** Issue the member's card (a card they had is revoked). */
  @Post('admin/memberships/:id/cards')
  @RequirePermission('members.review')
  issue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.cards.issue(me, id);
  }

  /** Several cards, front and back, as one ZIP for the printer. */
  @Post('admin/cards/print')
  @HttpCode(200)
  @RequirePermission('members.review')
  async print(@Body() d: PrintCardsDto, @Res() res: Response) {
    send(res, 'application/zip', await this.cards.printZip(d.ids.map((x) => BigInt(x))), 'membership-cards.zip');
  }

  /** One side of an active card, for the printer (1012×627 px, 300 dpi). */
  @Get('admin/cards/:id/:side')
  @RequirePermission('members.review')
  async image(@Param('id', ParseBigIntPipe) id: bigint, @Param('side') s: string, @Res() res: Response) {
    send(res, 'image/png', await this.cards.image(id, side(s)));
  }

  @Post('admin/cards/:id/revoke')
  @HttpCode(200)
  @RequirePermission('members.review')
  revoke(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: RevokeCardDto) {
    return this.cards.revoke(me, id, d.reason);
  }

  // ───────── the QR ─────────
  /** What a scanned card says (staff see a little more). */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('cards/:serial/:sig')
  verify(@Param('serial') serial: string, @Param('sig') sig: string, @CurrentUser() u?: AuthUser) {
    return this.cards.verify(serial, sig, u);
  }

  /** The photo printed on a card, for staff comparing it with the face. */
  @Get('admin/cards/by-serial/:serial/photo')
  @RequireAnyPermission('members.review', 'members.view')
  async cardPhoto(@Param('serial') serial: string, @Res() res: Response) {
    send(res, 'image/jpeg', await this.cards.cardPhoto(serial));
  }
}
