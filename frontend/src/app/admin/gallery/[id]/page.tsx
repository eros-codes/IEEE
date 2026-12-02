import type { Metadata } from 'next';
import { AlbumPage } from '@/components/admin/gallery/Gallery';

export const metadata: Metadata = { title: 'آلبوم' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AlbumPage key={id} id={id} />;
}
