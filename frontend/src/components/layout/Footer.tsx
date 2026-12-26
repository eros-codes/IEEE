import Link from 'next/link';
import { getSettings, getUsefulLinks, setting, settingEn } from '@/lib/content';
import { featuresFrom, withFeatures } from '@/lib/features';
import { faDigits, jalaliYearNow } from '@/lib/fa';
import { SocialLinks } from '@/components/site/SocialLinks';
import { Icon } from '@/components/ui/Icon';
import { toEn } from '@/lib/lang';
import { LEGAL_DOCS } from '@/components/legal/LegalDoc';
import { ArvanLogo } from './ArvanLogo';
import { EdexLogo } from './EdexLogo';
import styles from './Footer.module.css';

const COLUMNS = [
  {
    title: 'انجمن',
    links: [
      { href: '/about', label: 'دربارهٔ ما' },
      { href: '/about#council', label: 'شورای مرکزی' },
      { href: '/achievements', label: 'افتخارات' },
      { href: '/gallery', label: 'گالری' },
      { href: '/partnership', label: 'همکاری با ما' },
      { href: '/contact', label: 'تماس' },
    ],
  },
  {
    title: 'فعالیت‌ها',
    links: [
      { href: '/events', label: 'رویدادها' },
      { href: '/courses', label: 'دوره‌ها' },
      { href: '/publications', label: 'نشریهٔ ولتاژ' },
      { href: '/publications#podcast', label: 'پادکست جریان' },
      { href: '/elections', label: 'انتخابات' },
    ],
  },
];

