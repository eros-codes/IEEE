# بک‌اند سایت شاخهٔ دانشجویی IEEE دانشگاه تبریز

NestJS 11 · Prisma 7 · PostgreSQL 16 · TypeScript

## راه‌اندازی

از ریشهٔ ریپو (نه از داخل `backend`):

```bash
npm install                        # هر سه بخش؛ prisma generate خودکار اجرا می‌شه
npm run env:init -w backend        # backend/.env با سکرت‌ها و PII_KEY تصادفی؛ بعد DATABASE_URL رو درست کن
npm run env:check -w backend       # همون قوانینی که موقع بالا اومدن چک می‌شه
npm run db:migrate -w backend      # scripts/migrate.js → prisma migrate deploy (00_init … 27_security_retention → v36) + generate
npm run db:seed -w backend         # استان/شهر، دانشکده/رشته، خوابگاه، لینک‌ها + مدیر ارشد از SEED_SUPER_ADMIN_PHONE
npm run dev:backend                # http://localhost:3000/api   ·   Swagger: /api/docs
```

راهنمای قدم‌به‌قدم ویندوز و سرور: `SETUP.md` در ریشهٔ ریپو. گزارش امنیتی: `SECURITY.md`.

با `SMS_DRIVER=console` کد OTP توی لاگ سرور چاپ می‌شه.

## تست

تست‌ها e2e هستن و روی Postgres واقعی اجرا می‌شن. دیتابیس تست هر بار **پاک و از نو ساخته می‌شه**. این دیتابیس از `TEST_DATABASE_URL` توی `backend/.env` (یا متغیر محیطی) خونده می‌شه. اگه خالی باشه، همون کاربر و رمز `DATABASE_URL` با دیتابیس `ieee_test` استفاده می‌شه. اسم دیتابیس باید `test` یا `e2e` داشته باشه، وگرنه تست اجرا نمی‌شه.

```bash
npm run test:backend                                    # از ریشه
REDIS_URL=redis://127.0.0.1:6379 npm run test:backend   # همین تست‌ها با صف و rate-limit روی Redis
```

با نقش محدود دیتابیس (ثابت می‌کنه برنامه بدون دسترسی DDL و بدون حق تغییر لاگ‌ها کار می‌کنه):

```bash
TEST_DB_HARDEN=1 TEST_SUPER_URL=postgresql://postgres:رمز@localhost:5432/ieee_test \
TEST_DATABASE_URL=postgresql://ieee_app:<یک_رمز_تصادفی>@localhost:5432/ieee_test npm run test:backend
```

`test/security.e2e-spec.ts` همهٔ محافظت‌ها رو روی یه برنامه با تنظیمات شبیه پروداکشن تست می‌کنه (HTTPS، کوکی‌ها، CSRF، قفل حساب، …).

## ساختار

| پوشه | کار |
|---|---|
| `config/` | خوندن و اعتبارسنجی env با zod؛ اگه چیزی کم باشه برنامه بالا نمیاد |
| `prisma/` | `PrismaService` (adapter-pg) |
| `common/` | گارد سراسری، خطاها، DTOهای مشترک، اعتبارسنج‌های ایرانی (موبایل، کد ملی، کد پستی، ارقام فارسی) |
| `auth/` | OTP، ثبت‌نام، رمز عبور، نشست‌ها، تغییر ایمیل/موبایل |
| `rbac/` | نقش‌ها و دسترسی‌ها، دادن و گرفتن نقش |
| `invites/` | دعوت مدرس/کادر با لینک پیامکی |
| `users/` | پروفایل، اطلاعات تحصیلی، محل سکونت، آواتار، لیست کاربران در پنل |
| `reference/` | استان/شهر/دانشکده/رشته/گرایش/خوابگاه (عمومی + پنل) |
| `memberships/` | درخواست عضویت و بررسی |
| `settings/` | `site_settings` و لینک‌های مفید |
| `audit/` | ثبت لاگ کارهای ادمین‌ها |
| `notify/` | پیامک (ملی‌پیامک / SMS.ir / console) و ایمیل (SMTP / console) |
| `storage/` | آپلود روی S3 (آروان/MinIO) یا دیسک، با تشخیص نوع واقعی فایل |
| `security/` | رخدادهای امنیتی، قفل حساب و IP، هشدار ایمیلی، rate-limit روی Redis، `/admin/security/*` |

