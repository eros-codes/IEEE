'use client';

import { createContext, useContext } from 'react';
import type { Features } from '@/lib/features';

const Ctx = createContext<Features>({ elections: true });

/** The switchable parts of the site, read from the settings by the root layout. */
export function FeaturesProvider({ value, children }: { value: Features; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useFeatures = () => useContext(Ctx);
