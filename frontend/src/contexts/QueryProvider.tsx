'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { onSessionLost } from '@/lib/api';
import { makeQueryClient } from '@/lib/query';

/** One QueryClient per browser tab. Everything cached is dropped when the session ends (logout or a dead refresh). */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(makeQueryClient);
  useEffect(() => onSessionLost(() => client.clear()), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
