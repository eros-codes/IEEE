import Link from 'next/link';
import type { PostListItem } from '@/lib/content-types';
import { en as enText, enDate, enHref } from '@/lib/en';
import { postDate, postHref } from '@/lib/posts';
import { Cover } from '@/components/ui/Cover';
import styles from './PostRow.module.css';

/** A small horizontal card: thumbnail, category, title and date. Used in lists and the "related" sidebar. `en`: on /en. */
export function PostRow({ p, as: Tag = 'h3', en }: { p: PostListItem; as?: 'h2' | 'h3'; en?: boolean }) {
  const category = en ? enText(p.category?.nameEn) : p.category?.nameFa;
  return (
    <Link href={en ? enHref(postHref(p.slug)) : postHref(p.slug)} className={styles.row}>
      <Cover src={p.coverUrl} label="" className={styles.thumb} />
      <span className={styles.text}>
        {category && <span className={styles.kind}>{category}</span>}
        <Tag className={styles.title}>{en ? enText(p.titleEn) : p.titleFa}</Tag>
        {p.publishedAt && (
          <time dateTime={p.publishedAt} className={styles.date}>
            {en ? enDate(p.publishedAt) : postDate(p)}
          </time>
        )}
      </span>
    </Link>
  );
}
