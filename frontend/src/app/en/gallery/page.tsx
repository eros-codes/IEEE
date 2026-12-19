import type { Metadata } from 'next';
import Link from 'next/link';
import { listAlbums } from '@/lib/content';
import { EN_NAME, en, mediaCountEn } from '@/lib/en';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/gallery/gallery.module.css';

const PAGE_SIZE = 12;
type Search = { page?: string };
const F = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', month: 'long', year: 'numeric' });

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const page = Number((await searchParams).page) || 1;
  return {
    title: 'Gallery',
    description: `Photos from the events, workshops and competitions of the ${EN_NAME}.`,
    alternates: { canonical: '/en/gallery', languages: { fa: '/gallery', en: '/en/gallery', 'x-default': '/gallery' } },
    robots: page > 1 ? { index: false, follow: true } : undefined,
  };
}

/** The albums with an English title. */
export default async function EnglishGallery({ searchParams }: { searchParams: Promise<Search> }) {
  const page = Math.max(1, Math.min(500, Number.parseInt((await searchParams).page ?? '1', 10) || 1));
  const data = await listAlbums(page, PAGE_SIZE, 'en');
  const items = data.items.filter((a) => en(a.titleEn));
  return (
    <>
      <PageIntro en title="Gallery" crumbs={[{ label: 'Gallery' }]} lead="Moments we made together. Each album links to the page of its event." />
      <div className={`wrap ${styles.page}`}>
        {items.length === 0 ? (
          <div className={styles.empty}>
            <Icon name="image" size={30} />
            <p>
              No albums in English yet. <Link href="/gallery">See the Persian gallery</Link>.
            </p>
          </div>
        ) : (
          <ul className={styles.grid}>
            {items.map((a, i) => (
              <li key={a.id}>
                <Link href={`/en/gallery/${encodeURIComponent(a.slug)}`} className={styles.card}>
                  <span className={styles.media}>
                    <Cover src={a.coverUrl} label="" className={styles.cover} eager={i < 3} />
                    <span className={styles.count}>
                      <Icon name="image" size={14} />
                      {mediaCountEn(a)}
                    </span>
                  </span>
                  <span className={styles.body}>
                    <h2>{en(a.titleEn)}</h2>
                    {a.takenAt && <span>{F.format(new Date(a.takenAt))}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination en page={data.page} pages={data.pages} href={(p) => (p > 1 ? `/en/gallery?page=${p}` : '/en/gallery')} />
      </div>
    </>
  );
}