## کد ملی و شمارهٔ اتباع

- این دو فقط رمزشده ذخیره می‌شن. کلیدشون `PII_KEY` توی env است و هیچ‌وقت توی دیتابیس نیست. برای ساختنش: `openssl rand -base64 32`.
- **از `PII_KEY` نسخهٔ پشتیبان بگیر.** اگه گم بشه، همهٔ کدهای ملی برای همیشه از دست می‌رن. توی پروداکشن هم عوضش نکن.
- کد ملی رو فقط خود کاربر (`/me/profile`) و ادمین‌هایی که `members.view` دارن (`/admin/users/:id`) باز‌شده می‌بینن.
- جستجوی ادمین با کد ملیِ کامل کار می‌کنه، از طریق hash. جستجو با بخشی از کد عمداً ممکن نیست.
- `IBAN` مدرس‌ها هم توی فاز ۴ با همین سرویس (`PiiService`) رمز می‌شه.

## فاز ۲: محتوا و سایت عمومی

| بخش | عمومی | پنل (دسترسی) |
|---|---|---|
| اخبار و بلاگ | `GET /posts?type=&category=&tag=&featured=&q=` · `GET /posts/:slug` · `/post-categories` · `/tags` | `/admin/posts`، `/admin/post-categories`، `/admin/tags` (`content.manage`) |
| نشریه و پادکست | `GET /publications` · `/publications/:slug` · `/issues/:slug` · `/issues/:slug/download` · `/episodes/:slug` · `POST /episodes/:slug/play` | `/admin/publications`، `/admin/issues`، `/admin/episodes` |
| گالری | `GET /gallery/albums` · `/gallery/albums/:slug` | `/admin/gallery/albums` (+ `/photos`, `/order`)، `/admin/gallery/photos/:id` |
| تیم، افتخارات، اسپانسرها | `GET /team` · `/achievements` · `/sponsors` | `/admin/team`، `/admin/achievements`، `/admin/sponsors` (+ `PUT …/order`) |
| سخنران‌ها | `GET /speakers/:id` | `/admin/speakers` (`events.manage` یا `courses.manage` یا `content.manage`) |
| بنر زیر هیرو | `GET /banners/current` | `/admin/banners` |
| تماس و همکاری | `POST /contact` | `/admin/messages` (`messages.manage`؛ کسی که پیام بهش ارجاع شده فقط همون‌ها رو می‌بینه) |
| جستجو | `GET /search?q=` | — |
| آپلود | — | `POST /admin/uploads/image\|pdf\|audio` |

- **آپلود:** اول فایل رو بفرست به `/admin/uploads/...`، URLی که برمی‌گرده رو بذار توی `coverUrl` / `pdfUrl` / `audioUrl`.
  - عکس‌ها همیشه WebP می‌شن، حداکثر ۱۶۰۰ پیکسل، و EXIF (مثل مکان GPS) پاک می‌شه.
  - نوع فایل از محتوای خود فایل تشخیص داده می‌شه، نه از پسوند.
- **گالری:** تا ۳۰ عکس در هر درخواست، با فیلد `files`.
  - هر عکس اول با `status: processing` ذخیره می‌شه. صف سه اندازه می‌سازه (اصلی ≤۳۲۰۰، متوسط ≤۱۶۰۰، thumb ≤۶۴۰) و بعد `ready` می‌شه.
  - پنل وضعیت رو با گرفتن دوبارهٔ آلبوم ببینه. عکس خراب `failed` می‌شه و دکمهٔ retry داره.
