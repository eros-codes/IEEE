# سایت شاخهٔ دانشجویی IEEE دانشگاه تبریز

| پوشه | چیه | پورت توسعه |
|---|---|---|
| `backend/` | API با NestJS، Prisma و PostgreSQL | 3000 |
| `frontend/` | سایت (Next.js): صفحه‌های عمومی، پنل کاربری، پنل مدرس (`/teach`) و پنل مدیریت (`/admin`) | 3001 |
| `e2e/` | تست‌های مرورگر (Playwright) برای کل سایت؛ دیتابیس و پورت‌های خودشون رو دارن | 3100 / 3101 |

یه ریپو با **npm workspaces**: یه `npm install` توی ریشه، همهٔ بخش‌ها رو نصب می‌کنه.

```bash
npm install
npm run dev:backend      # هر کدوم توی یه ترمینال
npm run dev:frontend
npm run build            # بیلد بک‌اند و سایت
npm run test:unit        # تست‌های واحد (بدون دیتابیس، چند ثانیه)
npm run test:backend     # تست‌های API (هر فایل تست دیتابیس خودش رو داره)
npm run test:ui          # تست‌های مرورگر (SETUP.md، بخش ۸)
npm run lint             # ESLint، بدون warning
npm run format           # Prettier
npm run typecheck
npm run api:contract     # بعد از تغییر DTO/route/پاسخ: قرارداد API و تایپ‌های فرانت (درخواست و پاسخ) رو دوباره بساز
```

قبل از commit راهنمای **[CONTRIBUTING.md](CONTRIBUTING.md)** رو ببین؛ CI (`.github/workflows/ci.yml`) همهٔ این‌ها رو برای هر pull request اجرا می‌کنه. تغییرات نسخه‌ها: **[CHANGELOG.md](CHANGELOG.md)**. نگه‌داری روی سرور (لاگ، سلامت، پشتیبان، مانیتورینگ): **[OPERATIONS.md](OPERATIONS.md)**.

برای نصب پکیج توی یه بخش، `-w` بزن: `npm install dayjs -w frontend`.

**دوزبانه:** صفحهٔ اصلی، خبرها، رویدادها، دربارهٔ ما، همکاری، افتخارات، گالری، سخنران‌ها و استعلام گواهی نسخهٔ انگلیسی هم دارن (`/en/...`). هر خبر، رویداد، آلبوم یا سخنران فقط وقتی تو نسخهٔ انگلیسی نشون داده می‌شه که فیلدهای انگلیسیش تو پنل پر شده باشه. دکمهٔ «EN / فا» تو هدر به همون صفحه به زبان دیگه می‌ره. ثبت‌نام، پرداخت و پنل‌ها فقط فارسی‌ان.

سایت در حالت توسعه `/api` و `/files` رو به بک‌اند (`localhost:3000`) پروکسی می‌کنه، پس کوکی‌های ورود بدون دردسر CORS کار می‌کنن. روی سرور هم nginx همین کار رو می‌کنه. پنل مدیریت و پنل مدرس بخشی از خود سایتن و همون ورود رو دارن؛ هر کس فقط بخش‌هایی رو می‌بینه که نقشش اجازه می‌ده.

## راه‌اندازی

راهنمای کامل و قدم‌به‌قدم (ویندوز با PostgreSQL نصب‌شده و Redis لاراگون، و سرور واقعی با nginx و HTTPS): **[SETUP.md](SETUP.md)**.

خلاصهٔ توسعه:

```powershell
npm install
psql -U postgres -h localhost -c "CREATE DATABASE ieee"
npm run env:init -w backend      # بعد DATABASE_URL و REDIS_URL رو توی backend\.env درست کن
npm run env:check -w backend
npm run db:migrate -w backend
npm run db:seed -w backend
npm run db:content -w backend    # خبرها، آلبوم‌ها و افتخارات واقعی شاخه (دوباره زدنش امنه)
npm run dev:backend
```

## امنیت

گزارش کامل بررسی امنیتی، مشکلاتی که پیدا و رفع شدن، و کارهایی که روی سرور باید انجام بشه: **[SECURITY.md](SECURITY.md)**.

```bash
npm run security:audit -w backend     # پکیج‌های آسیب‌پذیر
npm run security:secrets -w backend   # سکرت لورفته در کل تاریخچهٔ گیت
```

## دیتابیس

- **اسکیمای دیتابیس همون migrationهاست** (`backend/prisma/migrations`) و `schema.prisma` نسخهٔ خوانای اون. برای یه فایل SQL کامل (مثلاً برای ERD Studio): `npm run db:schema -w backend` که اسکیمای فعلی رو از خود migrationها می‌سازه.
- `database/security/`: اسکریپت نقش‌های محدود دیتابیس (`db-hardening.sql`) و تنظیمات امن خود PostgreSQL.
- migrationها توی `backend/prisma/migrations` هستن و `npm run db:migrate` همه‌شون رو به ترتیب اجرا می‌کنه. آخرینش `27_security_retention` است: پاک شدن سوابق امنیتی بعد از شش ماه؛ قبلش `26_member_cards`: کارت‌های عضویت چاپی (عکس، صدور، سریال، QR، باطل کردن)، `25_member_tiers`: سطح اعضا (آبی، نقره‌ای، طلایی) با تاریخچه و تخفیف هر سطح (و `24_faqs`: سؤال‌های پرتکرار صفحه‌ها، `23_persian_letters`: تبدیل ي/ك عربی به ی/ک فارسی، `22_playback_blocks`: بستن دسترسی ویدیوی یک حساب، `21_hls_assets`: ویدیوی درس‌ها به‌صورت HLS رمزدار، و `20_playback_sessions`: جلسه‌های پخش). اسم پوشه‌ها دو رقمیه (بعدی `28_`)؛ همیشه با `npm run db:migrate` اجراشون کن (توضیح در `backend/README.md`).
- `npm run db:drift -w backend`: چک می‌کنه `schema.prisma` دقیقاً همون چیزیه که migrationها می‌سازن (CI هم اجراش می‌کنه).
- پشتیبان و بازیابی: `sudo ieee backup` / `restore` روی سرور (`ops/backup.sh` و `ops/restore.sh`؛ OPERATIONS.md، بخش ۳). **`PII_KEY` رو جدا از پشتیبان نگه دارید.**

## استقرار

- **یک دستور:** `sudo bash ops/ieee install --domain <دامنه> --admin-phone <موبایل>` روی Ubuntu 24.04: پکیج‌ها، فایروال، دیتابیس و نقش‌ها، تنظیمات با سکرت‌های تازه، HTTPS، بیلد، migration، داده، systemd، nginx و پشتیبان شبانه. بعدش `sudo ieee update`، `status`، `otp`، `db`، `logs`… ([SETUP.md](SETUP.md)، بخش «ب»؛ `sudo ieee help`).
- **staging:** نسخهٔ آزمایشی تیم پیش از گرفتن پیامک و درگاه (`APP_STAGE=staging`): همهٔ قواعد production، به‌جز پیامک/ایمیل کنسولی و پرداخت آزمایشی؛ نوار «نسخهٔ آزمایشی» و noindex.
- **Docker:** `backend/Dockerfile`، `frontend/Dockerfile` و `deploy/docker-compose.prod.yml` (نقش‌های محدود دیتابیس، migration قبل از API، Postgres و Redis فقط روی شبکهٔ داخلی). nginx و HTTPS همچنان روی خود سرور.
