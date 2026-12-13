import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ContactDto, InboxQuery, ReplyDto, UpdateMessageDto } from './contact.dto';
import { ContactService } from './contact.service';

@ApiTags('contact')
@Controller()
export class ContactController {
  constructor(private contact: ContactService) {}

  /** Contact / partnership form. Works logged in or not; at least an email or a phone is required. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('contact')
  @HttpCode(201)
  send(@CurrentUser() u: AuthUser | undefined, @Body() d: ContactDto) {
    return this.contact.send(u, d);
  }

  @Get('admin/messages')
  inbox(@CurrentUser() me: AuthUser, @Query() q: InboxQuery) {
    return this.contact.inbox(me, q);
  }

  /** People a message can be referred to: everyone holding an unexpired role. */
  @RequirePermission('messages.manage')
  @Get('admin/messages/staff')
  staff() {
    return this.contact.staff();
  }

  @Get('admin/messages/:id')
  one(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.contact.one(me, id);
  }

  @Patch('admin/messages/:id')
  update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: UpdateMessageDto) {
    return this.contact.update(me, id, d);
  }

  /** reply → emailed to the sender (needs their email); note → internal. A new message moves to in_progress. */
  @Post('admin/messages/:id/replies')
  reply(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReplyDto) {
    return this.contact.reply(me, id, d);
  }
}