- **متن پست‌ها** HTML ویرایشگره و موقع ذخیره پاک‌سازی می‌شه: اسکریپت، `on*` و `javascript:` حذف می‌شن. iframe فقط از آپارات و یوتیوب قبوله.
- **پست زمان‌بندی‌شده:** `status: scheduled` به‌اضافهٔ `publishedAt` در آینده. وقتی زمانش برسه، خودش روی سایت میاد؛ نیازی به cron نیست.
- **فرم تماس:**
  - فیلد مخفی `website` تله‌ی رباته: فرانت نباید پرش کنه.
  - اگه کلید `contact.notify_email` توی تنظیمات سایت پر شده باشه، پیام‌های جدید به اون ایمیل هم می‌رن.
- **فرم‌های پنل:** `PATCH`های تیم، اسپانسر، بنر و نشریه کل فرم رو می‌گیرن. فقط `PATCH /admin/posts/:id` جزئیه.

## فاز ۳: رویدادها، پرداخت و گواهی

| بخش | کاربر | پنل |
|---|---|---|
| رویدادها | `GET /events?type=&when=upcoming\|past\|all` · `GET /events/:slug` (با `myRegistration` برای کاربر واردشده) | `/admin/events` (+ `/status`, `/speakers`, `/staff`, `/sponsors`, `/form-fields`) — `events.manage` یا `events.manage_own` |
| ثبت‌نام | `POST /events/:slug/quote` · `POST /events/:slug/register` · `/me/registrations` (+ `/:id/pay`, `/:id/team`, `DELETE`) | `/admin/events/:id/registrations` (+ `.csv`)، `PATCH /admin/registrations/:id` |
| پرداخت | `GET /payments/callback` (زرین‌پال برمی‌گرده) · `/me/payments` | `/admin/payments` (`payments.view`)، `POST /admin/payments/:id/refund` (`payments.refund`) |
| تخفیف | فیلد `discountCode` توی quote/register | `/admin/discounts` (`discounts.manage`) |
| ورود (QR) | — | `GET /checkin/events` · `POST /checkin {code, sessionId?}` |
| مسابقه | `GET /events/:slug/leaderboard?round=` | `PUT /admin/events/:id/scores`، `/admin/events/:id/teams` |
| فراخوان مقاله/پوستر | `POST /me/uploads/submission` · `POST /events/:slug/submissions` · `/me/submissions` | `/admin/events/:id/submissions`، `POST /admin/submissions/:id/review` |
| گواهی | `GET /certificates/:code` (استعلام عمومی) · `/me/certificates` | `/admin/events/:id/certificates` (`certificates.issue`)، `/admin/certificates/legacy`، `/:id/revoke` |

**ثبت‌نام:**
- **رایگان:** همون لحظه قطعی می‌شه و `checkinCode` (محتوای QR بلیت) برمی‌گرده.
- **پولی:** صندلی `PAYMENT_HOLD_MIN` دقیقه نگه داشته می‌شه و `payUrl` برمی‌گرده؛ فرانت کاربر رو به اون آدرس می‌فرسته.
- **ظرفیت پر:** اگه رویداد فهرست انتظار داشته باشه، کاربر `waitlisted` می‌شه.
- **تصمیم‌گیری دربارهٔ صندلی‌ها** با یه lock مخصوص همون رویداد توی Postgres انجام می‌شه، پس دو نفر هم‌زمان آخرین صندلی رو نمی‌گیرن.

