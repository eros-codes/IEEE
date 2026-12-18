# راه‌اندازی قدم‌به‌قدم

دو بخش داره:

- **الف) توسعه روی ویندوز:** PostgreSQL و Redis هر دو مستقیم روی خود ویندوز (بدون WSL و Laragon)
- **ب) سرور واقعی:** Ubuntu، با یک ابزار (`ops/ieee`) از نصب تا آنلاین شدن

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
- **`redis-cli` از هر جا:** `D:\Redis` رو یه بار به PATH کاربر اضافه کن و ترمینال رو دوباره باز کن:
  ```powershell
  [Environment]::SetEnvironmentVariable("Path", [Environment]::GetEnvironmentVariable("Path","User") + ";D:\Redis", "User")
  ```
- **بدون Redis هم می‌شه کار کرد:** `REDIS_URL` رو خالی بذار. کارهای پس‌زمینه داخل خود API اجرا می‌شن و rate-limit توی حافظه می‌مونه؛ برای توسعه کافیه.

### ۵. چک کردن تنظیمات

```powershell
npm run env:check -w backend
```

- **اگه درست باشه:** `✓ … valid for NODE_ENV=development` و چند هشدار معمولی برای حالت توسعه نشون می‌ده.
- **اگه مشکلی باشه:** دقیقاً اسم متغیر و ایرادش رو می‌گه، مثلاً «too short» یا «looks like a placeholder». خود مقدار هیچ‌وقت چاپ نمی‌شه.

### ۶. جدول‌ها و دادهٔ اولیه

```powershell
npm run db:migrate -w backend   # همهٔ migrationها به ترتیب (00 تا 26 → اسکیمای v35)
npm run db:seed -w backend      # استان/شهر، دانشکده/رشته، خوابگاه و… + مدیر ارشد
npm run db:content -w backend   # محتوای واقعی شاخه: رویدادها، خبرها و آلبوم‌ها، دوره‌ها، افتخارات، اعضای شورا، لینک‌های تلگرام و اینستاگرام، سؤال‌های پرتکرار
```

- **فقط دادهٔ واقعی:** سایت جز این دو دستور هیچ دادهٔ دیگه‌ای نمی‌گیره؛ نه کاربر ساختگی، نه رویداد یا خبر نمونه. هر دو رو می‌شه دوباره زد: چیزی که هست (یا بعداً توی پنل ادمین عوض شده) دست نمی‌خوره.
- **دادهٔ ساختگی فقط برای تست:** محتوای نمونه‌ای که تست‌های UI لازم دارن (کاربرهای `0990000000x`، دورهٔ پایتون، انتخابات نمونه و…) توی `e2e/fixtures/seed` هست و فقط روی دیتابیس جدای تست (`E2E_DATABASE_URL`) ریخته می‌شه.
- **پرداخت نمونه:** با `PAYMENT_DRIVER=mock` به‌جای زرین‌پال یه صفحهٔ «پرداخت موفق / انصراف» باز می‌شه.

#### از اول (دیتابیس خالی، برای تست)

API و سایت رو ببند، بعد (اسم دیتابیس همونیه که آخر `DATABASE_URL` نوشته):

```powershell
psql -U postgres -c "DROP DATABASE IF EXISTS ieee WITH (FORCE);" -c "CREATE DATABASE ieee;"
Remove-Item -Recurse -Force backend\uploads, backend\private -ErrorAction SilentlyContinue   # فایل‌های بی‌صاحب دیتابیس قبلی
redis-cli flushall                                    # فقط اگه REDIS_URL پره (بدون PATH: & "D:\Redis\redis-cli.exe" flushall)
npm run db:migrate -w backend
npm run db:seed -w backend
npm run db:content -w backend
```

مدیر ارشد همون `SEED_SUPER_ADMIN_PHONE` توی `backend\.env` هست؛ کد ورود توی ترمینال API چاپ می‌شه (`SMS_DRIVER=console`).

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

