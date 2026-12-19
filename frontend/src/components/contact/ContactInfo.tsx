import Link from 'next/link';
import type { Settings } from '@/lib/content-types';
import { setting, settingEn } from '@/lib/content';
import { Icon } from '@/components/ui/Icon';
import styles from './ContactInfo.module.css';

const SOCIAL: [string, string, string][] = [
  ['site.telegram', 'تلگرام', 'Telegram'],
  ['site.instagram', 'اینستاگرام', 'Instagram'],
  ['site.linkedin', 'لینکدین', 'LinkedIn'],
];

/** Address, hours, email and channels, from the site settings (each line only when it's filled in). */
export function ContactInfo({ settings, title, en }: { settings: Settings; title?: string; en?: boolean }) {
  // English: the address and hours only when they have English text
  const address = en ? settingEn(settings, 'site.address') : setting(settings, 'site.address');
  const hours = en ? settingEn(settings, 'site.office_hours') : setting(settings, 'site.office_hours');
  const email = setting(settings, 'site.email');
  const social = SOCIAL.map(([k, fa, enLabel]) => [setting(settings, k), en ? enLabel : fa] as const).filter(([url]) => /^https:\/\//.test(url));
  const L = en
    ? { title: 'Other ways to reach us', office: 'Office', hours: 'Office hours', email: 'Email', channels: 'Channels' }
    : { title: 'راه‌های دیگه', office: 'دفتر انجمن', hours: 'ساعت حضور', email: 'ایمیل', channels: 'کانال‌ها' };
  return (
    <section className={styles.box} aria-labelledby="ci-t">
      <h2 id="ci-t">{title ?? L.title}</h2>
      <dl className={styles.list}>
        {address && (
          <div>
            <Icon name="pin" size={18} />
            <dt>{L.office}</dt>
            <dd>{address}</dd>
          </div>
        )}
        {hours && (
          <div>
            <Icon name="clock" size={18} />
            <dt>{L.hours}</dt>
            <dd>{hours}</dd>
          </div>
        )}
        {email && (
          <div>
            <Icon name="mail" size={18} />
            <dt>{L.email}</dt>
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
            <dt>{L.channels}</dt>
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
        {en ? (
          <>
            Representing a company or an organisation? <Link href="/en/partnership">Partner with us</Link>
          </>
        ) : (
          <>
            سازمان یا شرکت هستید؟ <Link href="/partnership">همکاری و حمایت</Link>
          </>
        )}
      </p>
    </section>
  );
}
