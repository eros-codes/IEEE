import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { LinkDto, LinkOrderDto, PatchLinkDto, PutSettingsDto } from './settings.dto';
import { SettingsService } from './settings.service';

/** site_settings is a public key→value store (footer, contact info, certificate signer…). Never put secrets in it. */
@ApiTags('site settings & links')
@Controller()
export class SettingsController {
  constructor(private settings: SettingsService) {}

  @Public()
  @Get('settings')
  all() {
    return this.settings.all();
  }

  /** Everything, private keys included, with who changed each and when. */
  @Get('admin/settings')
  @RequirePermission('settings.manage')
  adminAll() {
    return this.settings.adminAll();
  }

  @Put('admin/settings')
  @RequirePermission('settings.manage')
  put(@CurrentUser() me: AuthUser, @Body() dto: PutSettingsDto) {
    return this.settings.put(me, dto);
  }

  @Delete('admin/settings/:key')
  @RequirePermission('settings.manage')
  remove(@CurrentUser() me: AuthUser, @Param('key') key: string) {
    return this.settings.remove(me, key);
  }

  @Public()
  @Get('useful-links')
  links() {
    return this.settings.links();
  }

  @Post('admin/useful-links')
  @RequirePermission('settings.manage')
  addLink(@CurrentUser() me: AuthUser, @Body() d: LinkDto) {
    return this.settings.addLink(me, d);
  }

  @Put('admin/useful-links/order')
  @RequirePermission('settings.manage')
  orderLinks(@Body() d: LinkOrderDto) {
    return this.settings.orderLinks(d);
  }

  @Patch('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  editLink(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchLinkDto) {
    return this.settings.editLink(me, id, d);
  }

  @Delete('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  delLink(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.settings.delLink(me, id);
  }
}
