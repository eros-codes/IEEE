import { setting, settingEn } from './content';
import type { Settings } from './content-types';
import { SITE_URL } from './site';

/** The full name, as on the about page and in every piece of structured data. */
export const ORG_NAME = 'انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز';
export const ORG_NAME_EN = 'IEEE Student Branch, University of Tabriz';
export const UNIVERSITY = { name: 'دانشگاه تبریز', nameEn: 'University of Tabriz', url: 'https://tabrizu.ac.ir' };

/** One or two sentences that say what the branch is: the admin's own words (site.description), or this. */
export const orgDescription = (s: Settings) =>
  setting(
    s,
    'site.description',
    'شاخهٔ دانشجویی IEEE در دانشگاه تبریز و انجمن علمی-دانشجویی زیر نظر وزارت علوم؛ رویداد، کارگاه، مسابقه، دوره‌های ویدیویی و نشریه برای دانشجویان مهندسی برق و کامپیوتر.',
  );

/** The branch's official profiles (schema.org sameAs): whichever the admin filled in. */
export const orgProfiles = (s: Settings) =>
  ['site.instagram', 'site.telegram', 'site.linkedin', 'site.youtube', 'site.ieee_url'].map((k) => setting(s, k)).filter((u) => /^https?:\/\//.test(u));

/** Founding year: kept in the Persian calendar (site.founded_year); a Persian year mostly falls in Gregorian year + 621. */
export const foundedGregorian = (s: Settings) => {
  const y = Number(setting(s, 'site.founded_year'));
  return y > 1300 && y < 1500 ? String(y + 621) : undefined;
};

/** The organization, for the home and about pages (Google's knowledge panel, AI answer engines). */
export function orgJsonLd(s: Settings) {
  const address = setting(s, 'site.address');
  const email = setting(s, 'site.email');
  const advisor = setting(s, 'site.advisor');
  const profiles = orgProfiles(s);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: ORG_NAME,
    alternateName: [ORG_NAME_EN, 'IEEE دانشگاه تبریز', 'IEEE Tabriz'],
    url: SITE_URL,
    // Google takes a raster logo only
    logo: { '@type': 'ImageObject', url: `${SITE_URL}/brand/logo.png`, width: 924, height: 350 },
    image: `${SITE_URL}/og.jpg`,
    description: orgDescription(s),
    ...(foundedGregorian(s) ? { foundingDate: foundedGregorian(s) } : {}),
    ...(email ? { email } : {}),
    address: { '@type': 'PostalAddress', ...(address ? { streetAddress: address } : {}), addressLocality: 'تبریز', addressRegion: 'آذربایجان شرقی', addressCountry: 'IR' },
    ...(profiles.length ? { sameAs: profiles } : {}),
    ...(advisor ? { employee: { '@type': 'Person', name: advisor, jobTitle: 'استاد مشاور' } } : {}),
    parentOrganization: [
      { '@type': 'Organization', name: 'IEEE', url: 'https://www.ieee.org' },
      { '@type': 'CollegeOrUniversity', name: UNIVERSITY.name, alternateName: UNIVERSITY.nameEn, url: UNIVERSITY.url },
    ],
    knowsAbout: ['مهندسی برق', 'مهندسی کامپیوتر'],
    inLanguage: ['fa', 'en'],
  };
}

/** The site itself, with its search (lets search engines offer a search box for it). */
export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: 'IEEE دانشگاه تبریز',
    alternateName: ORG_NAME,
    url: SITE_URL,
    inLanguage: 'fa',
    publisher: { '@id': `${SITE_URL}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

/** The advisor's name in the language of the page. */
export const advisorName = (s: Settings, en = false) => (en ? settingEn(s, 'site.advisor') : setting(s, 'site.advisor'));
