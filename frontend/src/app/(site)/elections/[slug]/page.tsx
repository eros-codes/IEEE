import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getElection } from '@/lib/content';
import { electionHref } from '@/lib/elections';
import { ElectionView } from '@/components/elections/ElectionView';

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const e = await getElection(decodeURIComponent((await params).slug));
  if (!e) return { title: 'صفحه یافت نشد', robots: { index: false } };
  return { title: e.titleFa, description: e.descriptionFa ?? undefined, alternates: { canonical: electionHref(e.slug) } };
}

export default async function ElectionPage({ params }: Params) {
  const e = await getElection(decodeURIComponent((await params).slug));
  if (!e) notFound();
  // the cached copy has no "me"; the view reads that (and a fresh phase) in the browser
  return <ElectionView initial={{ ...e, me: null }} />;
}
