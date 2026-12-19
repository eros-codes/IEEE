import type { PublicationLinks } from '@/lib/content-types';
import { BrandIcon, type BrandName } from '@/components/ui/BrandIcon';
import styles from './Links.module.css';

/** the social channels show as icons (named for screen readers); the podcast apps keep their names */
const ICON: Partial<Record<keyof PublicationLinks, BrandName>> = { telegram: 'telegram', instagram: 'instagram', youtube: 'youtube' };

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
        <a key={k} href={links[k]} target="_blank" rel="noopener noreferrer" {...(ICON[k] ? { 'aria-label': LABEL[k], title: LABEL[k] } : {})}>
          {ICON[k] ? <BrandIcon name={ICON[k]} size={18} /> : LABEL[k]}
        </a>
      ))}
    </span>
  );
}
