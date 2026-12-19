import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDoc, LegalTable, type LegalSection } from '@/components/legal/LegalDoc';
import { COOKIE_ROWS, STORAGE_ROWS } from '@/components/legal/storage-list';
import { LEGAL_UPDATED } from '@/components/legal/dates';

export const metadata: Metadata = {
  title: 'کوکی‌ها',
  description: 'کوکی‌ها و حافظهٔ مرورگری که سایت انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز استفاده می‌کنه: فقط موارد لازم، بدون آمار و تبلیغات.',
  alternates: { canonical: '/cookies', languages: { fa: '/cookies', en: '/en/cookies', 'x-default': '/cookies' } },
};

const HEAD = ['نام', 'کاربرد', 'مدت'];

const SECTIONS: LegalSection[] = [
  {
    id: 'summary',
    title: 'خلاصه',
    body: (
      <p>
        سایت فقط کوکی‌ها و حافظهٔ مرورگری رو به کار می‌بره که برای کار کردن خود سایت لازمه: ورود به حساب، امنیت اون، و یادآوری چند انتخاب کوچیک شما. ابزار آمار بازدید (مثل گوگل
        آنالیتیکس)، تبلیغات، پیکسل یا ردیاب شخص ثالث نداریم و اطلاعات مرورتون رو با کسی به اشتراک نمی‌ذاریم.
      </p>
    ),
  },
  {
    id: 'cookies',
    title: 'کوکی‌ها',
    body: (
      <>
        <p>
          این سه کوکی فقط وقتی وارد حسابتون می‌شید ساخته می‌شن و با خروج از حساب پاک می‌شن. روی نشانی امن (HTTPS) پیشوند <code>__Host-</code> یا <code>__Secure-</code> می‌گیرن.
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
        <p>این موارد فقط در مرورگر خود شما می‌مونن و به سرور فرستاده نمی‌شن.</p>
        <LegalTable caption="حافظهٔ مرورگر" head={HEAD} rows={STORAGE_ROWS(false)} />
      </>
    ),
  },
  {
    id: 'third',
    title: 'سرویس‌های دیگه',
    body: (
      <p>
        صفحهٔ پرداخت زرین‌پال، و ویدیوهای آپارات در گالری (فقط وقتی پخششون رو بزنید)، از سایت خود اون سرویس‌ها بار می‌شن و ممکنه طبق سیاست خودشون کوکی بذارن. پیوندهای اشتراک‌گذاری،
        کانال‌های انجمن و «مسیریابی روی نقشه» تا روشون نزنید چیزی از اون سایت‌ها بار نمی‌کنن.
      </p>
    ),
  },
  {
    id: 'consent',
    title: 'چرا پیام «پذیرش کوکی» نداریم',
    body: (
      <p>
        همهٔ موارد بالا برای کاری لازمه که خودتون از سایت خواستید (ورود، امنیت، یا انتخابی که کردید)، پس اجازهٔ جداگانه نمی‌خوان. اگه روزی ابزار آمار یا هر کوکی غیرضروری اضافه بشه،
        اول این صفحه به‌روز می‌شه و پیش از ساختنش از شما اجازه گرفته می‌شه.
      </p>
    ),
  },
  {
    id: 'control',
    title: 'کنترل در دست شماست',
    body: (
      <p>
        می‌تونید کوکی‌ها و حافظهٔ سایت رو از تنظیمات مرورگرتون پاک کنید؛ فقط از حسابتون خارج می‌شید و انتخاب‌هاتون فراموش می‌شه. اطلاعاتی که در حسابتون ثبت شده جای دیگه‌ای نگه‌داری
        می‌شه و در <Link href="/privacy">حریم خصوصی</Link> توضیح داده شده.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return <LegalDoc kind="cookies" updated={LEGAL_UPDATED.fa} sections={SECTIONS} />;
}
