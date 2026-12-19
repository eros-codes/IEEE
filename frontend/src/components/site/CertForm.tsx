import { toLatinDigits } from '@/lib/fa';
import styles from '@/app/(site)/certificates/cert.module.css';

/** "TBZ 000117", "tbz_117" → "TBZ_000117"; anything else is passed through upper-cased. */
export function normalizeCode(raw: string) {
  const c = toLatinDigits(raw).trim().toUpperCase().replace(/\s+/g, '');
  const m = /^TBZ[_-]?(\d{1,9})$/.exec(c);
  return m ? `TBZ_${m[1].padStart(6, '0')}` : c.replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
}

export function CertForm({ value = '', en }: { value?: string; en?: boolean }) {
  return (
    <form action={en ? '/en/certificates' : '/certificates'} className={styles.form}>
      <label htmlFor="cert-q" className="sr-only">
        {en ? 'Certificate code' : 'کد گواهی'}
      </label>
      <input id="cert-q" name="code" dir="ltr" className="mono" defaultValue={value} placeholder="TBZ_000000" required maxLength={40} autoComplete="off" spellCheck={false} />
      <button type="submit">{en ? 'Verify' : 'استعلام'}</button>
    </form>
  );
}
