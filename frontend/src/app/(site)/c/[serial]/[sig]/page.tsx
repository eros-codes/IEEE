import type { Metadata } from 'next';
import { CardCheck } from '@/components/site/CardCheck';

type Params = { params: Promise<{ serial: string; sig: string }> };

export const metadata: Metadata = { title: 'استعلام کارت عضویت', robots: { index: false, follow: false } };

/** Where a membership card's QR points: is the card valid, whose is it, what tier is the member now. */
export default async function Page({ params }: Params) {
  const { serial, sig } = await params;
  return <CardCheck serial={decodeURIComponent(serial)} sig={decodeURIComponent(sig)} />;
}
