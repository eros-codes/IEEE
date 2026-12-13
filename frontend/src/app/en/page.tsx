import type { Metadata } from 'next';
import { HomePage } from '@/components/home/HomePage';

/** Same data and cache as the Persian home page (rebuilt every 5 minutes and when the admin publishes). */
export const revalidate = 300;

const NAME = 'IEEE Student Branch, University of Tabriz';
export const metadata: Metadata = {
  title: { absolute: NAME },
  description: 'Workshops, conferences, competitions and video courses from the IEEE Student Branch at the University of Tabriz, Iran. Membership is free for all students.',
  alternates: { canonical: '/en', languages: { fa: '/', en: '/en', 'x-default': '/' } },
  openGraph: { locale: 'en_US', alternateLocale: 'fa_IR', siteName: NAME, title: NAME, url: '/en' },
};

/**
 * The English landing. Everything else on the site is in Persian, so its links lead to the Persian pages. Items are
 * shown only when the admin has filled in their English text: the page never mixes in Persian titles.
 */
export default function EnglishHome() {
  return <HomePage lang="en" />;
}