## ب) سرور واقعی

همهٔ کار سرور با یک ابزاره: **`ops/ieee`**. نصب، به‌روزرسانی، برگشت، دیتابیس، لاگ، پشتیبان و کد ورود همه یک دستورن. هر چیزی که این ابزار می‌سازه (کانفیگ nginx، سرویس‌های systemd، cron) از روی خود اسکریپت ساخته می‌شه؛ دستی عوضشون نکن، دوباره می‌نویسه.

سرور: **Ubuntu 24.04**، یک ماشین که همه‌چیز روشه (سایت، API، PostgreSQL، Redis، nginx). برای Docker پایین‌تر رو ببین.

### ۰. پیش از نصب

- **دامنه:** دو رکورد A به IP سرور: خود دامنه (سایت و پنل‌ها) و `api.` همون دامنه (درگاه پرداخت و دسترسی مستقیم به API). تا دامنهٔ اصلی آماده نشده، یه ساب‌دامین هم کار می‌کنه؛ بعداً با `ieee domain` عوضش می‌کنی.
- **دسترسی به گیت:** سرور باید ریپو رو clone کنه. برای ریپوی خصوصی یه **Deploy key** (فقط خواندنی) بساز: روی سرور `ssh-keygen -t ed25519`، کلید عمومی رو در GitHub → Settings → Deploy keys بذار.

### ۱. نصب (یک بار)

```bash
sudo git clone git@github.com:eros-codes/IEEE.git /srv/ieee-repo
cd /srv/ieee-repo
sudo bash ops/ieee install --domain test.example.ir --admin-phone 09121234567 --email you@example.ir
```

این یک دستور، به ترتیب:

1. **پکیج‌ها:** PostgreSQL، Redis، nginx، certbot، ffmpeg (ویدیوی HLS)، Node 22.
2. **کاربر `ieee` و پوشه‌ها** (جدول «جای فایل‌ها» پایین).
3. **فایروال:** فقط پورت SSH (خودش پیدا می‌کنه، اول بازش می‌کنه که قفل نشی)، ۸۰ و ۴۴۳. با `--no-firewall` دست نمی‌خوره.
4. **Redis و PostgreSQL** فقط روی `127.0.0.1`؛ Redis با `noeviction` (صف‌ها نباید پاک بشن).
5. **دیتابیس `ieee_site` با دو نقش:** `ieee_owner` (فقط migration) و `ieee_app` (خود API). رمزها تصادفی ساخته می‌شن، فقط در `/etc/ieee/db.env` می‌مونن و هیچ‌جا چاپ نمی‌شن.
6. **تنظیمات:** `/etc/ieee/api.env` با سکرت‌های تازه و آدرس‌های دامنه، و `/etc/ieee/web.env` برای سایت.
7. **گواهی HTTPS** از Let's Encrypt برای هر دو دامنه (تمدیدش خودکاره). اگه DNS هنوز به سرور نرسیده، می‌گه و متوقف می‌شه؛ چند دقیقه بعد همون دستور رو دوباره بزن.
8. **بیلد** در یه پوشهٔ release، **migration**، **`db:seed`** (مدیر ارشد از `--admin-phone`) و **`db:content`** (محتوای واقعی؛ با `--no-content` نه).
9. **سرویس‌ها** (`ieee-api`، `ieee-web`)، **nginx** (هدرهای امنیتی، سقف آپلود، rate limit صفحه‌ها)، و **پشتیبان شبانه** (cron، ساعت ۳:۳۰).

دوباره زدن `install` امنه: هر چیزی که هست (رمزها، تنظیمات، دیتابیس، گواهی) دست نمی‌خوره و فقط چیزهای جاافتاده رو کامل می‌کنه.

**پیش‌فرض `--stage staging` است** (بخش ۲). اگه پیامک و زرین‌پال از قبل آماده‌ست: `--stage production`، و قبل از بالا اومدن API تنظیماتشون رو بده (`sudo ieee env edit`).

