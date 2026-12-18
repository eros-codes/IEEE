'use client';

import { useEffect, useState } from 'react';
import { apiBlob } from './api';
import type { Tier } from './tiers';

/** A printed card's color: gold, a graduate's emerald, silver, blue. */
export type CardKind = 'gold' | 'graduate' | 'silver' | 'blue';
export const CARD_KIND_LABEL: Record<CardKind, string> = { gold: 'طلایی', graduate: 'سبز (تحصیلات تکمیلی)', silver: 'نقره‌ای', blue: 'آبی' };
export const CARD_KIND_COLOR: Record<CardKind, string> = { gold: '#F59E0B', graduate: '#00674F', silver: '#737283', blue: '#026AA6' };
export type PhotoStatus = 'pending' | 'approved' | 'rejected';
export const PHOTO_LABEL: Record<PhotoStatus, string> = { pending: 'منتظر بررسی', approved: 'تأییدشده', rejected: 'ردشده' };

/** GET /admin/cards/settings */
export interface CardSettings {
  domain: string | null;
  validUntil: string | null;
  active: number;
  otherDomain: number;
  canIssue: boolean;
  problems: string[];
}

export interface CardPhoto {
  status: PhotoStatus | null;
  note: string | null;
  at: string | null;
}

/** A member in the queue or in the photo review (GET /admin/cards?view=queue|photos). */
export interface CardMember {
  membershipId: string;
  status: string;
  tier: Tier;
  kind: CardKind;
  user: { id: string; firstNameFa: string; lastNameFa: string; phone: string; avatarUrl: string | null };
  majorFa: string | null;
  studentId: string | null;
  photo: CardPhoto | null;
}

/** An active card (GET /admin/cards?view=issued). */
export interface IssuedCard {
  id: string;
  membershipId: string;
  serial: string;
  kind: CardKind;
  tier: Tier;
  status: 'active' | 'revoked';
  validUntil: string;
  domain: string;
  nameFa: string;
  majorFa: string | null;
  studentId: string | null;
  issuedAt: string;
  issuer: { firstNameFa: string; lastNameFa: string } | null;
  member: CardMember;
  /** what makes it out of date: past its date, the member's color now (if different), the old domain */
  stale: { expired: boolean; kind: CardKind | null; domain: string | null };
}

export interface CardsPage<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
  counts: { queue: number; photos: number; issued: number };
}

/** GET /me/membership/card */
export interface MyCard {
  photo: CardPhoto | null;
  card: { serial: string; kind: CardKind; validUntil: string; issuedAt: string; expired: boolean } | null;
}

/** GET /cards/:serial/:sig */
export interface CardCheck {
  serial: string;
  status: 'active' | 'expired' | 'revoked';
  valid: boolean;
  nameFa: string;
  kind: CardKind;
  tier: Tier | null;
  kindNow: CardKind | null;
  membership: 'active' | 'ended';
  validUntil: string;
  issuedAt: string;
  revokedAt: string | null;
  staff: { membershipId: string; majorFa: string | null; studentId: string | null; phone: string; revokeReason: string | null } | null;
}

/** An image from the API (behind the session) as an object URL; null while loading or when it fails. */
export function useApiImage(path: string | null) {
  // the result is kept with the path it's for: a new path shows nothing until its own image arrives
  const [got, setGot] = useState<{ path: string; url: string | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!path) return;
    const ctl = new AbortController();
    let made: string | null = null;
    apiBlob(path, { signal: ctl.signal })
      .then((b) => {
        made = URL.createObjectURL(b);
        setGot({ path, url: made, failed: false });
      })
      .catch((e) => (e as Error).name !== 'AbortError' && setGot({ path, url: null, failed: true }));
    return () => {
      ctl.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);
  const mine = got && got.path === path ? got : null;
  return { url: mine?.url ?? null, failed: mine?.failed ?? false };
}
