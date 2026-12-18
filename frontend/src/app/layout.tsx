import type { Metadata, Viewport } from 'next';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './globals.css';
import { Providers } from '@/contexts/Providers';
import { getSettings } from '@/lib/content';
import { featuresFrom } from '@/lib/features';
import { themeScript } from '@/contexts/ThemeContext';
import { DOC_LANG_SCRIPT } from '@/components/en/DocLang';

import { DEFAULT_OG_IMAGE, SITE_NAME as NAME, SITE_URL as SITE } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: NAME, template: `%s | ${NAME}` },
  description: 'رویدادها، دوره‌های ویدیویی، نشریه و پادکست انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز.',
  applicationName: NAME,
  openGraph: { type: 'website', locale: 'fa_IR', siteName: NAME, images: [DEFAULT_OG_IMAGE] },
  // a large picture in link previews (X and the apps that read its tags)
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/favicon.svg' },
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
      </head>
      {/* extensions (ColorZilla, Grammarly…) add attributes to <body> before React loads; only this element's attributes are ignored */}
      <body suppressHydrationWarning>
        <Providers features={features}>
          <div id="__site">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
