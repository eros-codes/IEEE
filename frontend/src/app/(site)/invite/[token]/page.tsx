import type { Metadata } from 'next';
import { InviteAccept } from '@/components/site/InviteAccept';

export const metadata: Metadata = { title: 'دعوت‌نامه', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="wrap">
      <InviteAccept token={token} />
    </div>
  );
}
