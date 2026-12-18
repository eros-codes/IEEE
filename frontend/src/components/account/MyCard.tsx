'use client';

import { useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { apiBlob, errorText, saveBlob, upload } from '@/lib/api';
import { CARD_KIND_LABEL, PHOTO_LABEL, useApiImage, type MyCard as Mine } from '@/lib/cards';
import { formatJalali } from '@/lib/fa';
import { useApi } from '@/lib/query';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import styles from './Membership.module.css';

/**
 * The member's printed card: the photo for it (sent here, approved by an admin), and once issued, the card itself as
 * a digital copy they can save.
 */
export function MyCard() {
  const { data, reload } = useApi<Mine>('/me/membership/card');
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const photo = useApiImage(data?.photo ? `/me/membership/card-photo?v=${data.photo.at}` : null);
  const front = useApiImage(data?.card ? `/me/membership/card/front?v=${data.card.serial}` : null);
  const back = useApiImage(data?.card ? `/me/membership/card/back?v=${data.card.serial}` : null);
  if (!data) return null;

  const send = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      await upload('/me/membership/card-photo', f);
      toast.ok('عکس فرستاده شد؛ بعد از تأیید، کارتت صادر می‌شه');
      await reload();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const save = async (side: 'front' | 'back') => {
    try {
      saveBlob(await apiBlob(`/me/membership/card/${side}`), `ieee-card-${data.card!.serial}-${side}.png`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const st = data.photo?.status ?? null;

  return (
    <section className={styles.tier} aria-labelledby="my-card-h" data-testid="my-card">
      <h3 id="my-card-h" className={styles.tierHead}>
        کارت عضویت
      </h3>
      {data.card ? (
        <>
          <p className={styles.small}>
            کارتت با سریال <span className="mono ltr">{data.card.serial}</span> ({CARD_KIND_LABEL[data.card.kind]}) صادر شده و تا {formatJalali(data.card.validUntil)}{' '}
            {data.card.expired ? 'اعتبار داشت؛ منقضی شده.' : 'اعتبار داره.'} نسخهٔ چاپی رو از اتاق انجمن تحویل بگیر؛ این نسخهٔ دیجیتالشه:
          </p>
          <div className={styles.cardSides}>
            {[front, back].map((img, i) =>
              img.url ? (
                <img key={i} src={img.url} alt={i ? 'پشت کارت عضویت' : 'روی کارت عضویت'} className={styles.cardImg} />
              ) : (
                <div key={i} className={styles.cardImg} aria-hidden />
              ),
            )}
          </div>
          <div className={styles.links}>
            <Button size="sm" variant="secondary" onClick={() => void save('front')}>
              <Icon name="download" size={15} />
              ذخیرهٔ روی کارت
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void save('back')}>
              <Icon name="download" size={15} />
              ذخیرهٔ پشت کارت
            </Button>
          </div>
        </>
      ) : (
        <p className={styles.small}>
          {st === 'approved'
            ? 'عکست تأیید شده؛ کارتت به‌زودی صادر می‌شه.'
            : 'برای صدور کارت عضویت یه عکس پرسنلی بفرست: رو به دوربین، پس‌زمینهٔ روشن و ساده، بدون عینک آفتابی. انجمن بررسیش می‌کنه.'}
        </p>
      )}
      <div className={styles.photoRow}>
        {photo.url && <img src={photo.url} alt="عکس کارت من" className={styles.photo} />}
        <div className={styles.photoSide}>
          {st && (
            <p className={styles.small}>
              عکس کارت: <Pill tone={st === 'approved' ? 'ok' : st === 'rejected' ? 'danger' : 'copper'}>{PHOTO_LABEL[st]}</Pill>
            </p>
          )}
          {st === 'rejected' && data.photo?.note && <p className={styles.small}>دلیل: {data.photo.note}. یه عکس دیگه بفرست.</p>}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-hidden onChange={(e) => void send(e.target.files?.[0])} />
          <div>
            <Button size="sm" variant={st ? 'secondary' : 'primary'} loading={busy} onClick={() => input.current?.click()}>
              <Icon name="camera" size={15} />
              {st ? 'فرستادن عکس دیگه' : 'فرستادن عکس کارت'}
            </Button>
          </div>
          {st === 'approved' && data.card && <p className={styles.small}>عکس تازه بعد از تأیید، روی کارت بعدی‌ات میاد.</p>}
          <FormError>{err}</FormError>
        </div>
      </div>
    </section>
  );
}