**پرداخت:**
- زرین‌پال کاربر رو به `/api/payments/callback` برمی‌گردونه. بک‌اند پرداخت رو verify می‌کنه و کاربر رو به `APP_URL/events/:slug?payment=success|failed&id=…` می‌فرسته.
- callback چند بار هم صدا زده بشه مشکلی پیش نمیاد: ردیف پرداخت قفل می‌شه و پرداختی که یه بار تأیید شده دوباره verify نمی‌شه.
- اگه پرداخت بعد از تموم شدن مهلت نگه‌داری صندلی برسه: اگه هنوز صندلی خالی باشه ثبت‌نام قطعی می‌شه؛ اگه نه، پرداخت **verify نمی‌شه** و زرین‌پال خودش پول رو به کاربر برمی‌گردونه (تراکنش verifyنشده حدود یک ساعت بعد برگشت می‌خوره). کاربر با `payment=failed&reason=registration_full` برمی‌گرده. پس ظرفیت هیچ‌وقت بیشتر از حد پر نمی‌شه.
- مبلغ همیشه از روی ردیف‌های خود دیتابیس (قیمت، قیمت اعضا، تخفیف) حساب می‌شه و هیچ فیلد مبلغی از درخواست قبول نمی‌شه. حداقل پرداخت ۱۰٬۰۰۰ ریاله (حداقل زرین‌پال)؛ اگه تخفیف مبلغ رو کمتر از این کنه، به همین حداقل گرد می‌شه (تخفیف ۱۰۰٪ رایگان می‌مونه).

**فهرست انتظار:**
- وقتی صندلی آزاد بشه (انصراف، بازگشت وجه، یا تموم شدن مهلت نگه‌داری)، قدیمی‌ترین نفر فهرست جلو میاد.
- رویداد رایگان: همون لحظه قطعی می‌شه. رویداد پولی: ۲۴ ساعت مهلت پرداخت داره. در هر دو حالت پیامک می‌گیره.
- مهلت‌های تموم‌شده هر یک دقیقه آزاد می‌شن.

**انصراف و بازگشت وجه:**
- کاربر ثبت‌نام رایگان، پرداخت‌نشده یا در فهرست انتظار رو خودش لغو می‌کنه.
- ثبت‌نام پولیِ قطعی رو کاربر خودش لغو نمی‌کنه (عمدی: بازگشت پول تصمیم مالیه). برای ثبت‌نامی که پولش پرداخت شده، مسئول مالی از پنل «بازگشت وجه» می‌زنه. این کار صندلی رو آزاد می‌کنه؛ خود پول از پنل زرین‌پال برگردونده می‌شه.

**تخفیف:**
- درصدی یا مبلغی؛ برای همه، همهٔ رویدادها، همهٔ دوره‌ها، یا یه رویداد یا دورهٔ مشخص.
- می‌شه محدودش کرد به اعضای شاخه، سقف تعداد استفاده و بازهٔ زمانی گذاشت.
- هر نفر هر کد رو فقط یه بار استفاده می‌کنه.
- برای اعضای تأییدشده، قیمت اعضا جای قیمت عادی حساب می‌شه.

**گواهی حضور:**
- به هر ثبت‌نام قطعی‌ای که درصد حضورش به `certificate_min_attendance` برسه داده می‌شه. جلسه‌های `break` حساب نمی‌شن، و اگه این مقدار خالی باشه یه بار ورود کافیه.
- کد گواهی از sequence ساخته می‌شه (مثلاً `TBZ_000117`) و نام امضاکننده از تنظیمات `certificate.*` خونده می‌شه.
- PDF در صف ساخته می‌شه: A4 افقی، فونت وزیرمتن، QR استعلام.
- گواهی‌های کاغذی قدیمی با همون کد قبلی import می‌شن.

## فاز ۴: دوره‌ها، آزمون، درآمد مدرس، انتخابات

