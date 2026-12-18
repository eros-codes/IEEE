import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { AchievementDto, BannerDto, FaqDto, FaqQuery, ReorderDto, SpeakerDto, SpeakerQuery, SponsorDto, TeamGroupDto, TeamMemberDto } from './site.dto';
import { AdminSiteService, PublicSiteService } from './site.service';

// ───────────────────────── public ─────────────────────────
@ApiTags('site content')
@Public()
@Controller()
export class PublicSiteController {
  constructor(private publicSite: PublicSiteService) {}

  @Get('team') team() {
    return this.publicSite.team();
  }
  @Get('achievements') achievements(@Query('featured') featured?: string) {
    return this.publicSite.achievements(featured);
  }
  @Get('sponsors') sponsors() {
    return this.publicSite.sponsors();
  }
  @Get('speakers/:id') speaker(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.publicSite.speaker(id);
  }
  /** Frequently asked questions at the bottom of a page (about | courses | events). */
  @Get('faqs') faqs(@Query() q: FaqQuery) {
    return this.publicSite.faqs(q.page);
  }
  /** Banner under the hero; null when none applies. */
  @Get('banners/current') current() {
    return this.publicSite.current();
  }
}

// ───────────────────────── admin ─────────────────────────
@ApiTags('admin · site content')
@Controller('admin')
export class AdminSiteController {
  constructor(private adminSite: AdminSiteService) {}

  // team
  @RequirePermission('content.manage') @Get('team') team() {
    return this.adminSite.team();
  }
  @RequirePermission('content.manage') @Post('team') addTeam(@CurrentUser() me: AuthUser, @Body() d: TeamMemberDto) {
    return this.adminSite.addTeam(me, d);
  }
  @RequirePermission('content.manage') @Patch('team/:id') editTeam(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: TeamMemberDto) {
    return this.adminSite.editTeam(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('team/:id') delTeam(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delTeam(me, id);
  }
  @RequirePermission('content.manage') @Put('team/order') orderTeam(@Body() d: ReorderDto) {
    return this.adminSite.orderTeam(d);
  }
  @RequirePermission('content.manage') @Get('team-groups') teamGroups() {
    return this.adminSite.teamGroups();
  }
  @RequirePermission('content.manage') @Post('team-groups') addTeamGroup(@CurrentUser() me: AuthUser, @Body() d: TeamGroupDto) {
    return this.adminSite.addTeamGroup(me, d);
  }
  @RequirePermission('content.manage') @Patch('team-groups/:id') editTeamGroup(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: TeamGroupDto) {
    return this.adminSite.editTeamGroup(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('team-groups/:id') delTeamGroup(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delTeamGroup(me, id);
  }
  @RequirePermission('content.manage') @Put('team-groups/order') orderTeamGroups(@Body() d: ReorderDto) {
    return this.adminSite.orderTeamGroups(d);
  }

  // achievements
  @RequirePermission('content.manage') @Get('achievements') achievements() {
    return this.adminSite.achievements();
  }
  @RequirePermission('content.manage') @Post('achievements') addAch(@CurrentUser() me: AuthUser, @Body() d: AchievementDto) {
    return this.adminSite.addAch(me, d);
  }
  @RequirePermission('content.manage') @Patch('achievements/:id') editAch(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AchievementDto) {
    return this.adminSite.editAch(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('achievements/:id') delAch(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delAch(me, id);
  }
  @RequirePermission('content.manage') @Put('achievements/order') orderAch(@Body() d: ReorderDto) {
    return this.adminSite.orderAch(d);
  }

  // frequently asked questions
  @RequirePermission('content.manage') @Get('faqs') faqs() {
    return this.adminSite.faqs();
  }
  @RequirePermission('content.manage') @Post('faqs') addFaq(@CurrentUser() me: AuthUser, @Body() d: FaqDto) {
    return this.adminSite.addFaq(me, d);
  }
  @RequirePermission('content.manage') @Patch('faqs/:id') editFaq(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: FaqDto) {
    return this.adminSite.editFaq(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('faqs/:id') delFaq(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delFaq(me, id);
  }
  @RequirePermission('content.manage') @Put('faqs/order') orderFaqs(@Body() d: ReorderDto) {
    return this.adminSite.orderFaqs(d);
  }

  // sponsors
  @RequirePermission('content.manage') @Get('sponsors') sponsors() {
    return this.adminSite.sponsors();
  }
  @RequirePermission('content.manage') @Post('sponsors') addSponsor(@CurrentUser() me: AuthUser, @Body() d: SponsorDto) {
    return this.adminSite.addSponsor(me, d);
  }
  @RequirePermission('content.manage') @Patch('sponsors/:id') editSponsor(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: SponsorDto) {
    return this.adminSite.editSponsor(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('sponsors/:id') delSponsor(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delSponsor(me, id);
  }
  @RequirePermission('content.manage') @Put('sponsors/order') orderSponsors(@Body() d: ReorderDto) {
    return this.adminSite.orderSponsors(d);
  }

  // speakers (used by events & courses)
  @RequireAnyPermission('events.manage', 'events.manage_own', 'courses.manage', 'content.manage') @Get('speakers') speakers(@Query() q: SpeakerQuery) {
    return this.adminSite.speakers(q);
  }
  @RequireAnyPermission('events.manage', 'courses.manage', 'content.manage') @Post('speakers') addSpeaker(@CurrentUser() me: AuthUser, @Body() d: SpeakerDto) {
    return this.adminSite.addSpeaker(me, d);
  }
  @RequireAnyPermission('events.manage', 'courses.manage', 'content.manage') @Patch('speakers/:id') editSpeaker(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: SpeakerDto) {
    return this.adminSite.editSpeaker(id, d);
  }

  // banners
  @RequirePermission('content.manage') @Get('banners') banners() {
    return this.adminSite.banners();
  }
  @RequirePermission('content.manage') @Post('banners') addBanner(@CurrentUser() me: AuthUser, @Body() d: BannerDto) {
    return this.adminSite.addBanner(me, d);
  }
  @RequirePermission('content.manage') @Patch('banners/:id') editBanner(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: BannerDto) {
    return this.adminSite.editBanner(me, id, d);
  }
  @RequirePermission('content.manage') @Delete('banners/:id') delBanner(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminSite.delBanner(me, id);
  }
}
