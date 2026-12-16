import type { Settings } from './content-types';

/** Parts of the site an admin can switch off in the settings (the panel keeps managing them). */
export interface Features {
  /** elections.enabled = false: no trace of elections anywhere on the site */
  elections: boolean;
}

const off = (v: string | null | undefined) => ['false', '0', 'off', 'no'].includes((v ?? '').trim().toLowerCase());

export const featuresFrom = (s: Settings): Features => ({ elections: !off(s['elections.enabled']?.fa) });

/** Drops the elections link from a menu when they're switched off. */
export const withFeatures = <T extends { href: string }>(items: readonly T[], f: Features) => items.filter((i) => f.elections || !i.href.startsWith('/elections'));
