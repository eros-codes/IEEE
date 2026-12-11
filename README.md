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
npm run test:backend     # تست‌های API
npm run test:ui          # تست‌های مرورگر (SETUP.md، بخش ۸)
```

برای نصب پکیج توی یه بخش، `-w` بزن: `npm install dayjs -w frontend`.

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
npm run dev:backend
```

## امنیت

گزارش کامل بررسی امنیتی، مشکلاتی که پیدا و رفع شدن، و کارهایی که روی سرور باید انجام بشه: **[SECURITY.md](SECURITY.md)**.

```bash
npm run security:audit -w backend     # پکیج‌های آسیب‌پذیر
npm run security:secrets -w backend   # سکرت لورفته در کل تاریخچهٔ گیت
```

## دیتابیس

- آخرین نسخهٔ کامل اسکیما: `database/ieee-site-v14.sql`. v15 همون v14 به‌اضافهٔ `backend/prisma/migrations/6_security_hardening` است: چند ستون برای تشخیص توکن دزدیده‌شده و سقف پیامک. این فایل برای مرجع و import توی ERD Studio است؛ دیتابیس واقعی رو با migrationها بساز.
- `database/security/`: اسکریپت نقش‌های محدود دیتابیس (`db-hardening.sql`) و تنظیمات امن خود PostgreSQL.
- migrationها توی `backend/prisma/migrations` هستن و `npm run db:migrate` همه‌شون رو به ترتیب اجرا می‌کنه.
