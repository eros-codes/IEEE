import Link from 'next/link';
import type { PostListItem } from '@/lib/content-types';
import { postDate, postHref } from '@/lib/posts';
import { Cover } from '@/components/ui/Cover';
import styles from './PostRow.module.css';

/** A small horizontal card: thumbnail, category, title and date. Used in lists and the "related" sidebar. */
export function PostRow({ p, as: Tag = 'h3' }: { p: PostListItem; as?: 'h2' | 'h3' }) {
  return (
    <Link href={postHref(p.slug)} className={styles.row}>
      <Cover src={p.coverUrl} label="" className={styles.thumb} />
      <span className={styles.text}>
        {p.category && <span className={styles.kind}>{p.category.nameFa}</span>}
        <Tag className={styles.title}>{p.titleFa}</Tag>
        {p.publishedAt && (
          <time dateTime={p.publishedAt} className={styles.date}>
            {postDate(p)}
          </time>
        )}
      </span>
    </Link>
  );
}
