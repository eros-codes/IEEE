import type { Metadata } from 'next';
import Link from 'next/link';
import { listAlbums } from '@/lib/content';
import { monthYear } from '@/lib/fa';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { mediaCount } from '@/lib/gallery';
import styles from './gallery.module.css';

const PAGE_SIZE = 12;
type Search = { page?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const page = Number((await searchParams).page) || 1;
  return {
    title: 'گالری',
    description: 'عکس‌های رویدادها، کارگاه‌ها و مسابقه‌های انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز.',
    alternates: { canonical: '/gallery', languages: { fa: '/gallery', en: '/en/gallery', 'x-default': '/gallery' } },
    robots: page > 1 ? { index: false, follow: true } : undefined,
  };
}

export default async function GalleryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const page = Math.max(1, Math.min(500, Number.parseInt((await searchParams).page ?? '1', 10) || 1));
  const data = await listAlbums(page, PAGE_SIZE);
  return (
    <>
      <PageIntro title="گالری" crumbs={[{ label: 'گالری' }]} lead="لحظه‌هایی که با هم ساختیم؛ هر آلبوم به صفحهٔ رویداد مربوط به خود پیوند دارد." />
      <div className={`wrap ${styles.page}`}>
        {data.items.length === 0 ? (
          <div className={styles.empty}>
            <Icon name="image" size={30} />
            <p>آلبوم‌ها به‌زودی در این بخش منتشر می‌شود.</p>
          </div>
        ) : (
          <ul className={styles.grid}>
            {data.items.map((a, i) => (
              <li key={a.id}>
                <Link href={`/gallery/${encodeURIComponent(a.slug)}`} className={styles.card}>
                  <span className={styles.media}>
                    <Cover src={a.coverUrl} label="" className={styles.cover} eager={i < 3} />
                    <span className={styles.count}>
                      <Icon name="image" size={14} />
                      {mediaCount(a)}
                    </span>
                  </span>
                  <span className={styles.body}>
                    <h2>{a.titleFa}</h2>
                    {a.takenAt && <span>{monthYear(a.takenAt)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={data.page} pages={data.pages} href={(p) => (p > 1 ? `/gallery?page=${p}` : '/gallery')} />
      </div>
    </>
  );
}
