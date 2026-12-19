import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getAlbum } from '@/lib/content';
import { en, enHref, enOg, mediaCountEn } from '@/lib/en';
import { eventHref } from '@/lib/events';
import { countItems } from '@/lib/gallery';
import { og } from '@/lib/site';
import { PhotoGrid } from '@/components/gallery/PhotoGrid';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/gallery/[slug]/album.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };
const load = async (params: Params['params']) => getAlbum(decodeURIComponent((await params).slug));
const F = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', month: 'long', year: 'numeric' });

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const a = await load(params);
  const title = a && en(a.titleEn);
  if (!a || !title) return { title: 'Not found' };
  const fa = `/gallery/${encodeURIComponent(a.slug)}`;
  return {
    title: `${title} — Gallery`,
    description: `${mediaCountEn(countItems(a.photos))} from ${title}`,
    alternates: { canonical: enHref(fa), languages: { fa, en: enHref(fa), 'x-default': fa } },
    openGraph: og({ type: 'website', url: enHref(fa), title, cover: a.coverUrl, ...enOg }),
  };
}

/** An album in English (its photos with their English captions). One with no English title has no English page. */
export default async function EnglishAlbum({ params }: Params) {
  const a = await load(params);
  if (!a) notFound();
  const title = en(a.titleEn);
  if (!title) redirect(`/gallery/${encodeURIComponent(a.slug)}`);
  return (
    <div className={`wrap ${styles.page}`}>
      <Breadcrumb en items={[{ href: '/en/gallery', label: 'Gallery' }, { label: title }]} />
      <div className={styles.head}>
        <div>
          <h1>{title}</h1>
          <p className={styles.meta}>
            <span>
              <Icon name="image" size={15} />
              {mediaCountEn(countItems(a.photos))}
            </span>
            {a.takenAt && (
              <span>
                <Icon name="calendar" size={15} />
                {F.format(new Date(a.takenAt))}
              </span>
            )}
          </p>
        </div>
        {a.event && (
          <Link href={enHref(eventHref(a.event.slug))} className={styles.event}>
            Event page <Icon name="arrowBack" size={16} />
          </Link>
        )}
      </div>
      {a.photos.length ? <PhotoGrid photos={a.photos} title={title} en /> : <p className={styles.empty}>The photos and videos of this album will be added soon.</p>}
      <Link href="/en/gallery" className={styles.back}>
        All albums
      </Link>
    </div>
  );
}
