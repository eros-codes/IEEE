import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { hasEnglishTitle, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, notFound } from '../common/errors';
import { readingMinutes, sanitizeBody } from '../common/utils/html';
import { slugify, uniqueSlug } from '../common/utils/slug';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminPostsQuery, CategoryDto, PostDto, PublicPostsQuery, TagDto, UpdatePostDto } from './posts.dto';

/** What the public site may see: published, or scheduled whose time has come. */
export const visiblePost = (): Prisma.PostWhereInput => ({ status: { in: ['published', 'scheduled'] }, publishedAt: { lte: new Date() } });

export const LIST_SELECT = {
  id: true,
  postType: true,
  slug: true,
  titleFa: true,
  titleEn: true,
  summaryFa: true,
  summaryEn: true,
  coverUrl: true,
  isFeatured: true,
  readingMinutes: true,
  viewCount: true,
  status: true,
  publishedAt: true,
  category: { select: { id: true, slug: true, nameFa: true, nameEn: true } },
  author: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true } },
  postTags: { select: { tag: { select: { slug: true, nameFa: true, nameEn: true } } } },
} satisfies Prisma.PostSelect;

type ListRow = Prisma.PostGetPayload<{ select: typeof LIST_SELECT }>;
export const shape = <T extends { postTags: { tag: unknown }[] }>({ postTags, ...p }: T) => ({ ...p, tags: postTags.map((t): T['postTags'][number]['tag'] => t.tag) });

