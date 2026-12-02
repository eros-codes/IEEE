import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { Loading } from '@/components/ui/Spinner';

export const metadata: Metadata = {
  title: 'ورود',
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return (
    // useSearchParams (?next=) needs a Suspense boundary so the rest of the page can be prerendered
    <Suspense fallback={<Loading />}>
      <LoginForm />
    </Suspense>
  );
}
