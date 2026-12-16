import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettings } from '@/lib/content';
import { ContactForm } from '@/components/contact/ContactForm';
import { ContactInfo } from '@/components/contact/ContactInfo';
import { PageIntro } from '@/components/site/PageIntro';
import styles from './contact.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'تماس با ما',
  description: 'سؤال، پیشنهاد یا مشکلی داری؟ پیام بفرست؛ یکی از اعضای شورای انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز جوابت رو می‌ده.',
  alternates: { canonical: '/contact' },
};

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'گواهیم رو چطور استعلام کنم؟',
    a: (
      <>
        کد گواهی (مثل TBZ_000117) رو توی <Link href="/certificates">صفحهٔ استعلام</Link> بزن. گواهی‌های خودت هم توی <Link href="/account/certificates">پنل کاربری</Link> هست.
      </>
    ),
  },
  {
    q: 'عضویت چطور تأیید می‌شه؟',
    a: (
      <>
        بعد از ثبت‌نام و تکمیل پروفایل، از <Link href="/account/membership">صفحهٔ عضویت</Link> درخواست بده؛ معمولاً تا ۴۸ ساعت بررسی و نتیجه پیامک می‌شه.
      </>
    ),
  },
  {
    q: 'لغو ثبت‌نام و بازگشت وجه',
    a: (
      <>
        ثبت‌نام رایگان رو تا قبل از شروع رویداد از «رویدادهای من» لغو کن. برای بازگشت وجه ثبت‌نام‌های پولی، از همین فرم با موضوع «پرداخت و بازگشت وجه» پیام بده. جزئیات توی{' '}
        <Link href="/terms#refunds">قوانین</Link> هست.
      </>
    ),
  },
];

export default async function ContactPage() {
  const settings = await getSettings();
  return (
    <>
      <PageIntro title="تماس با ما" crumbs={[{ label: 'تماس با ما' }]} lead="سؤال، پیشنهاد یا مشکلی داری؟ بنویس؛ یکی از اعضای شورا جوابت رو می‌ده." />
      <div className={`wrap ${styles.layout}`}>
        <section className={styles.main}>
          <ContactForm title="پیام بفرست" />
        </section>
        <aside className={styles.side}>
          <ContactInfo settings={settings} />
          <section className={styles.faq} aria-labelledby="faq-t">
            <h2 id="faq-t">قبل از پیام دادن</h2>
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
