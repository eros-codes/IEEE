import type { ElectionCard } from './content-types';

export const electionHref = (slug: string) => `/elections/${encodeURIComponent(slug)}`;

export const PHASE_LABEL: Record<ElectionCard['phase'], string> = {
  draft: 'پیش‌نویس',
  upcoming: 'به‌زودی',
  candidacy: 'ثبت‌نام نامزدها باز است',
  voting: 'رأی‌گیری باز است',
  closed: 'رأی‌گیری به پایان رسید',
  published: 'نتیجه اعلام شد',
};

/** The next moment that changes what the page shows, and what it is. */
export function nextMilestone(e: ElectionCard): { at: string; label: string } | null {
  if (e.phase === 'voting') return { at: e.votingEndsAt, label: 'تا پایان رأی‌گیری' };
  if (e.phase === 'candidacy') return e.candidacyClosesAt ? { at: e.candidacyClosesAt, label: 'تا پایان ثبت‌نام نامزدها' } : { at: e.votingStartsAt, label: 'تا آغاز رأی‌گیری' };
  if (e.phase === 'upcoming')
    return e.candidacyOpensAt && new Date(e.candidacyOpensAt).getTime() > Date.now()
      ? { at: e.candidacyOpensAt, label: 'تا آغاز ثبت‌نام نامزدها' }
      : { at: e.votingStartsAt, label: 'تا آغاز رأی‌گیری' };
  return null;
}
