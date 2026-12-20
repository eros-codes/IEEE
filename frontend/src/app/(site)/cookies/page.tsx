import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDoc, LegalTable, type LegalSection } from '@/components/legal/LegalDoc';
import { COOKIE_ROWS, STORAGE_ROWS } from '@/components/legal/storage-list';
import { LEGAL_UPDATED } from '@/components/legal/dates';

export const metadata: Metadata = {
  title: 'کوکی‌ها',
  description: 'کوکی‌ها و حافظهٔ مرورگری که سایت انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز استفاده می‌کند: تنها موارد ضروری، بدون آمار و تبلیغات.',
  alternates: { canonical: '/cookies', languages: { fa: '/cookies', en: '/en/cookies', 'x-default': '/cookies' } },
};

const HEAD = ['نام', 'کاربرد', 'مدت'];

const SECTIONS: LegalSection[] = [
  {
    id: 'summary',
    title: 'خلاصه',
    body: (
      <p>
        این سایت تنها کوکی‌ها و حافظهٔ مرورگری را به کار می‌برد که برای عملکرد خود سایت لازم است: ورود به حساب، امنیت آن و یادآوری چند انتخاب کوچک شما. از ابزار آمار بازدید (مانند
        گوگل آنالیتیکس)، تبلیغات، پیکسل یا ردیاب شخص ثالث استفاده نمی‌شود و اطلاعات مرور شما با کسی به اشتراک گذاشته نمی‌شود.
      </p>
    ),
  },
  {
    id: 'cookies',
    title: 'کوکی‌ها',
    body: (
      <>
        <p>
          این سه کوکی تنها هنگام ورود به حساب ساخته می‌شوند و با خروج از حساب پاک می‌شوند. در نشانی امن (HTTPS) پیشوند <code>__Host-</code> یا <code>__Secure-</code> می‌گیرند.
        </p>
        <LegalTable caption="کوکی‌های سایت" head={HEAD} rows={COOKIE_ROWS(false)} />
      </>
    ),
  },
  {
    id: 'storage',
    title: 'حافظهٔ مرورگر',
    body: (
      <>
        <p>این موارد تنها در مرورگر خود شما باقی می‌مانند و به سرور ارسال نمی‌شوند.</p>
        <LegalTable caption="حافظهٔ مرورگر" head={HEAD} rows={STORAGE_ROWS(false)} />
      </>
    ),
  },
  {
    id: 'third',
    title: 'سایر سرویس‌ها',
    body: (
      <p>
        صفحهٔ پرداخت زرین‌پال و ویدیوهای آپارات در گالری (تنها هنگامی که پخش آن‌ها را آغاز کنید) از سایت خود آن سرویس‌ها بارگذاری می‌شوند و ممکن است طبق سیاست خود کوکی ذخیره کنند.
        پیوندهای اشتراک‌گذاری، کانال‌های انجمن و «مسیریابی روی نقشه» تا زمانی که روی آن‌ها کلیک نکنید، چیزی از آن سایت‌ها بارگذاری نمی‌کنند.
      </p>
    ),
  },
  {
    id: 'consent',
    title: 'چرا پیام «پذیرش کوکی» نمایش داده نمی‌شود',
    body: (
      <p>
        همهٔ موارد بالا برای انجام کاری لازم است که خودتان از سایت خواسته‌اید (ورود، امنیت یا انتخابی که کرده‌اید)، بنابراین به اجازهٔ جداگانه نیاز ندارند. اگر روزی ابزار آمار یا هر
        کوکی غیرضروری افزوده شود، ابتدا این صفحه به‌روزرسانی و پیش از ساخت آن از شما اجازه گرفته می‌شود.
      </p>
    ),
  },
  {
    id: 'control',
    title: 'کنترل در دست شماست',
    body: (
      <p>
        می‌توانید کوکی‌ها و حافظهٔ سایت را از تنظیمات مرورگر خود پاک کنید؛ در این صورت تنها از حساب خود خارج می‌شوید و انتخاب‌هایتان فراموش می‌شود. اطلاعات ثبت‌شده در حساب شما در
        جای دیگری نگه‌داری می‌شود و در <Link href="/privacy">حریم خصوصی</Link> توضیح داده شده است.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return <LegalDoc kind="cookies" updated={LEGAL_UPDATED.fa} sections={SECTIONS} />;
}