### ۲. staging: نسخهٔ آزمایشی تیم

پیامک و زرین‌پال تا سایت آنلاین نشه گرفته نمی‌شن، ولی production عمداً بدون اون‌ها بالا نمیاد. `APP_STAGE=staging` همون production کامله (HTTPS اجباری، کوکی امن، نقش‌های محدود دیتابیس، ویدیوی رمزدار، Swagger خاموش، لاگ JSON) با سه استثنا:

| چی | staging | production |
|---|---|---|
| پیامک | `console`: کد فقط توی لاگ سرور، با **`sudo ieee otp`** | ملی‌پیامک یا SMS.ir |
| ایمیل | `console` (همون `ieee otp` نشونش می‌ده) | SMTP |
| پرداخت | `mock` (صفحهٔ «پرداخت موفق/انصراف»، بدون پول) یا `zarinpal_sandbox` | `zarinpal` |
| سایت | نوار نارنجی «نسخهٔ آزمایشی» بالای همهٔ صفحه‌ها، `robots.txt` همه‌چیز رو می‌بنده، هدر `X-Robots-Tag: noindex` | عادی |

- **ورود:** شماره رو توی سایت بزن، بعد روی سرور `sudo ieee otp` (یا `sudo ieee otp 09121234567`) کد رو نشون می‌ده. همین برای بچه‌های تیم.
- **کسی از بیرون نمی‌تونه وارد بشه:** کد به هیچ گوشی‌ای نمی‌ره، پس بدون دسترسی به سرور لاگین ممکن نیست.

**رفتن به production** (وقتی پیامک و درگاه آماده شد):

```bash
sudo ieee env set SMS_DRIVER            # smsir یا melipayamak (مقدار پرسیده می‌شه، توی history نمی‌ره)
sudo ieee env set SMSIR_API_KEY         # و SMSIR_OTP_TEMPLATE_ID (یا MELIPAYAMAK_API_KEY و MELIPAYAMAK_OTP_BODY_ID)
sudo ieee env set PAYMENT_DRIVER        # zarinpal
sudo ieee env set ZARINPAL_MERCHANT_ID
sudo ieee env edit                      # MAIL_DRIVER=smtp و SMTP_HOST/PORT/USER/PASS/MAIL_FROM
sudo ieee reset-data                    # دادهٔ آزمایشی (پرداخت‌های تقلبی، کاربرهای تست) پاک، seed و content از نو
sudo ieee stage production              # تا وقتی پیامک/ایمیل/درگاه آزمایشی‌ان، قبول نمی‌کنه
```

`stage` سایت رو دوباره می‌سازه (نوار و noindex برداشته می‌شن) و nginx رو به‌روز می‌کنه. `reset-data` فقط در staging کار می‌کنه و قبلش پشتیبان می‌گیره.

### ۳. کارهای روزمره

| دستور | کار |
|---|---|
| `sudo ieee status` | سرویس‌ها، سلامت API، سایت، دیسک، آخرین پشتیبان، انقضای گواهی، releaseها |
| `sudo ieee otp [شماره]` | کدهای ورود و ایمیل‌های ۲ ساعت اخیر (staging) |
| `sudo ieee logs api` / `web` / `nginx` | دنبال کردن لاگ‌ها |
| `sudo ieee logs errors -1d` | فقط خطاهای یک روز اخیر |
| `sudo ieee restart [api\|web]` | ری‌استارت، با صبر تا جواب بده |
| `sudo ieee update` | نسخهٔ جدید (بخش ۴) |
| `sudo ieee rollback` | برگشت به release قبلی |
| `sudo ieee db` | psql با نقش برنامه؛ `--owner` برای کار با اسکیما، `--super` با postgres |
| `sudo ieee db --url` | رشتهٔ اتصال برای تونل SSH (pgAdmin / DBeaver از کامپیوتر خودت) |
| `sudo ieee backup` / `backups` / `restore <پوشه>` | پشتیبان دستی، فهرست، بازیابی |
| `sudo ieee run db:content` | هر اسکریپت npm بک‌اند روی release در حال اجرا (`db:seed`، `files:gc`…) |
| `sudo ieee env check` / `edit` / `set KEY` / `get KEY` / `web` | تنظیمات |
| `sudo ieee domain example.ir` | رفتن به دامنهٔ دیگه: گواهی، nginx، تنظیمات، بیلد دوباره |
| `sudo ieee nginx` | نوشتن دوبارهٔ کانفیگ nginx |
| `sudo ieee reset-data` | (staging) دیتابیس خالی + seed + content |

