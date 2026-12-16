import Link from 'next/link';
import type { Settings } from '@/lib/content-types';
import { setting } from '@/lib/content';
import { Icon } from '@/components/ui/Icon';
import styles from './ContactInfo.module.css';

const SOCIAL: [string, string][] = [
  ['site.telegram', 'تلگرام'],
  ['site.instagram', 'اینستاگرام'],
  ['site.linkedin', 'لینکدین'],
];

/** Address, hours, email and channels, from the site settings (each line only when it's filled in). */
export function ContactInfo({ settings, title = 'راه‌های دیگه' }: { settings: Settings; title?: string }) {
  const address = setting(settings, 'site.address');
  const hours = setting(settings, 'site.office_hours');
  const email = setting(settings, 'site.email');
  const social = SOCIAL.map(([k, label]) => [setting(settings, k), label] as const).filter(([url]) => /^https:\/\//.test(url));
  return (
    <section className={styles.box} aria-labelledby="ci-t">
      <h2 id="ci-t">{title}</h2>
      <dl className={styles.list}>
        {address && (
          <div>
            <Icon name="pin" size={18} />
            <dt>دفتر انجمن</dt>
            <dd>{address}</dd>
          </div>
        )}
        {hours && (
          <div>
            <Icon name="clock" size={18} />
            <dt>ساعت حضور</dt>
            <dd>{hours}</dd>
          </div>
        )}
        {email && (
          <div>
            <Icon name="mail" size={18} />
            <dt>ایمیل</dt>
            <dd>
              <a href={`mailto:${email}`} className="ltr">
                {email}
              </a>
            </dd>
          </div>
        )}
        {social.length > 0 && (
          <div>
            <Icon name="share" size={18} />
            <dt>کانال‌ها</dt>
            <dd className={styles.social}>
              {social.map(([url, label]) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  {label}
                </a>
              ))}
            </dd>
          </div>
        )}
      </dl>
      <p className={styles.more}>
        سازمان یا شرکت هستید؟ <Link href="/partnership">همکاری و حمایت</Link>
      </p>
    </section>
  );
}
