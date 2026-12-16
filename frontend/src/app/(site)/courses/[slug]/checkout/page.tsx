import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/content';
import { Checkout } from '@/components/courses/Checkout';

export const metadata: Metadata = { title: 'تکمیل خرید دوره', robots: { index: false, follow: false } };

type Params = { params: Promise<{ slug: string }> };

export default async function CheckoutPage({ params }: Params) {
  const c = await getCourse(decodeURIComponent((await params).slug));
  if (!c) notFound();
  return (
    <Checkout
      course={{
        slug: c.slug,
        titleFa: c.titleFa,
        coverUrl: c.coverUrl,
        lessons: c.lessons,
        seconds: c.seconds,
        instructor: c.instructors[0]?.fullNameFa ?? null,
        // bought before it's published: said plainly before paying
        presaleOn: c.comingSoon && c.presale ? c.startsOn : undefined,
      }}
    />
  );
}
