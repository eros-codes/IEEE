import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EN_NAME } from '@/lib/en';
import { PageIntro } from '@/components/site/PageIntro';
import { CertForm, normalizeCode } from '@/components/site/CertForm';

export const metadata: Metadata = {
  title: 'Verify a certificate',
  description: `Check that a certificate was issued by the ${EN_NAME}, using the code printed on it.`,
  alternates: { canonical: '/en/certificates', languages: { fa: '/certificates', en: '/en/certificates', 'x-default': '/certificates' } },
};

export default async function EnglishCertificates({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  if (code && normalizeCode(code)) redirect(`/en/certificates/${encodeURIComponent(normalizeCode(code))}`);
  return (
    <>
      <PageIntro en title="Verify a certificate" crumbs={[{ label: 'Verify a certificate' }]} lead="Enter the code printed on the certificate to check that we issued it." />
      <div className="wrap">
        <CertForm en />
      </div>
    </>
  );
}
