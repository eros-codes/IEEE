# تنظیمات امن PostgreSQL (سرور)

این‌ها در `postgresql.conf` و `pg_hba.conf` سرور اعمال می‌شوند (در ویندوز: `C:\Program Files\PostgreSQL\16\data\`).

## postgresql.conf
```conf
listen_addresses = 'localhost'        # دیتابیس فقط از همین سرور در دسترس است (API و دیتابیس روی یک ماشین)
password_encryption = scram-sha-256   # نه md5
ssl = on                              # فقط اگر API روی ماشین دیگری است (با گواهی معتبر)
log_connections = on
log_disconnections = on
log_min_duration_statement = 2000     # کوئری‌های کندتر از ۲ ثانیه
log_line_prefix = '%m [%p] %u@%d %r '
```

## pg_hba.conf
```conf
# TYPE  DATABASE   USER         ADDRESS        METHOD
local   all        postgres                    peer            # لینوکس؛ در ویندوز این خط را ندارید
host    ieee_site  ieee_app     127.0.0.1/32   scram-sha-256
host    ieee_site  ieee_owner   127.0.0.1/32   scram-sha-256
host    all        all          0.0.0.0/0      reject          # هیچ اتصال دیگری
```
اگر API روی ماشین دیگری است، به‌جای `host` از `hostssl` با IP همان ماشین استفاده کنید و در
`DATABASE_URL` بنویسید `?sslmode=verify-full&sslrootcert=/path/root.crt`.

## پشتیبان‌گیری
```bash
pg_dump -U ieee_owner -Fc ieee_site > backup-$(date +%F).dump   # روزانه، و نسخه‌ای خارج از سرور
```
فایل پشتیبان شامل کد ملی‌های رمزشده است؛ کلید `PII_KEY` را **جدا** از پشتیبان نگه دارید.
