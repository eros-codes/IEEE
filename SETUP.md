# راه‌اندازی قدم‌به‌قدم

دو بخش داره:

- **الف) توسعه روی ویندوز:** PostgreSQL و Redis هر دو مستقیم روی خود ویندوز (بدون WSL و Laragon)
- **ب) سرور واقعی:** لینوکس، nginx، HTTPS

دستورها رو توی **PowerShell** و از **ریشهٔ ریپو** (پوشه‌ای که `package.json` اصلی توشه) بزن، مگه اینکه جایی گفته شده باشه.

---

## الف) توسعه روی ویندوز

### ۰. پیش‌نیازها (یک بار)

| برنامه | نسخه | چک کردن |
|---|---|---|
| Node.js (LTS) | ۲۲ یا بالاتر | `node -v` |
| PostgreSQL | ۱۶ یا بالاتر (نصب‌کنندهٔ رسمی EDB) | `psql --version` |
| Redis برای ویندوز ([redis-windows](https://github.com/redis-windows/redis-windows/releases)، نسخهٔ `with-Service`) | ۷ یا ۸ | `D:\Redis\redis-cli.exe ping` → `PONG` |
| ffmpeg (فقط اگه بخوای ویدیوی دوره رو مثل پروداکشن به HLS رمزدار تبدیل کنی: `VOD_DRIVER=hls`) | ۶ یا بالاتر: `winget install Gyan.FFmpeg` و یه ترمینال تازه | `ffmpeg -version` |

- **رمز کاربر `postgres`:** موقع نصب PostgreSQL ازت می‌پرسه؛ یادداشتش کن.
- **اگه `psql` پیدا نشد:** پوشهٔ `C:\Program Files\PostgreSQL\16\bin` رو به PATH اضافه کن و PowerShell رو ببند و باز کن.

### ۱. نصب پکیج‌ها

```powershell
cd D:\projects\ieee-site        # هر جا که زیپ رو باز کردی
npm install
```

- این دستور هر دو بخش (backend و frontend) رو نصب می‌کنه و `prisma generate` رو هم خودش اجرا می‌کنه.
- اگه پیام `found 0 vulnerabilities` دیدی، یعنی همه‌چی درسته.

### ۲. ساختن دیتابیس

```powershell
psql -U postgres -h localhost -c "CREATE DATABASE ieee"
```

رمز `postgres` رو می‌پرسه. اگه با pgAdmin راحت‌تری، همون‌جا یه دیتابیس به اسم `ieee` بساز.

### ۳. فایل تنظیمات (`backend\.env`)

```powershell
npm run env:init -w backend
```

- این دستور `backend\.env` رو می‌سازه و پنج مقدار سرّی (`JWT_ACCESS_SECRET`، `JWT_SIGNUP_SECRET`، `OTP_SECRET`، `PII_KEY` و `FRONTEND_REVALIDATE_SECRET`) رو تصادفی پر می‌کنه.
- اگه فایل از قبل وجود داشته باشه، بهش دست نمی‌زنه.

بعد `backend\.env` رو با یه ویرایشگر باز کن و این‌ها رو درست کن:

```ini
DATABASE_URL=postgresql://postgres:رمزِ_postgres@localhost:5432/ieee
REDIS_URL=redis://127.0.0.1:6379
SEED_SUPER_ADMIN_PHONE=09xxxxxxxxx        # شمارهٔ خودت؛ با همین وارد پنل می‌شی
SEED_SUPER_ADMIN_EMAIL=you@example.com
```

- **کاراکتر خاص توی رمز:** اگه رمز `@`، `#`، `:` یا `/` داره، توی URL باید encode بشه (`@` → `%40`، `#` → `%23`).
- **از `PII_KEY` یه نسخه جای امن نگه دار** (مثلاً password manager). اگه گم بشه، کدهای ملی رمزشده دیگه باز نمی‌شن.
- **`FRONTEND_REVALIDATE_URL`:** توی توسعه خالی بمونه؛ Next در حالت dev اصلاً کش نمی‌کنه. فقط روی سرور لازمه (بخش ب).
- **اگه `backend\.env` رو قبلاً ساخته بودی** (قبل از Next.js)، این دو خط رو دستی عوض کن، وگرنه درخواست‌های سایت با `403 origin_blocked` رد می‌شن:
  ```ini
  APP_URL=http://localhost:3001
  CORS_ORIGINS=http://localhost:3001
  ```

### ۳-ب. فایل تنظیمات سایت (`frontend\.env.local`)

```powershell
copy frontend\.env.example frontend\.env.local
```

پیش‌فرض‌هاش برای توسعه درسته (`API_INTERNAL_URL=http://127.0.0.1:3000/api`). `REVALIDATE_SECRET` توی توسعه لازم نیست.

### ۴. Redis (سرویس ویندوز)

یک بار نصبش کن؛ از اون به بعد با روشن شدن ویندوز خودش بالا میاد.

1. فایل `Redis-<نسخه>-Windows-x64-msys2-with-Service.zip` رو از [صفحهٔ ریلیزها](https://github.com/redis-windows/redis-windows/releases) بگیر.
2. محتواش رو مستقیم توی `D:\Redis` باز کن، طوری که `redis-server.exe` مستقیم داخل همین پوشه باشه. توی مسیر فاصله یا حرف فارسی نباشه.
3. ته `D:\Redis\redis.conf` این خط رو اضافه کن (صف BullMQ نباید کلید پاک کنه):
   ```
   maxmemory-policy noeviction
   ```
4. یه cmd با دسترسی ادمین باز کن (`Win + R` → `cmd` → `Ctrl + Shift + Enter`) و بزن:
   ```
   mkdir D:\Redis\data
   D:\Redis\RedisService.exe install -c D:\Redis\redis.conf --dir D:\Redis\data --port 6379 --start-mode auto
   net start Redis
   D:\Redis\redis-cli.exe ping
   ```
   - جواب آخر باید `PONG` باشه.
   - پیام‌های `?????` موقع نصب، متن چینی خود برنامه‌ست که cmd نمی‌تونه نشون بده؛ خطا نیست.
   - اگه `net start` گفت «already been started»، یعنی خود نصب روشنش کرده.
- **خاموش و روشن کردن دستی:** `net stop Redis` / `net start Redis` (cmd ادمین)، یا `services.msc` → Redis.
- **بدون Redis هم می‌شه کار کرد:** `REDIS_URL` رو خالی بذار. کارهای پس‌زمینه داخل خود API اجرا می‌شن و rate-limit توی حافظه می‌مونه؛ برای توسعه کافیه.

### ۵. چک کردن تنظیمات

```powershell
npm run env:check -w backend
```

- **اگه درست باشه:** `✓ … valid for NODE_ENV=development` و چند هشدار معمولی برای حالت توسعه نشون می‌ده.
- **اگه مشکلی باشه:** دقیقاً اسم متغیر و ایرادش رو می‌گه، مثلاً «too short» یا «looks like a placeholder». خود مقدار هیچ‌وقت چاپ نمی‌شه.

### ۶. جدول‌ها و دادهٔ اولیه

```powershell
npm run db:migrate -w backend   # همهٔ migrationها به ترتیب (00 تا 24 → اسکیمای v33)
npm run db:seed -w backend      # استان/شهر، دانشکده/رشته، خوابگاه و… + مدیر ارشد
npm run db:content -w backend   # محتوای واقعی شاخه: رویدادها، خبرها و آلبوم‌ها، دوره‌ها، افتخارات، اعضای شورا، لینک‌های تلگرام و اینستاگرام، سؤال‌های پرتکرار
```

- **فقط دادهٔ واقعی:** سایت جز این دو دستور هیچ دادهٔ دیگه‌ای نمی‌گیره؛ نه کاربر ساختگی، نه رویداد یا خبر نمونه. هر دو رو می‌شه دوباره زد: چیزی که هست (یا بعداً توی پنل ادمین عوض شده) دست نمی‌خوره.
- **دادهٔ ساختگی فقط برای تست:** محتوای نمونه‌ای که تست‌های UI لازم دارن (کاربرهای `0990000000x`، دورهٔ پایتون، انتخابات نمونه و…) توی `e2e/fixtures/seed` هست و فقط روی دیتابیس جدای تست (`E2E_DATABASE_URL`) ریخته می‌شه.
- **پرداخت نمونه:** با `PAYMENT_DRIVER=mock` به‌جای زرین‌پال یه صفحهٔ «پرداخت موفق / انصراف» باز می‌شه.

### ۷. اجرا

```powershell
npm run dev:backend
```

- **چک سلامت:** http://localhost:3000/api/health باید `{"ok":true,...}` بده.
- **Swagger:** http://localhost:3000/api/docs (فقط در حالت توسعه؛ توی پروداکشن خاموشه).
- **کد ورود:** با `SMS_DRIVER=console` پیامکی فرستاده نمی‌شه و کد OTP توی همین ترمینال چاپ می‌شه.

**ورود از Swagger:**

1. `POST /api/auth/otp/request` با `{"phone":"09…"}`.
2. کد رو از ترمینال بردار و `POST /api/auth/otp/verify` بزن.
3. مقدار `csrfToken` جواب رو کپی کن. دکمهٔ **Authorize** رو بزن و توی خانهٔ `csrf` بذارش.
4. از این به بعد درخواست‌های POST/PUT/PATCH/DELETE هم کار می‌کنن.

**سایت** (توی یه ترمینال جدا، بعد از بالا اومدن بک‌اند):

```powershell
npm run dev:frontend   # سایت (Next.js): http://localhost:3001 — پنل مدیریت: /admin، پنل مدرس: /teach
```

- **پنل مدیریت** همون سایته، روی آدرس `/admin`. با شمارهٔ `SEED_SUPER_ADMIN_PHONE` وارد شو؛ بقیهٔ ادمین‌ها و مدرس‌ها رو از «کاربران و نقش‌ها ← دعوت‌نامه‌ها» دعوت کن.

- **سایت از همون آدرس ۳۰۰۱ به API وصل می‌شه:** Next درخواست‌های `/api/*` و `/files/*` رو به بک‌اند (۳۰۰۰) می‌فرسته. کوکی‌های ورود روی خود `localhost:3001` می‌شینن و CORS درگیر نمی‌شه.
- **تست ورود:** http://localhost:3001/login → شماره → کد رو از ترمینال بک‌اند بردار. شمارهٔ تازه مستقیم به ثبت‌نام چهارمرحله‌ای می‌ره.

### ۷-ب. تنظیماتی که صفحهٔ اصلی، فوتر و صفحه‌های شاخه می‌خونن

این‌ها رو از پنل، بخش «تنظیمات سایت» پر کن. هر کدوم خالی باشه، جاش توی سایت نشون داده نمی‌شه یا یه متن پیش‌فرض می‌گیره:

| کلید | کجا دیده می‌شه | نمونه |
|---|---|---|
| `site.founded_year` | هیرو («از ۱۳۸۸…») و آمار «سال تأسیس» | `1388` |
| `site.email` | فوتر (لینک ایمیل) | `ieee@tabrizu.ac.ir` |
| `site.address` | فوتر | `دانشکدهٔ مهندسی برق و کامپیوتر، بلوار ۲۹ بهمن، تبریز.` |
| `site.telegram`، `site.instagram`، `site.linkedin` | فوتر؛ فقط آدرس کامل `https://…` | `https://t.me/ieee_tabriz` |
| `home.stat_members` | آمار «عضو فعال» و نمایشگر برد هیرو | `800` |
| `home.stat_events` | آمار «رویداد برگزارشده» (خالی = تعداد رویدادهای گذشتهٔ سایت) | `120` |
| `home.stat_awards` | آمار «افتخار» (خالی = تعداد همهٔ افتخارها) | `25` |
| `site.office_hours` | صفحهٔ تماس و دربارهٔ ما («ساعت حضور») | `شنبه تا چهارشنبه، ۱۰ تا ۱۴` |
| `partnership.proposal_url` | دکمهٔ «دریافت پروپوزال (PDF)» صفحهٔ همکاری؛ آدرس کامل فایل | `https://…/proposal.pdf` |
| `partnership.stat_attendees`، `partnership.stat_followers` | آمار «شرکت‌کننده در سال» و «دنبال‌کنندهٔ کانال‌ها» صفحهٔ همکاری | `5000`، `12000` |

**صفحهٔ انگلیسی (`/en`):** برای `site.address` مقدار انگلیسی هم بنویس (فوتر انگلیسی اون رو نشون می‌ده). بقیهٔ این صفحه از فیلدهای انگلیسی خود محتوا ساخته می‌شه: رویداد، دوره، خبر، اعضای شورا، افتخار، شمارهٔ نشریه، قسمت پادکست، انتخابات، بنر و حامی. هر موردی که عنوان انگلیسی نداره روی `/en` نمیاد (صفحه هیچ‌وقت متن فارسی قاطی نمی‌کنه)، و بخشی که هیچ مورد انگلیسی نداره کلاً نشون داده نمی‌شه. بقیهٔ سایت فارسیه و لینک‌های `/en` به همون صفحه‌های فارسی می‌رن.

آمار عضو، رویداد و افتخار، روی صفحهٔ دربارهٔ ما و همکاری هم همین‌ها رو نشون می‌دن. پیام‌های فرم تماس و فرم همکاری توی «صندوق پیام‌ها»ی پنل میان (اگه `contact.notify_email` پر باشه، به اون ایمیل هم خبر داده می‌شه).

لینک‌های ستون «لینک‌های مفید» فوتر هم از بخش «لینک‌های مفید» پنل میان؛ تا وقتی خالیه، سایت دانشگاه و IEEE.org نشون داده می‌شه. صفحهٔ اصلی هر ۵ دقیقه و صفحهٔ رویدادها هر ۱۰ دقیقه یک بار بازسازی می‌شن، ولی هر تغییری از پنل، همون لحظه صفحه‌های مربوطش رو تازه می‌کنه.

### ۸. تست‌ها (اختیاری، ولی پیشنهادی)

دو دسته تست هست. هر دو دیتابیس خودشون رو **پاک و از نو می‌سازن**. اسم این دیتابیس‌ها از `backend\.env` خونده می‌شه:

```
TEST_DATABASE_URL=     ← خالی = همون کاربر و رمز DATABASE_URL با دیتابیس ieee_test
E2E_DATABASE_URL=      ← خالی = همون کاربر و رمز DATABASE_URL با دیتابیس ieee_e2e
```

پس اگه `DATABASE_URL` درسته، لازم نیست کاری بکنی. اسم دیتابیس تست باید `test` یا `e2e` داشته باشه، وگرنه تست‌ها اجرا نمی‌شن، تا دیتابیس اصلی هیچ‌وقت پاک نشه.

**تست‌های API (بک‌اند):**

```powershell
npm run test:backend
# با Redis:
$env:REDIS_URL="redis://127.0.0.1:6379"; npm run test:backend
```

باید ببینی `Tests: 155 passed, 155 total`.

**تست‌های مرورگر (کل سایت، پوشهٔ `e2e/`):** سناریوهای واقعی کاربر رو با Chromium اجرا می‌کنن: ثبت‌نام، رویداد و پرداخت، دوره و آزمون، پنل مدرس، همهٔ بخش‌های پنل مدیریت و امنیت حساب.

بار اول، مرورگر تست رو نصب کن (حدود ۱۵۰ مگابایت):

```powershell
npx playwright install chromium
```

اگه دانلود نشد (خطای `timed out`)، لازم نیست: تست‌ها با Edge ویندوز هم اجرا می‌شن:

```powershell
$env:E2E_BROWSER = 'msedge'
```

بعد هر بار:

```powershell
npm run test:ui
```

- **کارهایی که خودش می‌کنه:**
  - API و سایت رو بیلد می‌کنه. سایت توی `frontend\.next-e2e` بیلد می‌شه و به بیلد خودت دست نمی‌زنه.
  - دیتابیس `ieee_e2e` رو از نو می‌سازه.
  - هر دو رو روی پورت‌های جدا (`3100` و `3101`) بالا میاره.
  - همه رو به ترتیب اجرا می‌کنه و آخرش سرورها رو می‌بنده.
  - پس لازم نیست سرورهای توسعه‌ت رو خاموش کنی.
- **زمان:** حدود ۱۰ دقیقه. اگه کد عوض نشده، `$env:E2E_SKIP_BUILD="api,web"` بیلد رو رد می‌کنه.
- **تست‌های دلخواه:** فقط یه فایل: `npm run test:ui -- specs/04-events.spec.ts`. با پنجرهٔ مرورگر: `npm run test:headed -w e2e`.
- **وقتی تستی رد شد:** `npm run report -w e2e` گزارش رو با عکس و trace مرحله‌به‌مرحله باز می‌کنه. لاگ API و سایت هم توی `e2e\.run\` می‌مونه.
- **همهٔ تست‌ها با هم:** `npm test`، اول API و بعد مرورگر.

### مشکلات رایج

| پیام | علت و راه‌حل |
|---|---|
| `Invalid environment: - X: …` | متغیر X ایراد داره؛ `npm run env:check -w backend` جزئیات رو می‌گه |
| `password authentication failed` | رمز توی `DATABASE_URL` اشتباهه یا encode نشده |
| `ECONNREFUSED 127.0.0.1:6379` | سرویس Redis خاموشه؛ توی cmd ادمین `net start Redis`، یا `REDIS_URL` رو خالی بذار |
| `403 csrf_failed` | درخواست با کوکی فرستاده شده ولی بدون هدر `X-CSRF-Token`؛ `api.ts` فرانت این رو خودکار می‌فرسته |
| `403 origin_blocked` | آدرس سایت (`http://localhost:3001`) توی `CORS_ORIGINS` نیست |
| سایت: `ECONNREFUSED 127.0.0.1:3000` توی ترمینال Next | بک‌اند بالا نیست؛ اول `npm run dev:backend` |
| `429 account_locked` | ۸ بار رمز یا کد اشتباه؛ ۱۵ دقیقه صبر کن یا ادمین از `POST /api/admin/security/unlock` بازش کنه |
| ساعت رویدادها ۳ و نیم ساعت جابه‌جاست | بک‌اند اتصال دیتابیس رو همیشه روی UTC می‌ذاره (`src/prisma/adapter.ts`)، پس با هر time zone سرور درست ذخیره می‌شه. دادهٔ دموی قدیمی‌ای که قبل از این اصلاح روی Postgres با time zone تهران ساخته شده ۳٫۵ ساعت زودتر نشون داده می‌شه؛ از پنل اصلاحش کن یا دیتابیس رو از نو بساز |

---

## ب) سرور واقعی (پروداکشن)

نمونه برای Ubuntu 24.04 (PostgreSQL 16 توی مخزن خودشه؛ روی 22.04 اول مخزن رسمی PGDG رو اضافه کن). فرض: API روی `api.ieee-tabriz.ir` و سایت (همراه پنل مدیریت روی `/admin`) روی `ieee-tabriz.ir`.
دامنه‌ها رو با دامنهٔ واقعی خودتون عوض کنید.

### ۱. نصب نرم‌افزارها

```bash
sudo apt update && sudo apt install -y postgresql-16 redis-server nginx certbot python3-certbot-nginx ufw ffmpeg   # ffmpeg: ویدیوی دوره‌ها (HLS رمزدار)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
sudo adduser --system --group --home /srv/ieee ieee        # کاربر بدون دسترسی برای اجرای API
```

### ۲. فایروال: فقط SSH و وب

```bash
sudo ufw default deny incoming
sudo ufw allow 22/tcp && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw enable
```

- PostgreSQL (پورت ۵۴۳۲)، Redis (پورت ۶۳۷۹) و خود API (پورت ۳۰۰۰) همه فقط روی `127.0.0.1` گوش می‌دن.
- `main.ts` در حالت production خودش روی `127.0.0.1` بالا میاد.
- **Redis:** توی `/etc/redis/redis.conf` مطمئن شو `bind 127.0.0.1 ::1` و `protected-mode yes` هست.

### ۳. کد و بیلد

```bash
sudo -u ieee git clone <repo> /srv/ieee/app     # یا زیپ رو همین‌جا باز کن
cd /srv/ieee/app
sudo -u ieee npm ci
sudo -u ieee npm run build                       # backend + frontend
```

### ۴. دیتابیس با دو نقش جدا

```bash
sudo -u postgres createdb ieee_site
# جدول‌ها با کاربر postgres ساخته می‌شن
cd /srv/ieee/app/backend
sudo -u postgres env DATABASE_URL="postgresql:///ieee_site?host=/var/run/postgresql" npm run db:migrate
# دو نقش: ieee_owner (فقط migration) و ieee_app (برنامه). دو رمز طولانی تصادفی بساز:
OWNER_PW=$(openssl rand -base64 30 | tr -d '/+='); APP_PW=$(openssl rand -base64 30 | tr -d '/+=')
sudo -u postgres psql -v db=ieee_site -v owner_pw="$OWNER_PW" -v app_pw="$APP_PW" -f /srv/ieee/app/database/security/db-hardening.sql
echo "app: $APP_PW   owner: $OWNER_PW"    # جایی امن یادداشت کن
```

- **نتیجهٔ آخر اسکریپت:** یه جدول کوچیک چاپ می‌کنه. `audit_logs`، `security_events` و `election_votes` برای `ieee_app` باید فقط `INSERT, SELECT` داشته باشن.
- **تنظیمات خود سرور Postgres:** `listen_addresses`، `scram-sha-256` و `pg_hba` رو مطابق `database/security/postgresql-hardening.md` انجام بده.

### ۵. تنظیمات پروداکشن

```bash
cd /srv/ieee/app/backend
sudo -u ieee npm run env:init -- --prod     # .env.production با سکرت‌های تازه
sudo -u ieee mv .env.production .env && sudo chmod 600 .env
sudo -u ieee nano .env
```

این‌ها رو پر کن:

| متغیر | مقدار |
|---|---|
| `DATABASE_URL` | `postgresql://ieee_app:<APP_PW>@localhost:5432/ieee_site` |
| `SMS_DRIVER` + کلیدهاش | `smsir` (`SMSIR_API_KEY`، `SMSIR_OTP_TEMPLATE_ID`) یا `melipayamak` |
| `MAIL_DRIVER=smtp` + `SMTP_*` | سرور ایمیل |
| `PAYMENT_DRIVER=zarinpal` + `ZARINPAL_MERCHANT_ID` | مرچنت واقعی |
| `STORAGE_DRIVER` | `s3` با `S3_*` (آروان)، یا `local` |
| `VOD_DRIVER` | در پروداکشن خودش `hls` است: ویدیوی هر درس بعد از آپلود اینجا با ffmpeg به HLS رمزدار (۳۶۰/۷۲۰/۱۰۸۰) تبدیل می‌شه. `local` (خود MP4) در پروداکشن قبول نمی‌شه. ویدیوهای MP4 قبلی بعد از اولین اجرا خودکار تبدیل می‌شن و تا تموم شدن تبدیل، همون MP4 پخش می‌شه |
| `SECURITY_ALERT_EMAIL` | ایمیلی که هشدار قفل‌شدن حساب‌ها رو می‌گیره |
| `ADMIN_ALLOWED_IPS` | اختیاری: IP یا CIDR دفتر یا VPN شاخه. پنل مدرس هم از مسیرهای `/api/admin` استفاده می‌کنه، پس با این تنظیم مدرس‌ها هم فقط از همین شبکه‌ها می‌تونن کار کنن |
| `SEED_SUPER_ADMIN_PHONE` | شمارهٔ مدیر ارشد |
| `FRONTEND_REVALIDATE_URL` | `env:init --prod` خودش `http://127.0.0.1:3001/api/revalidate` می‌ذاره (سایت Next روی همین سرور). `FRONTEND_REVALIDATE_SECRET` رو عیناً توی `.env` سایت به اسم `REVALIDATE_SECRET` بذار. این مقدار سرور سایت رو هم به API معرفی می‌کنه تا درخواست‌های رندر صفحه‌ها به ازای IP شمرده نشن؛ اگه دو طرف یکی نباشن، زیر بار صفحه‌ها خطای ۴۲۹ می‌دن |

بعد چک کن و دادهٔ اولیه رو بریز:

```bash
sudo -u ieee npm run env:check          # باید ✓ بده؛ برنامه با تنظیمات ناامن اصلاً بالا نمیاد
sudo -u ieee npm run db:seed
```

### ۶. سرویس systemd

`/etc/systemd/system/ieee-api.service`:

```ini
[Unit]
Description=IEEE Tabriz API
After=network.target postgresql.service redis-server.service

[Service]
User=ieee
Group=ieee
WorkingDirectory=/srv/ieee/app/backend
Environment=NODE_ENV=production
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=3
# محدودیت‌های امنیتی: فقط پوشه‌های آپلود نوشتنی‌اند
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/srv/ieee/app/backend/uploads /srv/ieee/app/backend/private
CapabilityBoundingSet=
LockPersonality=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo -u ieee mkdir -p /srv/ieee/app/backend/uploads /srv/ieee/app/backend/private
sudo systemctl daemon-reload && sudo systemctl enable --now ieee-api
curl -H 'X-Forwarded-Proto: https' http://127.0.0.1:3000/api/health     # {"ok":true,...}
journalctl -u ieee-api -f                                                # لاگ‌ها
```

**سایت (Next.js):** اول تنظیماتش:

```bash
cd /srv/ieee/app/frontend
sudo -u ieee cp .env.example .env.production.local && sudo chmod 600 .env.production.local
sudo -u ieee nano .env.production.local
```

```ini
API_INTERNAL_URL=http://127.0.0.1:3000/api
NEXT_PUBLIC_SITE_URL=https://ieee-tabriz.ir
REVALIDATE_SECRET=<همون FRONTEND_REVALIDATE_SECRET از backend/.env>
```

`NEXT_PUBLIC_SITE_URL` موقع بیلد خونده می‌شه؛ بعد از عوض کردنش `npm run build -w frontend` بزن.

`/etc/systemd/system/ieee-web.service`:

```ini
[Unit]
Description=IEEE Tabriz site (Next.js)
After=network.target ieee-api.service

[Service]
User=ieee
Group=ieee
WorkingDirectory=/srv/ieee/app/frontend
Environment=NODE_ENV=production
ExecStart=/usr/bin/node /srv/ieee/app/node_modules/next/dist/bin/next start --port 3001 --hostname 127.0.0.1
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
# کش صفحه‌ها (ISR) اینجا نوشته می‌شه
ReadWritePaths=/srv/ieee/app/frontend/.next
CapabilityBoundingSet=
LockPersonality=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now ieee-web
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/login     # 200
```

### ۷. nginx + HTTPS

`/etc/nginx/sites-available/ieee`:

```nginx
# همهٔ http → https
server {
  listen 80;
  server_name ieee-tabriz.ir api.ieee-tabriz.ir;
  return 301 https://$host$request_uri;
}

# API
server {
  listen 443 ssl http2;
  server_name api.ieee-tabriz.ir;
  # (certbot خطوط ssl_certificate رو اضافه می‌کنه)
  server_tokens off;
  client_max_body_size 310m;          # بزرگ‌ترین آپلود عادی (پادکست و کلیپ گالری ۳۰۰MB)
  location /api/admin/lessons/ {      # ویدیوی دوره تا ۴GB
    client_max_body_size 4100m;
    proxy_request_buffering off;
    proxy_read_timeout 3600s;
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
  location / {
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
}

# سایت (Next.js) همراه پنل مدرس (/teach) و پنل مدیریت (/admin).
# /api و /files همین دامنه مستقیم به API می‌رن تا کوکی‌های ورود روی خود سایت بشینن.
server {
  listen 443 ssl http2;
  server_name ieee-tabriz.ir;
  server_tokens off;
  client_max_body_size 5m;            # عکس پروفایل و فرم‌های عمومی
  location /api/admin/lessons/ {      # ویدیوی دوره از پنل مدرس و مدیریت، تا ۴GB
    client_max_body_size 4100m;
    proxy_request_buffering off;
    proxy_read_timeout 3600s;
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
  location /api/admin/ {              # آپلودهای پنل: عکس، PDF نشریه، پادکست تا ۳۰۰MB
    client_max_body_size 310m;
    proxy_read_timeout 600s;
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
  location /files/ {
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/ieee-proxy.conf;
  }
  location /_next/static/ {           # فایل‌های بیلد، اسمشون هش داره
    proxy_pass http://127.0.0.1:3001;
    include /etc/nginx/ieee-proxy.conf;
    expires 1y;
    add_header Cache-Control "public, immutable";
  }
  location / {
    limit_req zone=ieee_pages burst=40 nodelay;   # ieee-limits.conf پایین
    proxy_pass http://127.0.0.1:3001;
    include /etc/nginx/ieee-proxy.conf;
  }
  include /etc/nginx/ieee-site-headers.conf;
}
```

`/etc/nginx/conf.d/ieee-limits.conf`:

```nginx
# سقف درخواست صفحه‌های سایت برای هر IP. سرور سایت (Next) درخواست‌هاش به API رو با کلید خودش می‌فرسته
# و API اون‌ها رو به ازای IP نمی‌شمره (وگرنه همهٔ بازدیدکننده‌ها یک سهمیه داشتن)؛ پس جلوی سیل درخواست صفحه،
# مثلاً ?q= تصادفی که کش رو دور می‌زنه، همین‌جا گرفته می‌شه. ۱۰ صفحه در ثانیه با جای ۴۰ تایی برای انفجار کوتاه.
limit_req_zone $binary_remote_addr zone=ieee_pages:10m rate=10r/s;
limit_req_status 429;
```

`/etc/nginx/ieee-proxy.conf`:

```nginx
proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;   # فقط IP واقعی؛ مقدار کاربر رو جلو نفرست
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Request-Id $request_id;       # همون شناسه در لاگ nginx و لاگ API (OPERATIONS.md)
```

`/etc/nginx/ieee-site-headers.conf` (سایت Next؛ اسکریپت‌های inline خود Next، مثل تم بدون پرش، به `'unsafe-inline'` نیاز دارن):

```nginx
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options DENY always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Permissions-Policy "camera=(self), microphone=(), geolocation=()" always;   # camera برای اسکن بلیت در پنل
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://api.ieee-tabriz.ir https://*.arvanstorage.ir; media-src 'self' blob: https://api.ieee-tabriz.ir https://*.arvanstorage.ir https://*.arvanvod.ir; font-src 'self'; connect-src 'self' https://*.arvanstorage.ir https://*.arvanvod.ir; worker-src 'self' blob:; frame-src https://www.aparat.com https://www.youtube-nocookie.com https://www.youtube.com https://*.arvanvod.ir; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://www.zarinpal.com https://sandbox.zarinpal.com" always;
```

پخش ویدیوی دوره‌ها به این‌ها نیاز داره (اگه یکی‌شون نباشه ویدیو سیاه می‌مونه و خطا فقط توی کنسول مرورگر دیده می‌شه):

- `media-src … https://*.arvanstorage.ir`: لینک امضاشدهٔ MP4 وقتی ویدیوها روی فضای ابری هستن (`STORAGE_DRIVER=s3`).
- `connect-src https://*.arvanstorage.ir`: تکه‌های رمزدار HLS خودمون (`VOD_DRIVER=hls`) وقتی فایل‌ها روی فضای ابری‌ان. روی bucket هم یه قانون CORS بذار که `GET` و `HEAD` از `https://ieee-tabriz.ir` رو قبول کنه، وگرنه hls.js تکه‌ها رو نمی‌تونه بخونه. تکه‌ها بدون کلید به درد نمی‌خورن، پس عمومی بودنشون (و CDN جلوشون) مشکلی نداره؛ کلید فقط از `/api` خود سایت و فقط به جلسهٔ پخش باز داده می‌شه.
- `connect-src https://*.arvanvod.ir` و `media-src blob:` و `worker-src blob:`: پخش HLS آروان. کتابخانهٔ `hls.js` تکه‌های ویدیو رو با fetch می‌گیره و توی یه worker پردازش می‌کنه (فقط مرورگرهایی که HLS رو خودشون پخش نمی‌کنن، یعنی غیر از سافاری).
- `frame-src https://*.arvanvod.ir`: وقتی آروان برای یه ویدیو لینک HLS نده و فقط پلیر خودش رو بده، همون پلیر توی صفحه باز می‌شه.

```bash
sudo ln -s /etc/nginx/sites-available/ieee /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ieee-tabriz.ir -d api.ieee-tabriz.ir
```

**کوکی‌ها و آدرس API:** سایت، پنل مدرس و پنل مدیریت همه روی `ieee-tabriz.ir` هستن و `/api` رو از همین دامنه صدا می‌زنن (nginx بالا). پس کوکی‌ها مال خود سایت‌ان و `COOKIE_DOMAIN` خالی می‌مونه؛ `CORS_ORIGINS` هم فقط `https://ieee-tabriz.ir` لازم داره. دامنهٔ `api.` فقط برای درگاه پرداخت، ابزارها و دسترسی مستقیم به API نگه داشته می‌شه.

### ۸. پیش از اعلام عمومی (چک‌لیست)

- [ ] `npm run env:check` بدون خطا. برنامه هم با تنظیمات ناامن (http، کوکی ناامن، درگاه mock، SMS کنسول، رمزهای تکراری یا نمونه، ورود با superuser دیتابیس) اصلاً بالا نمیاد.
- [ ] `curl -I http://api.ieee-tabriz.ir/api/health` → `301` به https.
- [ ] `curl -s https://ieee-tabriz.ir/api/health` → `{"ok":true,...}` (مسیر `/api` سایت به API می‌رسه) و `curl -s -X POST https://ieee-tabriz.ir/api/revalidate` → جواب API، نه Next (یعنی revalidate از بیرون در دسترس نیست).
- [ ] `curl -I https://api.ieee-tabriz.ir/api/health` → هدرهای `Strict-Transport-Security`، `Content-Security-Policy` و `X-Frame-Options: DENY`.
- [ ] `https://api.ieee-tabriz.ir/api/docs` → `404` (Swagger خاموشه).
- [ ] `sudo ss -tlnp` → فقط nginx روی ۸۰ و ۴۴۳؛ Node، Postgres و Redis فقط روی `127.0.0.1`.
- [ ] یه پرداخت واقعی کوچیک با زرین‌پال انجام بده و از پنل «بازگشت وجه» بزن.
- [ ] پشتیبان روزانهٔ دیتابیس (`pg_dump -Fc`) به جایی بیرون از سرور، و `PII_KEY` جدا از پشتیبان نگه‌داری بشه.
- [ ] `SECURITY_ALERT_EMAIL` تنظیم شده. یه بار ۸ رمز اشتباه بزن و ببین ایمیل هشدار میاد.
- [ ] هر ماه `npm run security:audit -w backend` بزن.
- [ ] تنظیمات جدول بخش «۷-ب» پر شده و روی دیتابیس پروداکشن جز `db:seed` و `db:content` چیزی اجرا نشده.
- [ ] بیلد سایت (`npm run build`) وقتی اجرا بشه که API بالاست؛ وگرنه صفحهٔ اصلی خالی ساخته می‌شه و تا ۵ دقیقه بعد خودش درست می‌شه.
- [ ] `https://ieee-tabriz.ir/robots.txt`، `/sitemap.xml`، `/llms.txt` و `/news/feed.xml` باز می‌شن و آدرس‌هاشون با دامنهٔ واقعیه (از `NEXT_PUBLIC_SITE_URL`).
- [ ] **Google Search Console** و **Bing Webmaster Tools**: سایت رو با روش «HTML tag» اضافه کن، کد رو توی `.env` سایت بذار (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` و `NEXT_PUBLIC_BING_SITE_VERIFICATION`)، سایت رو دوباره بیلد کن و دکمهٔ تأیید رو بزن. بعد `sitemap.xml` رو ثبت کن. Bing جواب‌های ChatGPT و Copilot رو هم تغذیه می‌کنه.
- [ ] صفحهٔ اصلی و یه دوره و یه رویداد رو توی [Rich Results Test](https://search.google.com/test/rich-results) بزن: باید Organization، Course/Event و Breadcrumb بدون خطا دیده بشن.
- [ ] پنل ← تنظیمات ← «معرفی انجمن» (معرفی کوتاه، استاد مشاور) و «شبکه‌های اجتماعی» (همراه صفحهٔ شاخه در IEEE) پر شده؛ موتورهای جستجو و دستیارهای هوش مصنوعی انجمن رو با همین‌ها معرفی می‌کنن.
- [ ] اگه جلوی سایت CDN یا فایروال (مثلاً ضدربات آروان) هست، خزنده‌های Googlebot، Bingbot، GPTBot، OAI-SearchBot، ClaudeBot و PerplexityBot رو مسدود نکنه (robots.txt اجازه داده؛ مسدود شدن در CDN یعنی دیده نشدن).

### به‌روزرسانی‌های بعدی

```bash
cd /srv/ieee/app && sudo -u ieee git pull && sudo -u ieee npm ci && sudo -u ieee npm run build
cd backend && sudo -u ieee env DATABASE_URL="postgresql://ieee_owner:<OWNER_PW>@localhost:5432/ieee_site" npm run db:migrate
sudo -u postgres psql -v db=ieee_site -v owner_pw="<OWNER_PW>" -v app_pw="<APP_PW>" -f /srv/ieee/app/database/security/db-hardening.sql   # دسترسی‌ها برای جدول‌های تازه
sudo systemctl restart ieee-api ieee-web
```
