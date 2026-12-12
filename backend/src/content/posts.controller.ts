import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { badRequest, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { uniqueSlug } from '../common/utils/slug';
import { PrismaService } from '../prisma/prisma.service';
import { AdminPostsQuery, CategoryDto, PostDto, PublicPostsQuery, TagDto, UpdatePostDto } from './posts.dto';
import { PostsService, visiblePost } from './posts.service';

@ApiTags('posts (news & blog)')
@Public()
@Controller()
export class PublicPostsController {
  constructor(
    private posts: PostsService,
    private prisma: PrismaService,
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
  @Get('post-categories') async categories(@Query('type') type?: string) {
    const rows = await this.prisma.postCategory.findMany({
      where: { postType: type === 'news' || type === 'blog' ? type : undefined },
      orderBy: { nameFa: 'asc' },
      include: { _count: { select: { posts: { where: visiblePost() } } } },
    });
    return rows.map(({ _count, ...c }) => ({ ...c, postCount: _count.posts }));
  }
  @Get('tags') async tags() {
    const rows = await this.prisma.tag.findMany({ include: { _count: { select: { postTags: { where: { post: visiblePost() } } } } } });
    return rows
      .map(({ _count, ...t }) => ({ ...t, postCount: _count.postTags }))
      .filter((t) => t.postCount > 0)
      .sort((a, b) => b.postCount - a.postCount);
  }
}

@ApiTags('admin · posts')
@RequirePermission('content.manage')
@Controller('admin')
export class AdminPostsController {
  constructor(
    private posts: PostsService,
    private prisma: PrismaService,
    private audit: AuditService,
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
    return this.prisma.postCategory.findMany({ orderBy: [{ postType: 'asc' }, { nameFa: 'asc' }], include: { _count: { select: { posts: true } } } });
  }
  @Post('post-categories') async addCategory(@Body() d: CategoryDto) {
    const slug = d.slug ?? (await uniqueSlug(d.nameEn || d.nameFa, async (s) => !!(await this.prisma.postCategory.findUnique({ where: { slug: s } })), 'category'));
    return this.prisma.postCategory.create({ data: { postType: d.postType, slug, nameFa: d.nameFa, nameEn: d.nameEn ?? null } });
  }
  @Patch('post-categories/:id') async editCategory(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: CategoryDto) {
    const cur = await this.prisma.postCategory.findUnique({ where: { id }, include: { _count: { select: { posts: true } } } });
    if (!cur) throw notFound();
    if (d.postType !== cur.postType && cur._count.posts) throw badRequest('category_in_use', 'این دسته‌بندی مطلب دارد؛ نوعش عوض نمی‌شود');
    return this.prisma.postCategory.update({ where: { id }, data: { postType: d.postType, slug: d.slug ?? cur.slug, nameFa: d.nameFa, nameEn: d.nameEn ?? null } });
  }
  @Delete('post-categories/:id') async delCategory(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    // posts keep existing, just without a category
    await this.prisma.$transaction([this.prisma.post.updateMany({ where: { categoryId: id }, data: { categoryId: null } }), this.prisma.postCategory.delete({ where: { id } })]);
    await this.audit.log({ actorId: me.id, action: 'post_category.delete', entityType: 'post_categories', entityId: id });
    return { ok: true };
  }

  @Get('tags') tags() {
    return this.prisma.tag.findMany({ orderBy: { nameFa: 'asc' }, include: { _count: { select: { postTags: true } } } });
  }
  @Patch('tags/:id') editTag(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: TagDto) {
    return this.prisma.tag.update({ where: { id }, data: { nameFa: d.nameFa, nameEn: d.nameEn ?? null, ...(d.slug ? { slug: d.slug } : {}) } });
  }
  @Delete('tags/:id') async delTag(@Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.$transaction([this.prisma.postTag.deleteMany({ where: { tagId: id } }), this.prisma.tag.delete({ where: { id } })]);
    return { ok: true };
  }
}
