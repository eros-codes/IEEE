# راهنمای مشارکت

## آماده‌سازی

```bash
npm install            # همهٔ workspaceها (backend، frontend، e2e)
npm run dev:backend    # API روی 3000
npm run dev:frontend   # سایت روی 3001
```

جزئیات محیط (Postgres، Redis، `.env`) در `SETUP.md` هست.

## قبل از هر commit

```bash
npm run format         # Prettier
npm run lint           # ESLint، بدون هیچ warning
npm run typecheck
npm run test:backend   # تست‌های API (به یه Postgres تستی نیاز داره، SETUP.md)
```

CI همین‌ها رو برای هر pull request اجرا می‌کنه، به‌اضافهٔ: تست‌های API در سه حالت (عادی، با نقش محدود دیتابیس، با Redis)، تست‌های مرورگر، `db:drift`، `api:contract:check`، اسکن secret و `npm audit`. merge فقط وقتی همه سبزن.

## قراردادها

- **پیام commit:** [Conventional Commits](https://www.conventionalcommits.org/)، مثل `fix(payments): …`، `feat(events): …`، `refactor(frontend): …`، `docs: …`. نوع‌ها: `feat` `fix` `perf` `refactor` `test` `docs` `style` `chore` `ci` `build` `revert`. یه commit یعنی یه تغییر منطقی.
- **branch:** هیچ‌وقت مستقیم روی `main` نه. `feat/…` یا `fix/…`، بعد pull request.
- **کنترلر فقط HTTP:** کوئری و قانون کسب‌وکار در service. برای `events` و `elections` ESLint جلوی `this.prisma` در کنترلر رو می‌گیره.
- **تغییر API:** بعد از تغییر DTO، route یا چیزی که یه route برمی‌گردونه، `npm run api:contract` رو اجرا کن و `backend/openapi.json`، `frontend/src/lib/api-contract.gen.ts` و `frontend/src/lib/api-responses.gen.ts` رو commit کن. reviewer تغییر قرارداد رو همون‌جا می‌بینه.
- **تایپ پاسخ‌ها:** تایپ‌هایی که صفحه‌ها برای پاسخ API می‌نویسن (`content-types.ts`، `types.ts`، `admin-*.ts` و چندتا توی کامپوننت‌ها) هرکدوم یه خط توی `frontend/src/lib/api-contract.check.ts` دارن که با پاسخ واقعیِ route مقایسه‌ش می‌کنه؛ اگه فیلدی که صفحه می‌خونه توی API حذف یا عوض بشه، `typecheck` با اسم همون route خطا می‌ده. تایپ پاسخ جدید نوشتی؟ یه خط اونجا اضافه کن. برای کد تازه می‌تونی مستقیم `Res<'GET /api/...'>` رو استفاده کنی.
- **مایگریشن:** هر تغییر در `schema.prisma` یه پوشهٔ جدید در `prisma/migrations` لازم داره، و `npm run db:drift -w backend` باید سبز باشه. مایگریشن‌های قبلی رو هیچ‌وقت ویرایش نکن.
- **داده در فرانت:** GETها با `useApi` (`lib/query.ts`)، نه `useEffect` + `api`. فرمی که از داده پر می‌شه: `{ manual: true }` + `useAdopt`.
- **کار شبکه‌ای در تراکنش ممنوع:** پیامک، ایمیل و درگاه با `AfterCommit` بعد از commit تراکنش.
- **امنیت:** secret هیچ‌وقت در repo نیست (`.env` در `.gitignore` هست). گزارش آسیب‌پذیری: `SECURITY.md`.

## تست

- رفتار جدید = تست جدید. باگ = اول تستی که خرابش رو نشون بده، بعد رفع.
- تست‌های API در `backend/test/*.e2e-spec.ts` (دیتابیس واقعی). تست‌های مرورگر در `e2e/specs` (سایت و API واقعی، دیتابیس تازه).