| بخش | کاربر | پنل |
|---|---|---|
| دوره‌ها | `GET /courses?level=&free=&featured=` · `GET /courses/:slug` · `GET /lessons/:id/play` | `/admin/courses` (+ `/curriculum`, `/instructors`, `/submit`, `/review`, `/archive`, `/students`)، `POST /admin/lessons/:id/video`، `/admin/lessons/:id/attachments` |
| ثبت‌نام دوره | `POST /courses/:slug/quote` · `POST /courses/:slug/enroll` · `/me/courses`، `/me/courses/:slug` · `POST /me/enrollments/:id/pay` | — |
| تماشا | `POST /me/lessons/:id/progress {positionSeconds, watchedDelta}` | — |
| آزمون | `POST /me/courses/:slug/exam/attempts` · `GET/PUT/POST /me/exam-attempts/:id(/answers\|/submit)` | `/admin/courses/:id/exam`، `/admin/exams/:id/questions`، `/admin/questions/:id` |
| درآمد مدرس | `/me/earnings` · `GET/PUT /me/payout-info` | `/admin/earnings`، `/admin/instructors/balances`، `/admin/payouts` (+ `/paid`, `/cancel`) — `payouts.manage` |
| انتخابات | `GET /elections` · `GET /elections/:slug` · `POST/DELETE /elections/:slug/candidacy` · `POST /elections/:slug/vote` | `/admin/elections` (+ `/open`, `/candidates`, `/results`, `/publish`)، `/admin/candidates/:id` |
| قالب گواهی | — | `GET /admin/certificates/preview?kind=` (PNG) · `POST /admin/certificates/render-all` |

**روند دوره:**
- مدرس (`courses.manage_own`) دوره رو می‌سازه و خودش مدرسش می‌شه. قیمت، سهم درآمد مدرس، «ویژه» و ترتیب نمایش رو فقط ادمین تعیین می‌کنه.
- مدرس دوره رو برای بررسی می‌فرسته (`submit`). کسی که `courses.publish` داره یا تأیید می‌کنه، یا با یه یادداشت «اصلاح لازم» برمی‌گردونه.
- دورهٔ بایگانی‌شده از فهرست سایت حذف می‌شه، ولی دانشجوهای ثبت‌نام‌شده هنوز بهش دسترسی دارن.

**ویدیو:**
- `VOD_DRIVER=hls` (پیش‌فرض پروداکشن، `courses/hls.service.ts`): MP4 توی حافظهٔ خصوصی می‌مونه و صف `vod.hls` با ffmpeg اون رو به ۳۶۰p، ۷۲۰p و ۱۰۸۰p (تا جایی که خود فایل داره) و تکه‌های ۶ ثانیه‌ای رمزشده با AES-128 تبدیل می‌کنه (هر بار یک تبدیل). تکه‌ها توی فضای عمومی `hls/<asset>/` می‌رن؛ کلید (خودش با `PII_KEY` رمزشده) و playlistها توی جدول `hls_assets`. موقع پخش، API برای هر بیننده master و variant playlist خودش رو می‌سازه (`/api/media/hls/<token>/…`) و کلید رو فقط به جلسهٔ پخش باز و فقط به همون حسابِ واردشده می‌ده (کوکی لازمه؛ لینک کلید ۱۰ دقیقه اعتبار داره و هر جلسه حداکثر ۴۰ بار). لینک‌ها از `/api` خود سایت‌ان (`APP_URL`) تا کوکی همراهشون بره. با عوض کردن ویدیو، ویدیوی قبلی تا آماده شدن جدید پخش می‌شه.
- `VOD_DRIVER=local` (فقط توسعه؛ در پروداکشن قبول نمی‌شه): فایل MP4 توی `PRIVATE_STORAGE_DIR` می‌مونه و از طریق لینک امضاشدهٔ ۲ ساعته‌ای که به جلسهٔ پخش گره خورده پخش می‌شه (`/api/media/stream/…`، با پشتیبانی Range). مدت ویدیو از خود فایل خونده می‌شه.
- **جلسهٔ پخش** (`courses/playback.service.ts`، جدول `playback_sessions`): هر پخشِ کاربرِ واردشده. هر دانشجو یک پخش هم‌زمان داره و لینک‌ها و heartbeat با تموم شدن جلسه رد می‌شن (`playback_replaced`). کد جلسه روی واترمارک پخش‌کننده چاپ می‌شه.
- `VOD_DRIVER=arvan`: آروان فایل رو از یه لینک امضاشده برمی‌داره و تبدیلش می‌کنه، و صف هر یک دقیقه وضعیتش رو چک می‌کنه. پخش با secure link آروان انجام می‌شه که به IP و زمان انقضا محدوده.
- **کد آروان با حساب واقعی تست نشده.** اسم فیلدهای جواب API (`status`، `hls_playlist`، `player_url`، `file_info`) رو قبل از استفاده با یه جواب واقعی چک کن. فایلش `courses/vod.service.ts` است.
- اگه فایل‌ها روی S3 باشن، پیشوند `private/` نباید توی policy عمومی bucket باشه.

