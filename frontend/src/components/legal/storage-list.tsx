/**
 * Every cookie and browser-storage key the site uses, from the code: the three sign-in cookies the API sets
 * (backend auth/tokens.service.ts) and the keys the site writes (ThemeContext, home/Banner, news/ViewBeacon,
 * lib/signup-ticket). A new cookie or key, or any analytics, must be added here (and to /cookies) first.
 */
export const COOKIE_ROWS = (en: boolean): React.ReactNode[][] => [
  [<code key="n">access_token</code>, en ? 'Keeps you signed in (a short-lived sign-in token)' : 'نگه داشتن ورود شما (توکن کوتاه‌مدت ورود)', en ? '15 minutes' : '۱۵ دقیقه'],
  [
    <code key="n">refresh_token</code>,
    en ? 'Renews the sign-in token without asking for a new code; sent only to the sign-in address' : 'تمدید ورود بدون نیاز به کد دوباره؛ تنها به نشانی ورود ارسال می‌شود',
    en ? '30 days' : '۳۰ روز',
  ],
  [
    <code key="n">csrf_token</code>,
    en ? 'Protects your account from forged requests sent by other sites' : 'محافظت از حساب در برابر درخواست‌های جعلی از سایت‌های دیگر',
    en ? '30 days' : '۳۰ روز',
  ],
];

export const STORAGE_ROWS = (en: boolean): React.ReactNode[][] => [
  [
    <code key="n">ieee-theme</code>,
    en ? 'Remembers light or dark mode, if you chose one' : 'یادآوری تم روشن یا تیره، در صورت انتخاب',
    en ? 'Until you clear it' : 'تا زمان پاک کردن از مرورگر',
  ],
  [
    <code key="n">ieee-banner-closed</code>,
    en ? 'Remembers that you closed the home page banner' : 'یادآوری بستن بنر صفحهٔ اصلی',
    en ? 'Until you clear it' : 'تا زمان پاک کردن از مرورگر',
  ],
  [
    <code key="n">viewed:…</code>,
    en ? 'Counts a news view once per tab (with no record of who viewed it)' : 'شمارش بازدید هر خبر یک بار در هر زبانه (بدون ثبت هویت بیننده)',
    en ? 'Until the tab closes' : 'تا بستن زبانه',
  ],
  [
    <code key="n">ieee-signup-ticket</code>,
    en ? 'Carries your verified number from the code step to the sign-up form' : 'نگه داشتن شمارهٔ تأییدشده از مرحلهٔ کد تا فرم ثبت‌نام',
    en ? 'Until the tab closes' : 'تا بستن زبانه',
  ],
];
