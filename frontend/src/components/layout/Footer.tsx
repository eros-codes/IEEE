import Link from 'next/link';
import { getSettings, getUsefulLinks, setting, settingEn } from '@/lib/content';
import { featuresFrom, withFeatures } from '@/lib/features';
import { faDigits, jalaliYearNow } from '@/lib/fa';
import { ArvanLogo } from './ArvanLogo';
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

/**
 * The site footer. Address, e-mail, social links and useful links come from the admin's settings (cache tag "site").
 * `en` is the English landing's version: English labels and the settings' English values, with a link back to Persian.
 */
export async function Footer({ en }: { en?: boolean }) {
  const [settings, links] = await Promise.all([getSettings(), getUsefulLinks()]);
  const features = featuresFrom(settings);
  const useful = (links.length ? links : USEFUL_FALLBACK).slice(0, 6);
  const email = setting(settings, 'site.email');
  const address = en
    ? settingEn(settings, 'site.address', 'Faculty of Electrical & Computer Engineering, University of Tabriz')
    : setting(settings, 'site.address', 'دانشکدهٔ مهندسی برق و کامپیوتر، دانشگاه تبریز');
  const social = [
    { label: en ? 'Telegram' : 'تلگرام', url: setting(settings, 'site.telegram') },
    { label: en ? 'Instagram' : 'اینستاگرام', url: setting(settings, 'site.instagram') },
    { label: en ? 'LinkedIn' : 'لینکدین', url: setting(settings, 'site.linkedin') },
  ].filter((x) => /^https?:\/\//.test(x.url));
  const name = en ? 'IEEE Student Branch, University of Tabriz' : 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز';
  return (
    <footer className={styles.footer}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.about}>
            <img src="/brand/logo-white.svg" alt="IEEE" width={106} height={40} style={{ height: 40, width: 'auto' }} />
            <p>{en ? `${name} — part of IEEE Iran Section. ${address}` : `${name}، زیرمجموعهٔ بخش ایران IEEE. ${address}`}</p>
            {email && (
              <a href={`mailto:${email}`} className="mono ltr">
                {email}
              </a>
            )}
            {social.length > 0 && (
              <span className={styles.social}>
                {social.map((x) => (
                  <a key={x.label} href={x.url} target="_blank" rel="noopener noreferrer">
                    {x.label}
                  </a>
                ))}
              </span>
            )}
          </div>
          <div className={styles.cols}>
            {(en ? COLUMNS_EN : COLUMNS).map((c) => (
              <div key={c.title} className={styles.col}>
                <span className={styles.title}>{c.title}</span>
                {withFeatures(c.links, features).map((l) => (
                  <Link key={l.href} href={l.href}>
                    {l.label}
                  </Link>
                ))}
              </div>
            ))}
            <div className={styles.col}>
              <span className={styles.title}>{en ? 'Useful links' : 'لینک‌های مفید'}</span>
              {useful.map((l) => (
                <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" dir="auto">
                  {en ? l.titleEn || l.titleFa : l.titleFa}
                </a>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.bottom}>
          <span>{en ? `© ${new Date().getFullYear()} ${name}` : `© ${year()} ${name}`}</span>
          <span className={styles.bottomLinks}>
            <Link href="/terms">{en ? 'Terms' : 'قوانین'}</Link>
            <Link href="/contact">{en ? 'Contact' : 'تماس'}</Link>
          </span>
        </div>
        <div className={styles.credits}>
          <span>
            {en ? 'Made with ' : 'ساخته‌شده با '}
            <span role="img" aria-label={en ? 'love' : 'عشق'}>
              🤍
            </span>
            {en ? ' by ' : ' در '}
            <span className={styles.studio} lang="en" dir="ltr">
              Tab Studio
            </span>
          </span>
          <a href="https://www.arvancloud.ir" target="_blank" rel="noopener noreferrer" className={styles.powered}>
            {en ? 'Powered by' : 'قدرت‌گرفته از'}
            <ArvanLogo height={16} />
          </a>
        </div>
      </div>
    </footer>
  );
}

/** One line under the sign-in pages: copyright, rules, support. */
export function SlimFooter() {
  return (
    <footer className={styles.slim}>
      <span>© {year()} انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز</span>
      <nav aria-label="لینک‌های پایین صفحه">
        <Link href="/terms">قوانین و حریم خصوصی</Link>
        <Link href="/contact">پشتیبانی</Link>
      </nav>
    </footer>
  );
}