**دیتابیس از کامپیوتر خودت:** پورت ۵۴۳۲ عمداً بسته‌ست. تونل بزن و به `localhost:5433` وصل شو:

```bash
ssh -L 5433:127.0.0.1:5432 you@server
```

### ۴. نسخهٔ جدید

```bash
sudo ieee update                  # git pull، یا: --ref v1.2.0 / --ref <commit>
```

به ترتیب: `git pull` → release تازه در پوشهٔ جدا (`npm ci` و هر دو بیلد؛ سایت فعلی دست نمی‌خوره) → **پشتیبان** → migration با `ieee_owner` و دسترسی‌های جدول‌های تازه → جابه‌جایی `current` و ری‌استارت → چک سلامت. اگه نسخهٔ جدید جواب نده، **خودش به release قبلی برمی‌گرده**.

- اگه بیلد بشکنه، هیچ چیز سایت در حال اجرا عوض نمی‌شه.
- migrationها فقط رو به جلو هستن؛ برگشت کد، دیتابیس رو برنمی‌گردونه. برای اون، پشتیبانی که `update` همون لحظه گرفته رو با `sudo ieee restore` برگردون.
- سه release آخر نگه داشته می‌شن.

### ۵. جای فایل‌ها

| مسیر | چی |
|---|---|
| `/srv/ieee-repo` | clone گیت (همون‌جا که `install` رو زدی؛ `update` از همین pull می‌کنه) |
| `/srv/ieee/releases/<زمان>/` | هر نسخه: کد، `node_modules`، بیلدها |
| `/srv/ieee/current` | لینک به release در حال اجرا |
| `/srv/ieee/shared/uploads`، `shared/private` | فایل‌های آپلودی و خصوصی (ویدیوها)؛ بین releaseها مشترک |
| `/etc/ieee/ieee.conf` | دامنه‌ها و مسیر ریپو |
| `/etc/ieee/db.env` | رمزهای دیتابیس (فقط root) |
| `/etc/ieee/api.env`، `web.env` | تنظیمات API و سایت (`root:ieee`، 640) |
| `/var/backups/ieee/` | پشتیبان‌های شبانه، ۱۴ روز. لاگش: `sudo ieee logs backup` |

**`PII_KEY` رو بیرون از سرور هم نگه دار** (`sudo ieee env get PII_KEY` → password manager). کد ملی و شبا با این کلید رمز شدن و پشتیبان‌ها عمداً شاملش نیستن؛ بدون اون، این ستون‌ها با هیچ پشتیبانی برنمی‌گردن. پشتیبان‌ها رو هم با `rsync`/`rclone` به یه جای دیگه کپی کن: پشتیبانی که روی همون دیسکه، با خراب شدن دیسک از بین می‌ره.

### ۶. پیش از اعلام عمومی (چک‌لیست)