const COLUMNS_EN = [
  {
    title: 'Branch',
    links: [
      { href: '/about', label: 'About' },
      { href: '/about#council', label: 'Council' },
      { href: '/achievements', label: 'Achievements' },
      { href: '/gallery', label: 'Gallery' },
      { href: '/partnership', label: 'Partner with us' },
      { href: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Activities',
    links: [
      { href: '/events', label: 'Events' },
      { href: '/courses', label: 'Courses' },
      { href: '/publications', label: 'Voltage magazine' },
      { href: '/publications#podcast', label: 'Jaryan podcast' },
      { href: '/elections', label: 'Elections' },
    ],
  },
];

/** Shown until the admin adds useful links (Settings → useful links). */
const USEFUL_FALLBACK = [
  { id: 'tabrizu', titleFa: 'سایت دانشگاه تبریز', titleEn: 'University of Tabriz', url: 'https://tabrizu.ac.ir', linkGroup: null },
  { id: 'ieee', titleFa: 'IEEE.org', titleEn: 'IEEE.org', url: 'https://www.ieee.org', linkGroup: null },
];

const year = () => faDigits(jalaliYearNow());

/** In the English footer, a link goes to the page's English twin where there is one (#anchors kept). */
const enHref = (href: string) => {
  const [path, hash] = href.split('#');
  const twin = toEn(path);
  return twin ? `${twin}${hash ? `#${hash}` : ''}` : href;
};

/**
 * The site footer: a head with our name and channels, then how to reach us beside four columns of links (the branch,
 * its activities, useful links, the policies), then one line for the copyright and the credits. Address, e-mail,
 * channels and useful links come from the admin's settings (cache tag "site"). `en` is the English pages' version:
 * English labels, the settings' English values, and links to the English twins where there are some.
 */
export async function Footer({ en }: { en?: boolean }) {
  const [settings, links] = await Promise.all([getSettings(), getUsefulLinks()]);
  const features = featuresFrom(settings);
  const useful = (links.length ? links : USEFUL_FALLBACK).slice(0, 6);
  const email = setting(settings, 'site.email');
  const address = en
    ? settingEn(settings, 'site.address', 'Faculty of Electrical & Computer Engineering, University of Tabriz')
    : setting(settings, 'site.address', 'دانشکدهٔ مهندسی برق و کامپیوتر، دانشگاه تبریز');
  const name = en ? 'IEEE Student Branch, University of Tabriz' : 'انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز';
  const columns = [
    ...(en ? COLUMNS_EN : COLUMNS).map((c) => ({
      title: c.title,
      links: withFeatures(c.links, features).map((l) => ({ ...l, href: en ? enHref(l.href) : l.href })),
    })),
    { title: en ? 'Policies' : 'قوانین و سیاست‌ها', links: LEGAL_DOCS.map((d) => ({ href: en ? `/en/${d.kind}` : `/${d.kind}`, label: en ? d.en : d.fa })) },
  ];
  return (
    <footer className={styles.footer}>
      <div className="wrap">
        <div className={styles.head}>
          <img src="/brand/logo-white.svg" alt="IEEE" width={154} height={58} />
          <p className={styles.name}>
            {name}
            <span>{en ? 'Part of the IEEE Iran Section' : 'زیرمجموعهٔ بخش ایران IEEE'}</span>
          </p>
          <SocialLinks settings={settings} en={en} className={styles.social} />
        </div>
        <div className={styles.cols}>
          <div className={styles.reach}>
            <span className={styles.title}>{en ? 'Reach us' : 'راه‌های ارتباطی'}</span>
            <ul>
              <li>
                <Icon name="pin" size={18} />
                <span>{address}</span>
              </li>
              {email && (
                <li>
                  <Icon name="mail" size={18} />
                  <a href={`mailto:${email}`} className="ltr">
                    {email}
                  </a>
                </li>
              )}
            </ul>
          </div>
          {columns.slice(0, 2).map((c) => (
            <nav key={c.title} className={styles.col} aria-label={c.title}>
              <span className={styles.title}>{c.title}</span>
              {c.links.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
          <nav className={styles.col} aria-label={en ? 'Useful links' : 'لینک‌های مفید'}>
            <span className={styles.title}>{en ? 'Useful links' : 'لینک‌های مفید'}</span>
            {useful.map((l) => (
              <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" dir="auto">
                {en ? l.titleEn || l.titleFa : l.titleFa}
              </a>
            ))}
          </nav>
          {columns.slice(2).map((c) => (
            <nav key={c.title} className={styles.col} aria-label={c.title}>
              <span className={styles.title}>{c.title}</span>
              {c.links.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className={styles.bottom}>
          <span>{en ? `© ${new Date().getFullYear()} ${name}` : `© ${year()} ${name}`}</span>
          <span className={styles.credits}>
            <span className={styles.credit}>
              {en ? 'Made with' : 'ساخته‌شده با'}
              <svg className={styles.heart} viewBox="0 0 24 24" width={14} height={14} role="img" aria-label={en ? 'love' : 'عشق'}>
                <path fill="currentColor" d="M12 21C5.6 15.9 2 12.4 2 8.2 2 5.2 4.3 3 7.1 3 9 3 10.9 4 12 5.7 13.1 4 15 3 16.9 3 19.7 3 22 5.2 22 8.2 22 12.4 18.4 15.9 12 21Z" />
              </svg>
              {en ? 'by' : 'در'}
              <span className={styles.studio} lang="en" dir="ltr">
                <EdexLogo height={17} />
                edex
              </span>
            </span>
            <span className={styles.sep} aria-hidden="true" />
            <a href="https://www.arvancloud.ir" target="_blank" rel="noopener noreferrer" className={styles.credit}>
              {en ? 'Powered by' : 'قدرت‌گرفته از'}
              <ArvanLogo height={17} />
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}

/** One line under the sign-in pages: copyright, rules, support. */
export function SlimFooter() {
  return (
    <footer className={styles.slim}>
      <span>© {year()} انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز</span>
      <nav aria-label="لینک‌های پایین صفحه">
        <Link href="/terms">قوانین</Link>
        <Link href="/privacy">حریم خصوصی</Link>
        <Link href="/contact">پشتیبانی</Link>
      </nav>
    </footer>
  );
}
