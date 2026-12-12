# راهنمای عملیات (Operations)

این سند برای کسیه که سایت رو روی سرور نگه می‌داره: لاگ‌ها، سلامت سرویس، پشتیبان، مانیتورینگ و کارهای دوره‌ای. نصب اولیه در `SETUP.md` (systemd + nginx) یا `deploy/docker-compose.prod.yml` (Docker) اومده.

## ۱. لاگ‌ها

- **قالب:** در production هر خط لاگ API یه JSON کامله: `{"level","pid","timestamp","message","context","requestId","stack"}`. با `LOG_FORMAT=text` قالب خوانا برمی‌گرده (پیش‌فرض توسعه).
- **شناسهٔ درخواست:** هر درخواست یه `X-Request-Id` داره. اگه nginx بفرسته (`proxy_set_header X-Request-Id $request_id;`)، همون نگه داشته می‌شه، وگرنه API یکی می‌سازه. این شناسه توی هدر پاسخ برمی‌گرده و روی همهٔ خط‌های لاگ همون درخواست هست. وقتی کاربری خطا گزارش می‌کنه، این شناسه رو از Network مرورگر بگیرید و توی لاگ دنبالش بگردید.
- **لاگ دسترسی:** یه خط برای هر درخواست: `GET /api/events 200 12ms`. بدون query string، چون ممکنه شمارهٔ موبایل یا کد توش باشه. `/api/health` ثبت نمی‌شه. با `ACCESS_LOG=false` خاموش می‌شه (مثلاً وقتی nginx خودش access log داره).
- **چی هیچ‌وقت توی لاگ نیست:** رمزها، توکن‌ها، کدهای OTP در production، بدنهٔ درخواست‌ها، کد ملی و شبا. شمارهٔ موبایل در هشدارهای پیامک ماسک می‌شه (`0912***4567`).
- **کجا:** systemd → `journalctl -u ieee-api -o cat | jq` · Docker → `docker compose logs api`. برای نگه‌داری طولانی، یه log shipper (Loki/Promtail، Vector، Filebeat) خروجی JSON رو مستقیم می‌خونه.

نمونه‌ها:

```bash
journalctl -u ieee-api -o cat --since today | jq -c 'select(.level=="error")'                   # خطاهای امروز
journalctl -u ieee-api -o cat | jq -c 'select(.requestId=="9f1c…")'                             # یک درخواست
journalctl -u ieee-api -o cat --since -1h | jq -r 'select(.context=="HTTP") | .message' | awk '{print $3}' | sort | uniq -c   # کدهای وضعیت
```

## ۲. سلامت سرویس

| آدرس | یعنی | کی استفاده بشه |
|---|---|---|
| `GET /api/health/live` | پروسه جواب می‌ده (هیچ وابستگی‌ای چک نمی‌شه) | liveness: اگه جواب نداد، ری‌استارت |
| `GET /api/health/ready` | دیتابیس (و Redis اگه هست) جواب می‌دن؛ وگرنه 503 با `checks` | readiness / load balancer / مانیتور بیرونی |
| `GET /api/health` | همون ready (برای چک‌های قبلی) | HEALTHCHECK در Dockerfile |

liveness عمداً دیتابیس رو چک نمی‌کنه: قطع شدن دیتابیس نباید باعث بشه همهٔ نمونه‌های API پشت‌سرهم ری‌استارت بشن.

## ۳. پشتیبان‌گیری

```bash
DATABASE_URL=postgresql://ieee_owner:…@localhost:5432/ieee_site ops/backup.sh /var/backups/ieee
```

