'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { Button, ButtonLink } from '../ui/Button';
import { FormError } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import styles from './InviteAccept.module.css';
import { useApi } from '@/lib/query';

export interface Preview {
  fullNameFa: string;
  phoneHint: string;
  role: { roleKey: string; nameFa: string };
  expired: boolean;
  accepted: boolean;
  /** the inviter can no longer give this role */
  revoked?: boolean;
}

/** The link an invited instructor or team member gets by SMS: sign in with the invited number, then accept. */
export function InviteAccept({ token }: { token: string }) {
  const { status, user, reload } = useAuth();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useApi<Preview>(`/invites/${encodeURIComponent(token)}`, {
    why: (e) => (e instanceof ApiError && e.status === 404 ? 'این دعوت‌نامه یافت نشد. لطفاً بررسی کنید که لینک را کامل باز کرده باشید.' : null),
  });
  const p = preview.data ?? null;
  const missing = preview.failed;

  const accept = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ role: { roleKey: string } }>(`/invites/${encodeURIComponent(token)}/accept`, { method: 'POST' });
      await reload();
      router.replace(r.role.roleKey === 'instructor' ? '/teach' : '/admin');
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  if (missing)
    return (
      <div className={styles.card}>
        <Icon name="alert" size={28} />
        <h1>دعوت‌نامه</h1>
        <p>{missing}</p>
      </div>
    );
  if (!p || status === 'loading') return <Loading />;
  const next = `/invite/${encodeURIComponent(token)}`;
  return (
    <div className={styles.card}>
      <Icon name="send" size={28} />
      <h1>{p.fullNameFa} گرامی، خوش آمدید</h1>
      <p>
        به‌عنوان <strong>{p.role.nameFa}</strong> به سایت انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز دعوت شده‌اید.
      </p>
      {p.accepted ? (
        <>
          <p className={styles.muted}>این دعوت‌نامه پیش‌تر پذیرفته شده است.</p>
          <ButtonLink href={p.role.roleKey === 'instructor' ? '/teach' : '/admin'}>{p.role.roleKey === 'instructor' ? 'رفتن به پنل مدرس' : 'رفتن به پنل مدیریت'}</ButtonLink>
        </>
      ) : p.expired ? (
        <p className={styles.muted}>مهلت این دعوت‌نامه به پایان رسیده است. لطفاً از دعوت‌کننده بخواهید دعوت‌نامهٔ جدیدی ارسال کند.</p>
      ) : p.revoked ? (
        <p className={styles.muted}>این دعوت‌نامه دیگر معتبر نیست، زیرا دعوت‌کننده در حال حاضر اجازهٔ واگذاری این نقش را ندارد. لطفاً از مدیران سایت دعوت‌نامهٔ جدیدی درخواست کنید.</p>
      ) : status !== 'user' || !user ? (
        <>
          <p>
            برای پذیرفتن، با شمارهٔ <span className="ltr mono">{faDigits(p.phoneHint)}</span> وارد شوید. اگر هنوز حساب کاربری ندارید، با همین شماره ثبت‌نام کنید.
          </p>
          <ButtonLink href={`/login?next=${encodeURIComponent(next)}`} size="lg">
            ورود با شمارهٔ دعوت‌شده
          </ButtonLink>
        </>
      ) : (
        <>
          <Button size="lg" onClick={accept} loading={busy}>
            <Icon name="check" size={17} />
            می‌پذیرم
          </Button>
          <FormError>{err}</FormError>
          <p className={styles.muted}>
            با شمارهٔ <span className="ltr mono">{user.phone}</span> وارد شده‌اید. اگر دعوت برای شمارهٔ دیگری ارسال شده است، <Link href="/account">خارج شوید</Link> و با همان شماره
            وارد شوید.
          </p>
        </>
      )}
    </div>
  );
}
