import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { EpisodeDto, IssueDto, PublicationDto } from './publications.dto';
import { AdminPublicationsService, PublicPublicationsService } from './publications.service';

@ApiTags('publications (magazine & podcast)')
@Public()
@Controller()
export class PublicPublicationsController {
  constructor(private publicPublications: PublicPublicationsService) {}

  @Get('publications') list(@Query('type') type?: string) {
    return this.publicPublications.list(type);
  }

  @Get('publications/:slug') one(@Param('slug') slug: string) {
    return this.publicPublications.one(slug);
  }

  @Get('issues/:slug') issue(@Param('slug') slug: string) {
    return this.publicPublications.issue(slug);
  }

  /** Counts the download, then redirects to the PDF. Link the download button here, not to pdf_url. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('issues/:slug/download')
  async download(@Param('slug') slug: string, @Res() res: Response) {
    res.redirect(302, await this.publicPublications.download(slug));
  }

  @Get('episodes/:slug') episode(@Param('slug') slug: string) {
    return this.publicPublications.episode(slug);
  }

  /** The player calls this once when playback starts. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('episodes/:slug/play')
  @HttpCode(200)
  play(@Param('slug') slug: string) {
    return this.publicPublications.play(slug);
  }
}

@ApiTags('admin · publications')
@RequirePermission('content.manage')
@Controller('admin')
export class AdminPublicationsController {
  constructor(private adminPublications: AdminPublicationsService) {}

  @Get('publications') list() {
    return this.adminPublications.list();
  }
  @Post('publications') create(@CurrentUser() me: AuthUser, @Body() d: PublicationDto) {
    return this.adminPublications.create(me, d);
  }
  @Patch('publications/:id') update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: PublicationDto) {
    return this.adminPublications.update(me, id, d);
  }
  @Delete('publications/:id') remove(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPublications.remove(me, id);
  }

  @Get('publications/:id/issues') issues(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPublications.issues(id);
  }
  @Post('issues') addIssue(@CurrentUser() me: AuthUser, @Body() d: IssueDto) {
    return this.adminPublications.addIssue(me, d);
  }
  @Patch('issues/:id') editIssue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: IssueDto) {
    return this.adminPublications.editIssue(me, id, d);
  }
  @Delete('issues/:id') delIssue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPublications.delIssue(me, id);
  }

  @Get('publications/:id/episodes') episodes(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPublications.episodes(id);
  }
  @Post('episodes') addEpisode(@CurrentUser() me: AuthUser, @Body() d: EpisodeDto) {
    return this.adminPublications.addEpisode(me, d);
  }
  @Patch('episodes/:id') editEpisode(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EpisodeDto) {
    return this.adminPublications.editEpisode(me, id, d);
  }
  @Delete('episodes/:id') delEpisode(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPublications.delEpisode(me, id);
  }
}