**پیشرفت تماشا:**
- `watched_seconds` فقط به اندازهٔ زمان واقعی‌ای که از گزارش قبلی گذشته زیاد می‌شه، پس با جلو کشیدن نوار ویدیو درس «دیده‌شده» حساب نمی‌شه.
- درس با تماشای ۹۰٪ کامل می‌شه.

**آزمون:**
- شروع آزمون بعد از دیدن همهٔ درس‌هاست.
- سؤال‌ها از بانک سؤال، به‌صورت تصادفی انتخاب می‌شن.
- گزینهٔ درست قبل از ثبت نهایی هیچ‌وقت به کاربر فرستاده نمی‌شه.
- پاسخ‌ها خودکار ذخیره می‌شن و بعد از پایان مهلت، با همون پاسخ‌های ذخیره‌شده تصحیح می‌شه.
- **همهٔ سؤال‌ها تک‌جوابی‌اند:** هر سؤال ۲ تا ۱۰ گزینه و دقیقاً یه گزینهٔ درست داره (توی دیتابیس هم با یه UNIQUE partial تضمین شده). کاربر برای هر سؤال یه گزینه می‌فرسته: `{ answers: [{ questionId, optionId }] }`؛ `optionId: null` جواب رو پاک می‌کنه. سؤال امتیازش رو می‌گیره اگه همون گزینهٔ درست انتخاب شده باشه.
- قبولی + دیدن همهٔ ویدیوها = پایان دوره، و گواهی پایان دوره با نمره خودکار صادر می‌شه.

**درآمد مدرس:**
- هر فروش سهم مدرس رو به‌صورت `pending` می‌سازه. بعد از `EARNINGS_HOLD_DAYS` روز، `available` می‌شه.
- مسئول مالی تسویهٔ پیش‌نویس می‌سازه، پول رو کارت‌به‌کارت یا پایا واریز می‌کنه، و شمارهٔ پیگیری بانک رو ثبت می‌کنه.
- با بازگشت وجه، سهم پرداخت‌نشده `reversed` می‌شه. اگه سهم قبلاً پرداخت شده باشه، یه ردیف `kind: clawback` با مبلغ منفی ساخته می‌شه و از **تسویهٔ بعدی همون مدرس کم می‌شه** (حتی اگه مالی فقط چند فروش خاص رو انتخاب کنه). اگه بدهی از مبلغ قابل پرداخت بیشتر باشه، تسویه ساخته نمی‌شه (`clawback_exceeds`). گواهی دوره هم باطل می‌شه.
- شمارهٔ شبا با `PiiService` رمزنگاری می‌شه و جمع کنترلی‌اش (mod-97) چک می‌شه. مدرس فقط چهار رقم آخرش رو می‌بینه، و هر بار که مالی شمارهٔ کامل رو می‌بینه توی لاگ ثبت می‌شه.

**رأی مخفی:**
- «چه کسی رأی داده» (`election_voters`) و «به چه کسی رأی داده شده» (`election_votes`) توی دو جدول جدا هستن و هیچ ستونی برای وصل کردنشون وجود نداره.
- رأی‌ها کلید UUID تصادفی دارن و با ترتیب تصادفی ذخیره می‌شن. `voted_at` فقط روز رو نگه می‌داره.
- انتخاب‌ها هیچ‌وقت توی لاگ ثبت نمی‌شن.
- نتیجه فقط بعد از اعلام عمومی نشون داده می‌شه. اگه سر کرسی آخر تساوی باشه، ادمین برنده‌ها رو با `electedIds` مشخص می‌کنه.