- [ ] `sudo ieee status`: همه `active`، `api health` → `{"ok":true…}`، سایت `200`.
- [ ] `sudo ieee env check` بدون خطا و بدون هشدار staging.
- [ ] `curl -I http://api.<دامنه>/api/health` → `301` به https.
- [ ] `curl -I https://<دامنه>/` → هدرهای `Strict-Transport-Security`، `Content-Security-Policy`، `X-Frame-Options: DENY`؛ و در production **بدون** `X-Robots-Tag`.
- [ ] `https://api.<دامنه>/api/docs` → `404` (Swagger خاموشه).
- [ ] `sudo ss -tlnp` → فقط nginx روی ۸۰ و ۴۴۳؛ Node، Postgres و Redis فقط روی `127.0.0.1`.
- [ ] یه دور کامل با پول و پیامک واقعی: ثبت‌نام، پرداخت حق عضویت، بازپرداخت از پنل، ثبت‌نام رویداد، صدور کارت و اسکن QRش.
- [ ] دامنهٔ کارت‌ها: `/admin/cards` → «تنظیمات کارت». **تا دامنهٔ نهایی قطعی نشده، کارت چاپ نکن**؛ QR کارت چاپ‌شده عوض نمی‌شه.
- [ ] `SECURITY_ALERT_EMAIL` تنظیم شده؛ یه بار ۸ رمز اشتباه بزن و ببین ایمیل هشدار میاد.
- [ ] یه بار پشتیبان رو روی دیتابیس جدا بازیابی کن (OPERATIONS.md، بخش ۳)، و یه کپی بیرون از سرور هست.
- [ ] تنظیمات بخش «۷-ب» پر شده (پنل ← تنظیمات ← «معرفی انجمن» و «شبکه‌های اجتماعی»).
- [ ] `https://<دامنه>/robots.txt`، `/sitemap.xml`، `/llms.txt` و `/news/feed.xml` باز می‌شن و آدرس‌هاشون با دامنهٔ واقعیه.
- [ ] **Google Search Console** و **Bing Webmaster Tools**: روش «HTML tag»، کد رو با `sudo ieee env web` در `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `NEXT_PUBLIC_BING_SITE_VERIFICATION` بذار، `sudo ieee update --no-pull`، بعد تأیید و ثبت `sitemap.xml`.
- [ ] صفحهٔ اصلی، یه دوره و یه رویداد در [Rich Results Test](https://search.google.com/test/rich-results): Organization، Course/Event و Breadcrumb بدون خطا.
- [ ] اگه جلوی سایت CDN یا ضدربات (مثلاً آروان) هست، Googlebot، Bingbot، GPTBot، OAI-SearchBot، ClaudeBot و PerplexityBot مسدود نشن.
- [ ] هر ماه `sudo ieee run security:audit`.

### ۷. فایل‌های آپلودی روی فضای ابری (اختیاری)

با `STORAGE_DRIVER=s3` و `S3_*` (آروان) عکس‌ها و ویدیوها روی bucket می‌رن. CSP سایت (`/etc/nginx/ieee-site-headers.conf`، از روی `ops/ieee`) از قبل `*.arvanstorage.ir` و `*.arvanvod.ir` رو اجازه داده. روی bucket یه قانون CORS بذار که `GET` و `HEAD` از `https://<دامنه>` رو قبول کنه، وگرنه hls.js تکه‌های ویدیو رو نمی‌تونه بخونه. با s3، پشتیبان شبانه فقط دیتابیس و `private` رو داره؛ bucket رو با ابزار خود آروان پشتیبان بگیر.

### Docker (جایگزین)

`backend/Dockerfile`، `frontend/Dockerfile` و `deploy/docker-compose.prod.yml`: نقش‌های محدود دیتابیس، migration با `scripts/migrate.js` قبل از API، Postgres و Redis فقط روی شبکهٔ داخلی. nginx و HTTPS روی خود سرور می‌مونن (همون کانفیگی که `ops/ieee` می‌سازه، با `proxy_pass` به پورت‌های ۳۰۰۰ و ۳۰۰۱). `ops/ieee` برای مسیر systemd است؛ مسیر اصلی و آزموده همونه.
