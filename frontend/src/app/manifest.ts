import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/site';

/** Add to home screen (Android, desktop Chrome): name, colours and icons. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز',
    short_name: SITE_NAME,
    description: 'رویدادها، دوره‌های ویدیویی و نشریهٔ IEEE دانشگاه تبریز',
    lang: 'fa',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#00629B',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
