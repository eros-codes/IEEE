import type { PublicationLinks } from '@/lib/content-types';
import styles from './Links.module.css';

const LABEL: Record<keyof PublicationLinks, string> = {
  castbox: 'Castbox',
  spotify: 'Spotify',
  apple: 'Apple Podcasts',
  telegram: 'Telegram',
  instagram: 'Instagram',
  youtube: 'YouTube',
  aparat: 'آپارات',
  website: 'وب‌سایت',
};

/** Where else the podcast / magazine is published (only https links from the admin panel). */
export function PubLinks({ links, extra }: { links: PublicationLinks; extra?: React.ReactNode }) {
  const list = (Object.keys(LABEL) as (keyof PublicationLinks)[]).filter((k) => /^https:\/\//.test(links[k] ?? ''));
  if (!list.length && !extra) return null;
  return (
    <span className={styles.links}>
      {extra}
      {list.map((k) => (
        <a key={k} href={links[k]} target="_blank" rel="noopener noreferrer">
          {LABEL[k]}
        </a>
      ))}
    </span>
  );
}
