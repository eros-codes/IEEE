import type { Metadata } from 'next';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { NotFoundBody } from '@/components/site/NotFoundBody';

export const metadata: Metadata = { title: 'صفحه پیدا نشد', robots: { index: false } };

/** An address no route matches: a page of its own, with the site's header and footer. */
export default function NotFound() {
  return (
    <>
      <a href="#main" className="sr-only">
        رفتن به محتوای اصلی
      </a>
      <Header />
      <main id="main" style={{ flex: 1 }}>
        <NotFoundBody />
      </main>
      <Footer />
    </>
  );
}