**قالب گواهی:**
- دو تنظیم: `certificate.background_url` (تصویر A4 افقی که از `POST /admin/uploads/image` آپلود شده) و `certificate.colors` (JSON مثل `{"brand":"#00629B","ink":"#1B1D21"}`).
- متن‌ها روی همون تصویر نوشته می‌شن. پیش‌نمایش با `GET /admin/certificates/preview` است، و `render-all` همهٔ گواهی‌های معتبر رو با قالب جدید دوباره می‌سازه.

**PayPing یا درگاه دیگه:** `PaymentGateway` توی `payments/gateway.ts` یه interface است؛ پیاده‌سازی جدید فقط `request` و `verify` لازم داره.

## قراردادهای API

- همهٔ مسیرها زیر `/api` هستن.
- **شناسه‌ها رشته‌اند** (`"id": "42"`)، چون BIGINT هستن. فرانت هم باید همین‌طور بفرسته (عدد هم قبوله).
- **احراز هویت با کوکی httpOnly** (`access_token` برای ۱۵ دقیقه، `refresh_token` برای ۳۰ روز روی `/api/auth`؛ در پروداکشن با پیشوند `__Host-`/`__Secure-`). فرانت باید `credentials: 'include'` بفرسته. اگه جوابی `401` بود، یه بار `POST /api/auth/refresh` بزنه و درخواست رو تکرار کنه. برای Swagger و موبایل، `Authorization: Bearer` هم کار می‌کنه.
- **CSRF:** هر `POST/PUT/PATCH/DELETE` که با کوکی احراز می‌شه هدر `X-CSRF-Token` لازم داره. توکن توی جواب login / register / refresh / `GET /auth/me` (فیلد `csrfToken`) و توی کوکی خوانای `csrf_token` هست. `frontend/src/api.ts` و `admin/src/api.ts` این کار رو خودکار انجام می‌دن. درخواست‌های Bearer لازمش ندارن.
- درخواست‌های تغییردهنده از Origin‌ای که توی `CORS_ORIGINS` نیست رد می‌شن (`origin_blocked`).
- **همهٔ مسیرها لاگین می‌خوان** مگه اینکه `@Public()` باشن. دسترسی با `@RequirePermission('members.review')` چک می‌شه؛ `super_admin` همیشه رد می‌شه.
- **قالب خطا:** `{ statusCode, code, message, details? }`. `code` ثابته و برای منطق فرانته، `message` فارسیه و برای نمایش.
- **صفحه‌بندی:** `?page=1&pageSize=20&q=` و جواب `{ items, total, page, pageSize, pages }`.

### جریان ورود

1. `POST /auth/otp/request {phone}` کد ۵ رقمی پیامک می‌کنه.
2. `POST /auth/otp/verify {phone, code}`:
   - کاربر قدیمی: `{ isNew: false, user }` و کوکی‌ها ست می‌شن.
   - شمارهٔ جدید: `{ isNew: true, signupToken }`.
3. فقط برای شمارهٔ جدید: `POST /auth/register {signupToken, firstNameFa, lastNameFa, email}`.
4. `GET /auth/me` کاربر فعلی رو برمی‌گردونه، همراه نقش‌ها، دسترسی‌ها، وضعیت عضویت، `hasPassword` و `profileCompletedAt`.

## Migrationها — مهم

- `00_init` همون فایل v9 است.
- `01_encrypt_identity_numbers` ستون‌های `national_code` و `foreign_id` رو برمی‌داره و جاشون جفت `*_enc` (متن رمزشده با AES-256-GCM) و `*_hash` (HMAC، برای UNIQUE و جستجو) می‌ذاره. نتیجه با `ieee-site-v10.sql` یکیه.
- `02_content_rules`:
  - CHECK برای مقادیر ثابت جدول‌های محتوا (نوع و وضعیت پست، نوع نشریه، گروه تیم، سطح اسپانسر، نوع و وضعیت پیام)
  - ستون `status` برای `gallery_photos`، چون حالا تغییر اندازه توی صف انجام می‌شه
  - چند ایندکس