- دیتابیس (`pg_dump` با فرمت custom) + `uploads` + `private` (ویدیوهای دوره) + فایل checksum. پوشه فقط برای مالکش خواندنیه (`umask 077`)، چون اطلاعات شخصی داره.
- **روزانه با cron:** `30 3 * * * /srv/ieee/ops/backup.sh /var/backups/ieee`. پیش‌فرض ۱۴ روز نگه می‌داره (`KEEP_DAYS`).
- **یه نسخه بیرون از سرور:** پشتیبانی که روی همون دیسکه، با خراب شدن دیسک از بین می‌ره. با `rsync`/`rclone` به یه جای دیگه کپی کنید.
- **`PII_KEY` جزو پشتیبان نیست، عمداً.** کد ملی، شمارهٔ گذرنامه و شبا با این کلید رمز شدن. اگه کلید گم بشه، این ستون‌ها با هیچ پشتیبانی برنمی‌گردن. یه نسخه از `.env` (یا حداقل `PII_KEY`) رو جدا، در password manager یا آفلاین، نگه دارید. پشتیبان و کلید نباید یه جا باشن.
- **بازیابی:** `ops/restore.sh <پوشهٔ پشتیبان>` (اول API رو متوقف کنید؛ مراحل بعدی بالای خود اسکریپت نوشته شده).
- **تمرین بازیابی:** هر سه ماه یه بار، پشتیبان رو روی یه دیتابیس جدا بازیابی کنید و `/api/health/ready` و ورود به پنل رو چک کنید. پشتیبانی که امتحان نشده، پشتیبان نیست.

## ۴. مانیتورینگ و هشدار

حداقل‌هایی که قبل از لانچ باید باشه:

1. **uptime بیرونی** (UptimeRobot، Better Stack یا مشابه): هر ۱ دقیقه `https://ieee-tabriz.ir/` و `https://api.ieee-tabriz.ir/api/health/ready`. هشدار پیامکی/تلگرامی به دو نفر.
2. **خطاهای 5xx:** شمارش خط‌های `level=error` در لاگ. بیشتر از ۵ تا در ۵ دقیقه → هشدار.
3. **صف‌ها (Redis/BullMQ):** کارهای `failed` (پیامک، رندر گواهی، پردازش عکس). در لاگ با `Jobs` و `failed` دیده می‌شن.
4. **دیسک:** `uploads` و `private` (ویدیوها) بزرگ می‌شن. هشدار در ۸۰٪.
5. **گواهی HTTPS:** certbot خودش تمدید می‌کنه. `systemctl list-timers | grep certbot` رو چک کنید. مانیتور uptime هم انقضا رو هشدار می‌ده.
6. **رویدادهای امنیتی:** پنل مدیریت ← «امنیت و گزارش‌ها» (قفل حساب، استفادهٔ دوباره از refresh token، IPهای مسدود). برای قفل حساب، مسدود شدن IP و `refresh_reuse`، API خودش ایمیل هشدار می‌فرسته؛ `SECURITY_ALERT_EMAIL` رو در production تنظیم کنید.

## ۵. کارهای دوره‌ای

| هر | کار |
|---|---|
| روز | پشتیبان خودکار (cron)؛ نگاه به خطاهای لاگ |
| هفته | `npm audit --omit=dev`؛ به‌روزرسانی‌های امنیتی سیستم‌عامل (`unattended-upgrades`) |
| ماه | `npm run db:drift -w backend` روی سرور (schema و مایگریشن‌ها یکی‌ان)؛ مرور کاربران با نقش مدیریتی |
| سه ماه | تمرین بازیابی پشتیبان؛ چرخش رمزهای دیتابیس و کلیدهای API درگاه/پیامک |

## ۶. انتشار نسخهٔ جدید

1. CI سبز باشه (lint، تایپ، تست‌های API در سه حالت، تست‌های UI، drift).
2. پشتیبان بگیرید (`ops/backup.sh`).
3. `npm ci && npm run build`، بعد `npm run db:migrate -w backend` (با `ieee_owner`)، بعد `db-hardening.sql` اگه جدول جدید اضافه شده، بعد ری‌استارت `ieee-api` و `ieee-web`.
4. `/api/health/ready` و یه صفحهٔ عمومی رو چک کنید.
5. اگه مشکلی بود: نسخهٔ قبلی رو برگردونید. مایگریشن‌ها فقط رو به جلو هستن، پس برگشت دیتابیس یعنی بازیابی پشتیبان مرحلهٔ ۲.
