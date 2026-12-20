import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageIntro } from '@/components/site/PageIntro';
import { CertForm, normalizeCode } from '@/components/site/CertForm';

export const metadata: Metadata = {
  title: 'استعلام گواهی',
  description: 'اصالت گواهی‌های صادرشده توسط انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز را با کد گواهی بررسی کنید.',
  alternates: { canonical: '/certificates', languages: { fa: '/certificates', en: '/en/certificates', 'x-default': '/certificates' } },
};

export default async function Certificates({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  if (code && normalizeCode(code)) redirect(`/certificates/${encodeURIComponent(normalizeCode(code))}`);
  return (
    <>
      <PageIntro title="استعلام گواهی" crumbs={[{ label: 'استعلام گواهی' }]} lead="کد درج‌شده روی گواهی را وارد کنید تا از صدور آن توسط انجمن اطمینان یابید." />
      <div className="wrap">
        <CertForm />
      </div>
    </>
  );
}
