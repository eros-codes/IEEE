'use client';

import type { Features } from '@/lib/features';
import { AuthProvider } from './AuthContext';
import { FeaturesProvider } from './FeaturesContext';
import { QueryProvider } from './QueryProvider';
import { ThemeProvider } from './ThemeContext';
import { ToastProvider } from './ToastContext';

export function Providers({ features, children }: { features: Features; children: React.ReactNode }) {
  return (
    <FeaturesProvider value={features}>
      <ThemeProvider>
        <ToastProvider>
          <QueryProvider>
            <AuthProvider>{children}</AuthProvider>
          </QueryProvider>
        </ToastProvider>
      </ThemeProvider>
    </FeaturesProvider>
  );
}
