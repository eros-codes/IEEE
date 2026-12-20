import type { Metadata } from 'next';
import { HomePage } from '@/components/home/HomePage';

/** Rebuilt at most every 5 minutes, and right away when the admin publishes (cache tags). */
export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: 'IEEE دانشگاه تبریز | انجمن علمی-دانشجویی و شاخهٔ دانشجویی' },
  description: 'کارگاه، همایش، مسابقه و دوره‌های ویدیویی انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز؛ برای همهٔ دانشجویان مهندسی برق و کامپیوتر.',
  alternates: { canonical: '/', languages: { fa: '/', en: '/en', 'x-default': '/' } },
};

/** The Persian home page; the same page as /en (components/home/HomePage), in Persian. */
export default function Home() {
  return <HomePage lang="fa" />;
}
