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
  description: 'پرسش، پیشنهاد یا مشکلی دارید؟ پیام خود را ارسال کنید؛ یکی از اعضای شورای انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز پاسخ شما را می‌دهد.',
  alternates: { canonical: '/contact' },
};

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'چگونه گواهی خود را استعلام کنم؟',
    a: (
      <>
        کد گواهی (مانند TBZ_000117) را در <Link href="/certificates">صفحهٔ استعلام</Link> وارد کنید. گواهی‌های شما نیز در <Link href="/account/certificates">پنل کاربری</Link> در
        دسترس است.
      </>
    ),
  },
  {
    q: 'عضویت چگونه تأیید می‌شود؟',
    a: (
      <>
        پس از ثبت‌نام و تکمیل پروفایل، از <Link href="/account/membership">صفحهٔ عضویت</Link> درخواست دهید؛ درخواست معمولاً تا ۴۸ ساعت بررسی و نتیجه پیامک می‌شود.
      </>
    ),
  },
  {
    q: 'لغو ثبت‌نام و بازگشت وجه',
    a: (
      <>
        ثبت‌نام رایگان را تا پیش از آغاز رویداد از بخش «رویدادهای من» لغو کنید. برای بازگشت وجه ثبت‌نام‌های پولی، از همین فرم با موضوع «پرداخت و بازگشت وجه» پیام دهید. جزئیات در
        صفحهٔ <Link href="/refunds">بازگشت وجه</Link> آمده است.
      </>
    ),
  },
];

export default async function ContactPage() {
  const settings = await getSettings();
  return (
    <>
      <PageIntro title="تماس با ما" crumbs={[{ label: 'تماس با ما' }]} lead="پرسش، پیشنهاد یا مشکلی دارید؟ بنویسید؛ یکی از اعضای شورا پاسخ شما را می‌دهد." />
      <div className={`wrap ${styles.layout}`}>
        <section className={styles.main}>
          <ContactForm title="ارسال پیام" />
        </section>
        <aside className={styles.side}>
          <ContactInfo settings={settings} />
          <section className={styles.faq} aria-labelledby="faq-t">
            <h2 id="faq-t">پیش از ارسال پیام</h2>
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
