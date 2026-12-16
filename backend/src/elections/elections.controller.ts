import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { CandidacyDto, CandidateDto, ElectionDto, ElectionsSiteDto, PublishDto, ReviewCandidateDto, VoteDto } from './elections.dto';
import { ElectionsService } from './elections.service';

/** HTTP only; the rules are in ElectionsService and election-rules.ts. */
@ApiTags('elections')
@Controller()
export class ElectionsController {
  constructor(private elections: ElectionsService) {}

  // ───────── public ─────────
  @Public() @Get('elections') list() {
    return this.elections.listPublic();
  }
  @Public() @Get('elections/:slug') one(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    return this.elections.getPublic(slug, u);
  }
  @Post('elections/:slug/candidacy') apply(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: CandidacyDto) {
    return this.elections.apply(u, slug, d);
  }
  @Delete('elections/:slug/candidacy') withdraw(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.elections.withdraw(u, slug);
  }
  /** One ballot per person; who voted and what was voted can't be joined (see ElectionsService.vote). */
  @Post('elections/:slug/vote') @HttpCode(200) vote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: VoteDto) {
    return this.elections.vote(u, slug, d.candidateIds);
  }

  // ───────── admin ─────────
  /** Whether elections are shown on the site at all; when off, nothing of them is public (the panel keeps working). */
  @RequirePermission('elections.manage') @Get('admin/elections/site') async site() {
    return { enabled: await this.elections.enabled() };
  }
  @RequirePermission('elections.manage') @Put('admin/elections/site') setSite(@CurrentUser() u: AuthUser, @Body() d: ElectionsSiteDto) {
    return this.elections.setSite(u, d.enabled);
  }
  @RequirePermission('elections.manage') @Get('admin/elections') adminList() {
    return this.elections.listAdmin();
  }
  @RequirePermission('elections.manage') @Get('admin/elections/:id') adminOne(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.getAdmin(id);
  }
  @RequirePermission('elections.manage') @Post('admin/elections') create(@CurrentUser() u: AuthUser, @Body() d: ElectionDto) {
    return this.elections.create(u, d);
  }
  @RequirePermission('elections.manage') @Put('admin/elections/:id') update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ElectionDto) {
    return this.elections.update(u, id, d);
  }
  @RequirePermission('elections.manage') @Delete('admin/elections/:id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.remove(u, id);
  }
  @RequirePermission('elections.manage') @Post('admin/elections/:id/open') @HttpCode(200) open(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.open(u, id);
  }
  @RequirePermission('elections.manage') @Post('admin/elections/:id/close') @HttpCode(200) close(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.close(u, id);
  }

  @RequirePermission('elections.manage') @Get('admin/elections/:id/candidates') candidates(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.candidates(id);
  }
  @RequirePermission('elections.manage') @Post('admin/elections/:id/candidates') addCandidate(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: CandidateDto) {
    return this.elections.addCandidate(id, d);
  }
  @RequirePermission('elections.manage') @Put('admin/candidates/:id') editCandidate(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: CandidateDto) {
    return this.elections.editCandidate(u, id, d);
  }
  @RequirePermission('elections.manage') @Post('admin/candidates/:id/review') @HttpCode(200) reviewCandidate(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ReviewCandidateDto,
  ) {
    return this.elections.reviewCandidate(u, id, d.status);
  }
  @RequirePermission('elections.manage') @Delete('admin/candidates/:id') delCandidate(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.deleteCandidate(u, id);
  }

  @RequirePermission('elections.manage') @Get('admin/elections/:id/results') results(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.elections.results(id);
  }
  /** A tie at the last seat needs electedIds (e.g. after a draw). */
  @RequirePermission('elections.manage') @Post('admin/elections/:id/publish') @HttpCode(200) publish(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: PublishDto,
  ) {
    return this.elections.publish(u, id, d.electedIds);
  }
}
