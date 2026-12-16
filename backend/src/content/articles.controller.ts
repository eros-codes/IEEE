import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ArticleDto, ArticleIssueDto, ArticleQuery, ArticleStatusDto } from './articles.dto';
import { ArticlesService } from './articles.service';

/** Articles sent to the publication. Upload the file first: POST /api/me/uploads/article (PDF or .docx, ≤20MB). */
@ApiTags('articles')
@Controller()
export class ArticlesController {
  constructor(private articles: ArticlesService) {}

  @Get('me/articles')
  mine(@CurrentUser() u: AuthUser) {
    return this.articles.mine(u.id);
  }

  @Post('me/articles')
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  submit(@CurrentUser() u: AuthUser, @Body() d: ArticleDto) {
    return this.articles.submit(u, d);
  }

  /** A new version: while it is waiting, or after the editors asked for a revision. */
  @Put('me/articles/:id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ArticleDto) {
    return this.articles.update(u, id, d);
  }

  @Delete('me/articles/:id')
  withdraw(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.articles.withdraw(u, id);
  }

  @Get('admin/articles')
  @RequirePermission('articles.review')
  list(@Query() q: ArticleQuery) {
    return this.articles.list(q);
  }

  @Get('admin/articles/:id')
  @RequirePermission('articles.review')
  one(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.articles.one(id);
  }

  @Post('admin/articles/:id/status')
  @RequirePermission('articles.review')
  status(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ArticleStatusDto) {
    return this.articles.setStatus(me, id, d);
  }

  @Put('admin/articles/:id/issue')
  @RequirePermission('articles.review')
  issue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ArticleIssueDto) {
    return this.articles.setIssue(me, id, d);
  }
}
