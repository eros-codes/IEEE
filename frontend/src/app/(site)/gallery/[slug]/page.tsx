import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAlbum } from '@/lib/content';
import { eventHref } from '@/lib/events';
import { monthYear } from '@/lib/fa';
import { PhotoGrid } from '@/components/gallery/PhotoGrid';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import { countItems, mediaCount } from '@/lib/gallery';
import styles from './album.module.css';
import { og } from '@/lib/site';
import { en, enHref } from '@/lib/en';
import { AltLang } from '@/components/site/AltLang';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const a = await getAlbum(decodeURIComponent((await params).slug));
  if (!a) return { title: 'آلبوم یافت نشد' };
  const href = `/gallery/${encodeURIComponent(a.slug)}`;
  return {
    title: `${a.titleFa} — گالری`,
    description: `${mediaCount(countItems(a.photos))} از ${a.titleFa}`,
    alternates: { canonical: href, ...(en(a.titleEn) && { languages: { fa: href, en: enHref(href), 'x-default': href } }) },
    openGraph: og({ type: 'website', url: href, title: a.titleFa, cover: a.coverUrl }),
  };
}

export default async function AlbumPage({ params }: Params) {
  const a = await getAlbum(decodeURIComponent((await params).slug));
  if (!a) notFound();
  return (
    <div className={`wrap ${styles.page}`}>
      {!en(a.titleEn) && <AltLang href="/en/gallery" />}
      <Breadcrumb items={[{ href: '/gallery', label: 'گالری' }, { label: a.titleFa }]} />
      <div className={styles.head}>
        <div>
          <h1>{a.titleFa}</h1>
          <p className={styles.meta}>
            <span>
              <Icon name="image" size={15} />
              {mediaCount(countItems(a.photos))}
            </span>
            {a.takenAt && (
              <span>
                <Icon name="calendar" size={15} />
                {monthYear(a.takenAt)}
              </span>
            )}
          </p>
        </div>
        {a.event && (
          <Link href={eventHref(a.event.slug)} className={styles.event}>
            صفحهٔ رویداد <Icon name="arrowNext" size={16} />
          </Link>
        )}
      </div>
      {a.photos.length ? <PhotoGrid photos={a.photos} title={a.titleFa} /> : <p className={styles.empty}>تصاویر و ویدیوهای این آلبوم به‌زودی افزوده می‌شود.</p>}
      <Link href="/gallery" className={styles.back}>
        همهٔ آلبوم‌ها
      </Link>
    </div>
  );
}
