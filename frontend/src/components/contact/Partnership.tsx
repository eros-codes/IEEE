'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { ContactForm, PACKAGES } from './ContactForm';
import styles from './Partnership.module.css';

type Pkg = (typeof PACKAGES)[number]['value'];

const TIERS: { value: Exclude<Pkg, 'custom'>; perks: string[]; best?: boolean }[] = [
  { value: 'bronze', perks: ['لوگو در صفحهٔ رویداد', 'معرفی در کانال تلگرام'] },
  { value: 'silver', perks: ['همهٔ موارد برنزی', 'غرفه در رویداد', 'لوگو روی پوستر'] },
  { value: 'gold', perks: ['همهٔ موارد نقره‌ای', 'سخنرانی ۱۵ دقیقه‌ای', 'لوگو روی گواهی‌ها', 'دسترسی به رزومهٔ داوطلب‌ها'], best: true },
  { value: 'partner', perks: ['حمایت از همهٔ رویدادهای سال', 'کارگاه اختصاصی', 'صفحهٔ معرفی در سایت'] },
];
const label = (v: Pkg) => PACKAGES.find((p) => p.value === v)!.label;

/** The packages and the request form; picking a package fills it in the form below. */
export function Partnership() {
  const [pkg, setPkg] = useState<Pkg | undefined>(undefined);
  return (
    <>
      <section className={styles.sec} id="packages" aria-labelledby="pk-t">
        <h2 id="pk-t">بسته‌های حمایتی</h2>
        <p className={styles.note}>قیمت هر بسته به رویداد بستگی داره؛ جزئیات توی پروپوزال هست یا دبیر مالی باهاتون هماهنگ می‌کنه.</p>
        <ul className={styles.tiers}>
          {TIERS.map((t) => (
            <li key={t.value} className={`${styles.tier} ${styles[t.value]} ${t.best ? styles.best : ''}`}>
              <div className={styles.tierHead}>
                <h3>{label(t.value)}</h3>
                {t.best && <span className={styles.badge}>پرطرفدار</span>}
              </div>
              <ul>
                {t.perks.map((p) => (
                  <li key={p}>
                    <Icon name="check" size={15} />
                    {p}
                  </li>
                ))}
              </ul>
              <a
                href="#form"
                className={styles.pick}
                onClick={() => setPkg(t.value)}
                aria-label={`درخواست بستهٔ ${label(t.value)}`}
              >
                انتخاب این بسته
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.formBox} id="form">
        <ContactForm kind="partnership" title="درخواست همکاری" initialPackage={pkg} />
      </section>
    </>
  );
}
