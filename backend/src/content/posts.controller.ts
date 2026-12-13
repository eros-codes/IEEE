import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { AdminPostsQuery, CategoryDto, PostDto, PublicPostsQuery, TagDto, UpdatePostDto } from './posts.dto';
import { AdminPostsService, PostsService, PublicPostsService } from './posts.service';

@ApiTags('posts (news & blog)')
@Public()
@Controller()
export class PublicPostsController {
  constructor(
    private posts: PostsService,
    private publicPosts: PublicPostsService,
  ) {}

  @Get('posts') list(@Query() q: PublicPostsQuery) {
    return this.posts.listPublic(q);
  }
  @Get('posts/:slug') one(@Param('slug') slug: string) {
    return this.posts.getPublic(slug);
  }
  /** The article page reports a view from the browser (its HTML is cached, so the GET above isn't a view). */
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post('posts/:slug/view') @HttpCode(204) async view(@Param('slug') slug: string) {
    await this.posts.countView(slug);
  }
  /** Categories with how many visible posts each has. */
  @Get('post-categories') categories(@Query('type') type?: string) {
    return this.publicPosts.categories(type);
  }
  @Get('tags') tags() {
    return this.publicPosts.tags();
  }
}

@ApiTags('admin · posts')
@RequirePermission('content.manage')
@Controller('admin')
export class AdminPostsController {
  constructor(
    private posts: PostsService,
    private adminPosts: AdminPostsService,
  ) {}

  @Get('posts') list(@Query() q: AdminPostsQuery) {
    return this.posts.listAdmin(q);
  }
  @Get('posts/:id') one(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.posts.getAdmin(id);
  }
  @Post('posts') create(@CurrentUser() me: AuthUser, @Body() d: PostDto) {
    return this.posts.create(me.id, d);
  }
  @Patch('posts/:id') update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: UpdatePostDto) {
    return this.posts.update(me.id, id, d);
  }
  @Delete('posts/:id') remove(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.posts.remove(me.id, id);
  }

  @Get('post-categories') categories() {
    return this.adminPosts.categories();
  }
  @Post('post-categories') addCategory(@Body() d: CategoryDto) {
    return this.adminPosts.addCategory(d);
  }
  @Patch('post-categories/:id') editCategory(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: CategoryDto) {
    return this.adminPosts.editCategory(id, d);
  }
  @Delete('post-categories/:id') delCategory(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPosts.delCategory(me, id);
  }

  @Get('tags') tags() {
    return this.adminPosts.tags();
  }
  @Patch('tags/:id') editTag(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: TagDto) {
    return this.adminPosts.editTag(id, d);
  }
  @Delete('tags/:id') delTag(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminPosts.delTag(id);
  }
}