- `03_events_payments`:
  - CHECK برای رویدادها، ثبت‌نام‌ها، پرداخت‌ها، کدهای تخفیف و گواهی‌ها
  - دو ستون جدید در `payments`: `card_pan_masked` و `fee`
  - ایندکس‌های ظرفیت و callback
  - یه UNIQUE که جلوی صدور دو گواهی برای یه نفر در یه رویداد رو می‌گیره
- `04_courses_elections`:
  - CHECK برای دوره‌ها، آزمون‌ها، درآمد و تسویهٔ مدرس‌ها، و انتخابات
  - ستون `video_error` برای خطای پردازش ویدیو
  - `election_votes.id` حالا UUID تصادفی است، و `election_voters.voted_at` فقط روز رو نگه می‌داره (رأی مخفی)
- `05_single_answer_security` (v14):
  - `exam_questions.question_type` حذف شد؛ `exam_answers` یه جواب برای هر سؤال؛ ایندکس partial «یه گزینهٔ درست برای هر سؤال». اگه سؤال چندجوابی توی دیتابیس باشه migration با خطا متوقف می‌شه.
  - `instructor_earnings.kind` (`sale` | `clawback`) با CHECKهای علامت مبلغ، و UNIQUE جدید `(enrollment_id, speaker_id, kind)`
  - جدول `security_events`، دسترسی‌های `security.view` و `security.manage`، و نقش `event_organizer` (برای `events.manage_own` که قبلاً به هیچ نقشی داده نشده بود)
- نتیجهٔ همهٔ این migrationها با `database/ieee-site-v14.sql` یکیه (با pg_dump مرتب‌شده مقایسه شده؛ تنها فرق، ترتیب ستون‌های رمزشدهٔ `users` است که از v10 بوده و اثری نداره).
- `database/security/db-hardening.sql` دو نقش `ieee_owner` (فقط برای migration) و `ieee_app` (برنامه؛ بدون DDL، لاگ‌ها و رأی‌ها فقط-افزودنی) می‌سازه. `SETUP.md` رو ببین.
- `schema.prisma` از ERD Studio خروجی گرفته شده و تغییرات migrationها دستی بهش اضافه شدن.
چند چیز توی دیتابیس هست که Prisma نمی‌تونه توصیفشون کنه: **CHECKها** و **ایندکس‌های partial** (`WHERE ...`).
پس migration جدید رو همیشه این‌طوری بساز:

```bash
npx prisma migrate dev --create-only --name xyz   # بعد فایل SQL رو بخون
```

و هر `DROP INDEX` یا `DROP CONSTRAINT`ی که Prisma خودش اضافه کرده و مربوط به اون چیزهاست رو پاک کن. `migrate dev` بدون `--create-only` نزن.
روی سرور فقط `npm run db:migrate` اجرا کن، با `DATABASE_URL` نقش `ieee_owner`؛ `prisma migrate deploy` خالی نزن.

**اسم پوشهٔ migrationها دو رقمیه (`00_` … `19_`، بعدی `20_`).** Prisma پوشه‌ها رو به ترتیب حروف اسمشون اجرا می‌کنه، نه عددشون؛ تا v19 اسم‌ها یک‌رقمی بودن و روی دیتابیس خالی `10_event_archive` قبل از `2_content_rules` اجرا می‌شد. `scripts/migrate.js` اسم‌های قدیمی رو توی `_prisma_migrations` دیتابیس‌های قبلی به اسم جدید عوض می‌کنه (فایل‌ها و checksumها همون‌ان)، و تست `migrations.spec.ts` نمی‌ذاره اسمی ترتیب رو دوباره به هم بزنه.
