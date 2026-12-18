import { TIER_COLOR, TIER_LABEL, type TierKind } from '@/lib/tiers';
import styles from './TierBadge.module.css';

/** A member's tier as a small colored label (the membership card's color). */
export function TierBadge({ tier, prefix = 'سطح', className }: { tier: TierKind; prefix?: string; className?: string }) {
  return (
    <span className={[styles.badge, className].filter(Boolean).join(' ')} style={{ '--tier': TIER_COLOR[tier] } as React.CSSProperties} data-tier={tier}>
      <span className={styles.dot} aria-hidden />
      {prefix ? `${prefix} ` : ''}
      {TIER_LABEL[tier]}
    </span>
  );
}
