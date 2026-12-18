-- v32 → v33: frequently asked questions, edited in the panel («صفحه‌های سایت» → «سؤال‌های پرتکرار») and shown at the
-- bottom of the about, courses and events pages, with schema.org FAQPage data: short, direct answers are what search
-- engines and AI assistants quote.
CREATE TABLE "faqs" (
  "id"           BIGSERIAL PRIMARY KEY,
  "page"         VARCHAR(20) NOT NULL,
  "question_fa"  VARCHAR(300) NOT NULL,
  "answer_fa"    TEXT NOT NULL,
  "question_en"  VARCHAR(300),
  "answer_en"    TEXT,
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "sort_order"   INT NOT NULL DEFAULT 0,
  "created_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_faqs_page" CHECK ("page" IN ('about', 'courses', 'events'))
);
CREATE INDEX "faqs_page_sort_idx" ON "faqs"("page", "sort_order");
