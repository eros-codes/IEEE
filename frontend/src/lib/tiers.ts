/** Member tiers (activity: blue → silver → gold) and the graduate discount; the colors are the membership card's. */
export type Tier = 'blue' | 'silver' | 'gold';
export type TierKind = Tier | 'graduate';
export const TIERS: Tier[] = ['blue', 'silver', 'gold'];
export const TIER_KINDS: TierKind[] = [...TIERS, 'graduate'];

export const TIER_LABEL: Record<TierKind, string> = {
  blue: 'آبی',
  silver: 'نقره‌ای',
  gold: 'طلایی',
  graduate: 'تحصیلات تکمیلی',
};
/** The card's color for each (graduates: green). */
export const TIER_COLOR: Record<TierKind, string> = {
  blue: '#026AA6',
  silver: '#737283',
  gold: '#F59E0B',
  graduate: '#00674F',
};
export const SOURCE_LABEL: Record<string, string> = { admin: 'ادمین', points: 'امتیاز', system: 'سیستم' };

/** GET /membership/tier-discounts: percent off courses and events. */
export type TierDiscounts = Record<TierKind, number>;
/** A quote's tier line: which tier gave how much off (rials). */
export interface TierOff {
  kind: TierKind;
  off: string;
}