@Injectable()
export class PostsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private where(q: PublicPostsQuery): Prisma.PostWhereInput {
    return {
      postType: q.type,
      isFeatured: q.featured,
      ...hasEnglishTitle(q.lang),
      category: q.category ? { slug: q.category } : undefined,
      postTags: q.tag ? { some: { tag: { slug: q.tag } } } : undefined,
      OR: q.q
        ? [{ titleFa: { contains: q.q, mode: 'insensitive' } }, { titleEn: { contains: q.q, mode: 'insensitive' } }, { summaryFa: { contains: q.q, mode: 'insensitive' } }]
        : undefined,
    };
  }

  async listPublic(q: PublicPostsQuery) {
    const where: Prisma.PostWhereInput = { AND: [visiblePost(), this.where(q)] };
    const [items, total] = await Promise.all([
      this.prisma.post.findMany({ where, select: LIST_SELECT, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], ...pageArgs(q) }),
      this.prisma.post.count({ where }),
    ]);
    return paged(items.map(shape), total, q);
  }

  /**
   * Public article page with up to 3 related posts (same category, else same type).
   * Reading it doesn't count a view: the site caches this response, so the browser reports views (countView).
   */
  async getPublic(slug: string) {
    const p = await this.prisma.post.findFirst({
      where: { AND: [visiblePost(), { slug }] },
      select: { ...LIST_SELECT, bodyFa: true, bodyEn: true, relatedEventId: true, updatedAt: true },
    });
    if (!p) throw notFound('post_not_found', 'مطلب پیدا نشد');
    const near = (extra: Prisma.PostWhereInput, take: number, not: bigint[]) =>
      this.prisma.post.findMany({
        where: { AND: [visiblePost(), { id: { notIn: not }, postType: p.postType }, extra] },
        select: LIST_SELECT,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take,
      });
    const related = p.category ? await near({ categoryId: p.category.id }, 3, [p.id]) : [];
    if (related.length < 3) related.push(...(await near({}, 3 - related.length, [p.id, ...related.map((r) => r.id)])));
    return { ...shape(p), related: related.map(shape) };
  }

  /** One view of a published post (sent by the article page in the browser). Unknown or hidden slugs are ignored. */
  async countView(slug: string) {
    await this.prisma.post.updateMany({ where: { AND: [visiblePost(), { slug }] }, data: { viewCount: { increment: 1 } } });
  }

  async listAdmin(q: AdminPostsQuery) {
    const where: Prisma.PostWhereInput = { AND: [this.where(q), { status: q.status }] };
    const [items, total, counts] = await Promise.all([
      this.prisma.post.findMany({ where, select: { ...LIST_SELECT, createdAt: true, updatedAt: true }, orderBy: [{ updatedAt: 'desc' }], ...pageArgs(q) }),
      this.prisma.post.count({ where }),
      this.prisma.post.groupBy({ by: ['status'], where: { postType: q.type }, _count: { _all: true } }),
    ]);
    return { ...paged(items.map(shape), total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  async getAdmin(id: bigint) {
    const p = await this.prisma.post.findUnique({
      where: { id },
      select: { ...LIST_SELECT, bodyFa: true, bodyEn: true, relatedEventId: true, categoryId: true, createdAt: true, updatedAt: true },
    });
    if (!p) throw notFound();
    return shape(p);
  }

  /** status/publishedAt rules: draft → any time or none; scheduled → a future time; published → a past time, else now. */
  private publishing(status: string, publishedAt: Date | null | undefined, current?: Date | null) {
    if (status === 'draft') return { status, publishedAt: publishedAt === undefined ? (current ?? null) : publishedAt };
    if (status === 'scheduled') {
      const at = publishedAt === undefined ? current : publishedAt;
      if (!at || at <= new Date()) throw badRequest('schedule_in_past', 'زمان انتشار زمان‌بندی‌شده باید در آینده باشد');
      return { status, publishedAt: at };
    }
    // published: an empty time means now (also when it was scheduled for later); a future time is a schedule
    if (publishedAt && publishedAt > new Date(Date.now() + 60_000)) throw badRequest('publish_in_future', 'زمان انتشار در آینده است؛ وضعیت را «زمان‌بندی‌شده» بگذارید');
    const at = publishedAt === undefined ? current : publishedAt;
    return { status, publishedAt: at && at <= new Date() ? at : new Date() };
  }

  private async tagIds(names: string[]) {
    const ids: bigint[] = [];
    for (const name of [...new Set(names.map((n) => n.trim()).filter(Boolean))]) {
      const slug = slugify(name) || 'tag';
      const t = await this.prisma.tag.upsert({ where: { slug }, create: { slug, nameFa: name }, update: {} });
      ids.push(t.id);
    }
    return ids;
  }

  private async checkCategory(categoryId: bigint | null | undefined, postType: string) {
    if (!categoryId) return;
    const c = await this.prisma.postCategory.findUnique({ where: { id: categoryId } });
    if (!c) throw badRequest('unknown_category', 'دسته‌بندی پیدا نشد');
    if (c.postType !== postType) throw badRequest('category_type', 'این دسته‌بندی برای این نوع مطلب نیست');
  }

  async create(actorId: bigint, d: PostDto) {
    await this.checkCategory(d.categoryId, d.postType);
    const slug = d.slug ? await this.freeSlug(d.slug) : await uniqueSlug(d.titleEn || d.titleFa, (s) => this.slugTaken(s), 'post');
    const bodyFa = sanitizeBody(d.bodyFa);
    const pub = this.publishing(d.status ?? 'draft', d.publishedAt);
    const tagIds = d.tags ? await this.tagIds(d.tags) : [];
    const post = await this.prisma.post.create({
      data: {
        postType: d.postType,
        slug,
        titleFa: d.titleFa,
        titleEn: d.titleEn ?? null,
        summaryFa: d.summaryFa ?? null,
        summaryEn: d.summaryEn ?? null,
        bodyFa,
        bodyEn: d.bodyEn ? sanitizeBody(d.bodyEn) : null,
        coverUrl: d.coverUrl ?? null,
        categoryId: d.categoryId ?? null,
        relatedEventId: d.relatedEventId ?? null,
        isFeatured: d.isFeatured ?? false,
        readingMinutes: d.readingMinutes ?? readingMinutes(bodyFa),
        authorId: actorId,
        ...pub,
        postTags: { create: tagIds.map((tagId) => ({ tagId })) },
      },
      select: { id: true },
    });
    await this.audit.log({ actorId, action: 'post.create', entityType: 'posts', entityId: post.id, details: { status: pub.status } });
    return this.getAdmin(post.id);
  }

  async update(actorId: bigint, id: bigint, d: UpdatePostDto) {
    const cur = await this.prisma.post.findUnique({ where: { id } });
    if (!cur) throw notFound();
    const postType = d.postType ?? cur.postType;
    if (d.categoryId !== undefined || d.postType) await this.checkCategory(d.categoryId === undefined ? cur.categoryId : d.categoryId, postType);
    const data: Prisma.PostUncheckedUpdateInput = { updatedAt: new Date() };
    for (const k of ['postType', 'titleFa', 'titleEn', 'summaryFa', 'summaryEn', 'coverUrl', 'categoryId', 'relatedEventId', 'isFeatured'] as const)
      if (d[k] !== undefined) (data as Record<string, unknown>)[k] = d[k];
    if (d.slug && d.slug !== cur.slug) data.slug = await this.freeSlug(d.slug);
    if (d.bodyFa !== undefined) data.bodyFa = sanitizeBody(d.bodyFa);
    if (d.bodyEn !== undefined) data.bodyEn = d.bodyEn ? sanitizeBody(d.bodyEn) : null;
    if (d.readingMinutes !== undefined) data.readingMinutes = d.readingMinutes ?? readingMinutes((data.bodyFa as string) ?? cur.bodyFa);
    else if (d.bodyFa !== undefined) data.readingMinutes = readingMinutes(data.bodyFa as string);
    if (d.status !== undefined || d.publishedAt !== undefined) Object.assign(data, this.publishing(d.status ?? cur.status, d.publishedAt, cur.publishedAt));
    await this.prisma.$transaction(async (tx) => {
      await tx.post.update({ where: { id }, data });
      if (d.tags) {
        const ids = await this.tagIds(d.tags);
        await tx.postTag.deleteMany({ where: { postId: id, tagId: { notIn: ids } } });
        await tx.postTag.createMany({ data: ids.map((tagId) => ({ postId: id, tagId })), skipDuplicates: true });
      }
    });
    await this.audit.log({ actorId, action: 'post.update', entityType: 'posts', entityId: id, details: { fields: Object.keys(d) } });
    return this.getAdmin(id);
  }

  async remove(actorId: bigint, id: bigint) {
    const p = await this.prisma.post.findUnique({ where: { id }, select: { slug: true, titleFa: true } });
    if (!p) throw notFound();
    await this.prisma.$transaction([this.prisma.postTag.deleteMany({ where: { postId: id } }), this.prisma.post.delete({ where: { id } })]);
    await this.audit.log({ actorId, action: 'post.delete', entityType: 'posts', entityId: id, details: p });
    return { ok: true };
  }

  private async slugTaken(slug: string) {
    return !!(await this.prisma.post.findUnique({ where: { slug }, select: { id: true } }));
  }
  private async freeSlug(slug: string) {
    if (await this.slugTaken(slug)) throw badRequest('slug_taken', 'این نامک قبلاً استفاده شده است');
    return slug;
  }
}

export type PostListItem = ReturnType<typeof shape<ListRow>>;

@Injectable()
export class PublicPostsService {
  constructor(private prisma: PrismaService) {}

  /** Categories with how many visible posts each has. */
  async categories(type?: string) {
    const rows = await this.prisma.postCategory.findMany({
      where: { postType: type === 'news' || type === 'blog' ? type : undefined },
      orderBy: { nameFa: 'asc' },
      include: { _count: { select: { posts: { where: visiblePost() } } } },
    });
    return rows.map(({ _count, ...c }) => ({ ...c, postCount: _count.posts }));
  }

  async tags() {
    const rows = await this.prisma.tag.findMany({ include: { _count: { select: { postTags: { where: { post: visiblePost() } } } } } });
    return rows
      .map(({ _count, ...t }) => ({ ...t, postCount: _count.postTags }))
      .filter((t) => t.postCount > 0)
      .sort((a, b) => b.postCount - a.postCount);
  }
}

@Injectable()
export class AdminPostsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  categories() {
    return this.prisma.postCategory.findMany({ orderBy: [{ postType: 'asc' }, { nameFa: 'asc' }], include: { _count: { select: { posts: true } } } });
  }

  async addCategory(d: CategoryDto) {
    const slug = d.slug ?? (await uniqueSlug(d.nameEn || d.nameFa, async (s) => !!(await this.prisma.postCategory.findUnique({ where: { slug: s } })), 'category'));
    return this.prisma.postCategory.create({ data: { postType: d.postType, slug, nameFa: d.nameFa, nameEn: d.nameEn ?? null } });
  }

  async editCategory(id: bigint, d: CategoryDto) {
    const cur = await this.prisma.postCategory.findUnique({ where: { id }, include: { _count: { select: { posts: true } } } });
    if (!cur) throw notFound();
    if (d.postType !== cur.postType && cur._count.posts) throw badRequest('category_in_use', 'این دسته‌بندی مطلب دارد؛ نوعش عوض نمی‌شود');
    return this.prisma.postCategory.update({ where: { id }, data: { postType: d.postType, slug: d.slug ?? cur.slug, nameFa: d.nameFa, nameEn: d.nameEn ?? null } });
  }

  async delCategory(me: AuthUser, id: bigint) {
    // posts keep existing, just without a category
    await this.prisma.$transaction([this.prisma.post.updateMany({ where: { categoryId: id }, data: { categoryId: null } }), this.prisma.postCategory.delete({ where: { id } })]);
    await this.audit.log({ actorId: me.id, action: 'post_category.delete', entityType: 'post_categories', entityId: id });
    return { ok: true };
  }

  tags() {
    return this.prisma.tag.findMany({ orderBy: { nameFa: 'asc' }, include: { _count: { select: { postTags: true } } } });
  }

  editTag(id: bigint, d: TagDto) {
    return this.prisma.tag.update({ where: { id }, data: { nameFa: d.nameFa, nameEn: d.nameEn ?? null, ...(d.slug ? { slug: d.slug } : {}) } });
  }

  async delTag(id: bigint) {
    await this.prisma.$transaction([this.prisma.postTag.deleteMany({ where: { tagId: id } }), this.prisma.tag.delete({ where: { id } })]);
    return { ok: true };
  }
}
