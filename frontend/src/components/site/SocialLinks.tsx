import type { Settings } from '@/lib/content-types';
import { setting } from '@/lib/content';
import { BrandIcon, type BrandName } from '@/components/ui/BrandIcon';

/** The branch's channels, from the admin's settings; a link is shown only when its address is set. */
const CHANNELS: { key: string; icon: BrandName; fa: string; en: string }[] = [
  { key: 'site.telegram', icon: 'telegram', fa: 'تلگرام', en: 'Telegram' },
  { key: 'site.instagram', icon: 'instagram', fa: 'اینستاگرام', en: 'Instagram' },
  { key: 'site.linkedin', icon: 'linkedin', fa: 'لینکدین', en: 'LinkedIn' },
  { key: 'site.youtube', icon: 'youtube', fa: 'یوتیوب', en: 'YouTube' },
];

export function socialLinks(settings: Settings) {
  return CHANNELS.map((c) => ({ ...c, url: setting(settings, c.key) })).filter((c) => /^https:\/\//.test(c.url));
}

/**
 * The channels as icons. Each link's name is the channel's name (what a screen reader reads and a mouse shows as a
 * tooltip): "IEEE Tabriz on Telegram".
 */
export function SocialLinks({ settings, en, className, size = 20 }: { settings: Settings; en?: boolean; className?: string; size?: number }) {
  const links = socialLinks(settings);
  if (!links.length) return null;
  return (
    <ul className={className} aria-label={en ? 'Our channels' : 'کانال‌های انجمن'}>
      {links.map((c) => {
        const label = en ? `IEEE Tabriz on ${c.en}` : `${c.fa} انجمن`;
        return (
          <li key={c.key}>
            <a href={c.url} target="_blank" rel="noopener noreferrer me" aria-label={label} title={en ? c.en : c.fa}>
              <BrandIcon name={c.icon} size={size} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
