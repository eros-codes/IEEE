import type { PostCard, PostListItem } from './content-types';
import { faDigits, formatJalali } from './fa';

export const postHref = (slug: string) => `/news/${encodeURIComponent(slug)}`;

export const POST_TYPE_LABEL = { news: 'اخبار', blog: 'وبلاگ' } as const;

/** "۱۴۰۵/۰۸/۲۸" */
export const postDate = (p: Pick<PostCard, 'publishedAt'>) => (p.publishedAt ? formatJalali(p.publishedAt) : '');

export const readTime = (p: Pick<PostCard, 'readingMinutes'>) => (p.readingMinutes ? `${faDigits(p.readingMinutes)} دقیقه مطالعه` : '');

export const authorName = (p: Pick<PostListItem, 'author'>) => (p.author ? `${p.author.firstNameFa} ${p.author.lastNameFa}` : '');
