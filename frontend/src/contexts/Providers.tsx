'use client';

import { AuthProvider } from './AuthContext';
import { QueryProvider } from './QueryProvider';
import { ThemeProvider } from './ThemeContext';
import { ToastProvider } from './ToastContext';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <QueryProvider>
          <AuthProvider>{children}</AuthProvider>
        </QueryProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
