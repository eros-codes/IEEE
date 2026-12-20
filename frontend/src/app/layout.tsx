import type { Metadata, Viewport } from 'next';
import './fonts.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './globals.css';
import { Providers } from '@/contexts/Providers';
import { getSettings } from '@/lib/content';
import { featuresFrom } from '@/lib/features';
import { themeScript } from '@/contexts/ThemeContext';
import { DOC_LANG_SCRIPT } from '@/components/en/DocLang';
import { BROKEN_IMAGES_SCRIPT } from '@/lib/broken-images';

import { StagingBar } from '@/components/layout/StagingBar';
import { DEFAULT_OG_IMAGE, SITE_NAME as NAME, SITE_URL as SITE, STAGING } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: NAME, template: `%s | ${NAME}` },
  description: 'رویدادها، دوره‌های ویدیویی، نشریه و پادکست انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز.',
  applicationName: NAME,
  openGraph: { type: 'website', locale: 'fa_IR', siteName: NAME, images: [DEFAULT_OG_IMAGE] },
  // a large picture in link previews (X and the apps that read its tags)
  twitter: { card: 'summary_large_image' },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-48.png', sizes: '48x48', type: 'image/png' },
    ],
    apple: { url: '/apple-touch-icon.png', sizes: '180x180' },
  },
  manifest: '/manifest.webmanifest',
  ...(STAGING ? { robots: { index: false, follow: false } } : {}),
  // Search Console / Bing Webmaster Tools: the codes go in the site's env (no code change on the server)
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#0E2139' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const features = featuresFrom(await getSettings());
  return (
    // data-theme / data-auth (and lang / dir on /en) are set by the inline scripts before the first paint, so React
    // must not complain about them
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: DOC_LANG_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BROKEN_IMAGES_SCRIPT }} />
        {/* the Persian text of the first screen (body and headings): fetched with the page, so it isn't drawn twice */}
        <link rel="preload" href="/fonts/plex-arabic-v1/arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plex-arabic-v1/arabic-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* the news feed, for feed readers and the crawlers that follow it (here, not in metadata.alternates: a page's
            own alternates — its canonical — would replace it) */}
        <link rel="alternate" type="application/rss+xml" title="اخبار IEEE دانشگاه تبریز" href="/news/feed.xml" />
      </head>
      {/* extensions (ColorZilla, Grammarly…) add attributes to <body> before React loads; only this element's attributes are ignored */}
      <body suppressHydrationWarning>
        {STAGING && <StagingBar />}
        <Providers features={features}>
          <div id="__site">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
