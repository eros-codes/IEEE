# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/) once the site is launched.

## [Unreleased]

### Added
- **Deleting a user at their request** (panel «کاربران» → a user → «حذف اطلاعات شخصی», `POST /admin/users/:id/anonymize`,
  `users.manage_roles`). The admin types the user's mobile number again to confirm. Everything that identifies them is
  erased: phone and e-mail (freed for a new account), names, identity number, birth date, photo, residence, student
  number, sign-in sessions and codes, video playbacks, registration form answers, contact-form messages, roles and the
  link to a speaker profile. The membership is cancelled and its cards revoked. Payments, registrations, enrollments
  and certificates already issued stay, with no name. It can't be undone, and the super admin can't be erased.
- **Security records are kept for six months** (migration `27_security_retention`, schema v36). Once a day, sign-in
  sessions that have ended, sign-in codes, video playbacks and security events older than 183 days are deleted, and
  older audit entries lose their IP. The app may only append to the two log tables, so that part runs through a
  database function that never touches anything younger than 183 days.
- **Privacy policy, terms and conditions, refund policy and cookie policy** (`/privacy`, `/terms`, `/refunds`,
  `/cookies`), each with an English translation under `/en` that says the Persian text is the binding one. Every
  statement matches what the code does: the data asked for and why, who sees it, the services that receive part of it,
  the three sign-in cookies and four browser-storage keys, and no analytics (so no cookie banner is needed). The refund
  policy applies the E-commerce Act's 7 working days to events, courses (pre-sales: until publication) and the
  membership fee. The footer lists all four; the sign-up, checkout, contact and article forms link to the ones they
  rely on; the sitemap and the language switch know their twins.
- **Who runs the site** (name, address, e-mail, contact form) at the top of the privacy policy and the terms, read
  from the same settings as the footer.
- **Alt text for pictures in post and event bodies.** After a picture is uploaded in the editor, a field asks for its
  description before it's placed.
- **The whole content seed in English.** `prisma/content-en.ts` holds the English for every post body, course
  description and syllabus, event session, photo caption, speaker and tag, and the courses and events questions; `db:seed` names every city, major, specialisation and dormitory in English. All of it fills only empty
  fields. The UI tests' demo content is bilingual too.
- **LinkedIn** in the seed's settings (`https://linkedin.com/company/ieee-university-of-tabriz`).
- **Credits in the footer.** «ساخته‌شده با 🤍 در Tab Studio» («Made with 🤍 by Tab Studio»), the name set in Space Grotesk, and «Powered by
  ArvanCloud» with ArvanCloud's logo. The font file holds only the letters of «Tab Studio» (2KB, licence beside it).
  The logo is drawn inline, so its wordmark follows the footer's text colour.
- **English pages beside /en.** News (`/en/news`), events (`/en/events`), about, partner with us, achievements,
  gallery, speakers and the certificate check. An item is listed in English only when it has its own English
  title; the English pages never mix in Persian text.
  - A news post with no English body shows its summary and a link to the Persian article.
  - Registering for an event and the contact forms stay on the Persian pages.
  - The certificate check works for every certificate. A certificate issued without English text shows its Persian
    name and title, marked as Persian.
  - Each page and its twin point at each other (`hreflang`), and the sitemap lists the English twins.
  - `?lang=en` on `GET /posts`, `/events` and `/gallery/albums` lists only items with an English title.
- **«EN / فا» in the header.** It leads to the same page in the other language. When an item has no English text,
  it leads to the English list of that section instead. It replaces the link in the footer. The English menu now leads
  to the English sections.
- **English text in the content seed.** English album titles, English descriptions for the three events, and
  English answers for the about page's questions. `db:content` fills these only into rows where they're still empty.
- **One-command server (`ops/ieee`)** for Ubuntu 24.04 with systemd and nginx (SETUP.md, part «ب»).
  - **`install --domain … --admin-phone …`.** Packages, firewall (the SSH port first), the app user and folders,
    PostgreSQL and Redis on localhost only, the database with its two roles (random passwords kept in
    `/etc/ieee/db.env`, never printed), settings with fresh secrets, a Let's Encrypt certificate, the build,
    migrations, `db:seed` and `db:content`, the systemd services, nginx and a nightly backup. Running it again
    completes what is missing and changes nothing else.
  - **`update`.** Each version is built in its own folder under `/srv/ieee/releases` while the old one keeps running.
    The settings are checked, a backup is made, migrations run as `ieee_owner`, then `current` is switched. If the new
    version doesn't answer, the previous one comes back by itself. `rollback` goes back by hand.
  - **Every day:** `status`, `otp` (sign-in codes from the log in staging), `logs api|web|errors|nginx|backup`,
    `restart`, `db` (psql as the app, the owner or postgres; `--url` for an SSH tunnel), `backup`, `backups`,
    `restore`, `env check|edit|set|get|web` (a value is asked, never typed on the command line), `domain`, `nginx`,
    `run <npm script>`.
- **Staging** (`APP_STAGE=staging`, only with `NODE_ENV=production`). It is the team's trial server before the SMS
  panel and the Zarinpal merchant exist. Every production rule stays on; only console SMS and mail and the mock or
  sandbox gateway are let through. The site shows a «نسخهٔ آزمایشی» bar, its `robots.txt` closes everything, and nginx
  adds `X-Robots-Tag: noindex`. `ieee stage production` refuses while SMS, mail or payments are still test ones.
  `ieee reset-data` gives a clean database before launch (staging only, after a backup).
- **`npm run db:schema -w backend`.** Writes `database/schema.sql`, the current schema made from the migrations, for
  reading or for ERD tools.

### Changed
- **The footer credit is now edex** (the studio's new name): «ساخته‌شده با 🤍 در edex» with the studio's logo, drawn
  inline in the colour of the text around it. The Space Grotesk file now holds only the letters of «edex» (1KB).
- **The footer is redesigned**: the logo, the branch's name and its channels in a row of their own at the top, the
  address and e-mail as a column beside the links, quieter column titles over brighter links, and the site's circuit
  traces lit from the corner the text starts in. Same links and settings as before, in both languages and themes.
- **CI green again**: the frontend's generated API types were not regenerated after the elections change (the order of
  three fields), and `mysql2`, which the Prisma CLI brings in and this project doesn't use, is held at a version without
  GHSA-f763-mv98-7rv9 (npm `overrides`).
- **Fixed: the admin's cards page crashed when switching between «در صف صدور» / «عکس‌های منتظر بررسی» and
  «کارت‌های صادرشده»** (`Cannot read properties of undefined (reading 'expired')`): the previous tab's rows were drawn
  in the new tab's table until its own arrived. Rows are now kept only within a tab.
- **The hero board's MEMBERS screen follows «تعداد اعضا»** (admin → settings → home stats): left empty, the screen
  isn't there and the other two take turns (5 s each) instead of showing «—»; the board's screen-reader label no longer
  mentions a member count either.
- **Wording asked for by the branch**: «هزینه متعاقباً اعلام می‌شود» on a course still to come (and «متعاقباً» for a
  podcast episode's date and guest); the home section «چه خبر از انجمن؟»; the about page's answers on how to join
  («… پس از بررسی و تأیید شورای انجمن و پرداخت یک‌بارهٔ حق عضویت، فعال می‌شود») and on the fee («میزان مبلغ پس از بررسی
  توسط انجمن در صفحهٔ عضویت اعلام می‌شود»), with their English. `db:content` rewords a question still in the first
  formal wording (`FAQS_FORMAL_1`), Persian and English separately; an edited one stays.
- **/courses shows only filter chips that find something.** With every course still to come (no price yet), «رایگان»
  and the levels no course has always came up empty and looked broken; the chip in use always stays. The filter test
  now checks the chosen chip and that the list follows it.
- **Elections switched off leave no trace anywhere.** Still left before: the council heading's «انتخابات» link on
  the about page (the API drops it, and the page checks too), a banner pointing to the elections (hidden; a banner's
  second button into them is dropped), the note under locked education details in the profile, the 404 page's title
  at /elections («انتخابات» in the browser tab), and the API's 404 text. Turning the switch on or off now also
  refreshes the cached team and banner. The UI test reads every public and member page's text, title, meta tags and
  structured data, the sitemap and llms.txt.
- The secretaries' heading link «دبیر شو» reads «همکاری به‌عنوان دبیر» (`db:content`, unless changed in the panel).
- llms.txt and the site's description for search engines in the same formal voice («دانشجویان», «رایگان است»).
- **Home page: every «see all» link says where it goes** («همهٔ افتخارات», «همهٔ اعضای شورا»; in English «All
  recognition», «All council members») instead of a bare «همه»/«All»: two links with the same text but different
  destinations confused screen readers (Lighthouse: identical links have the same purpose).
- **Photos shown from memory (`blob:`) are allowed by the site's CSP**: the admin's card-photo review and other
  previews were blocked in production (nginx). Apply with `sudo ieee nginx`. The browser-deprecated
  `interest-cohort` is gone from `Permissions-Policy`.
- **`www.<domain>` redirects to `<domain>`** (path and query kept). When `www` has a DNS record, the certificate
  covers it too; on a running site `sudo ieee nginx` widens the certificate without taking the site down, then writes
  the redirect.
- **Formal Persian across the public site, sign-in/sign-up, the user panel, SMS texts and error messages**, addressing
  the reader as «شما» (the admin and teacher panels are unchanged). «انجمن علمی-دانشجویی» is written with a hyphen
  everywhere; «لیست انتظار» is «فهرست انتظار»; «ادمین» shown to users is «مدیر سایت»; «پیدا نشد» is «یافت نشد». The
  home page's lead and the about page's story use the branch's own formal text; the «خبرها زودتر» perk is gone.
- **The council**: Ali Morsali (دبیر انجمن و رئیس شاخه, Branch Chair) joins, Amirkia Hajipour leaves, and the order is
  Sina, Ali, Arvin, Taymaz, Reza. `npm run db:content` applies this to a site whose council is still exactly as the
  earlier load left it; one already changed in the panel is left alone.
- **FAQs reworded.** `db:content` replaces an FAQ that still holds the earlier wording word for word
  (`FAQS_EARLIER` in `prisma/content-faqs.ts`); one edited in the panel stays as it is.
- **The networks' own marks** for Telegram, Instagram, LinkedIn and YouTube (`components/ui/BrandIcon.tsx`, filled,
  in the text colour) everywhere a link goes to a channel or a profile: the footer, the contact page, a publication's
  links, an event's share box, speaker, team and instructor profiles. The outline LinkedIn icon is gone from `Icon`.
- **YouTube channel** (`site.youtube`, `https://www.youtube.com/@IEEE_TBZ_UNI`): in the seed, the settings page, the
  footer and contact icons, and the organisation's structured data.
- **A tidier footer:** the name, «زیرمجموعهٔ بخش ایران IEEE», the address and e-mail on their own lines with icons;
  four columns (the branch, activities, useful links, and the policies, which moved out of the bottom line); and one
  bottom line, with the copyright on one side and Tab Studio and ArvanCloud on the other. The duplicate «تماس» is
  gone. In the English footer, links go to the English pages where there are some, and «Gallery» is listed.
- **The home page's membership steps** say sign-up asks for the university, major and year of entry (not the city).
- **News is signed by the branch.** A news post shows «تیم رسانهٔ انجمن» / "Media team" with the branch's mark, and its
  structured data names the branch, whoever typed it in. A blog post still shows its member.
- **Home page, «این ماه کجا باشی؟»:** only what's coming up or running. With nothing ahead it becomes «اخیراً
  برگزار شد», with the latest events held (up to four). A single event spans the row, with its photo beside the text.
- **Home page on a phone:** the circuit board is hidden; the first event comes right after the buttons and the awards.
- **Courses page:** the three promises of a video course (watch any time, a certificate, the member price) and the
  matching lead wait for the first published video course; until then the lead says they're coming and points to
  «خبرم کن».
- **Sign-up asks only what every account needs** (three steps: name, mobile and e-mail; education; review). The
  national code, birth date and residence are asked in the membership request, and only when they aren't given yet.
  A profile now counts as complete with its education. On the profile page those fields are optional, and they no
  longer count toward the completion percentage. `POST /me/membership` answers `membership_info_missing` with the
  missing items.
- **Refund rules:** a published course is fully refunded within 7 working days if less than 20% of its lessons
  (free previews aside) were watched, and an approved refund is paid within 7 working days.
- **Social links are icons** (Telegram, Instagram, LinkedIn) in the footer, on the contact page, under a publication
  and in an event's share box. Each keeps its name for screen readers and as a tooltip. The icons are generic (a
  paper plane, a camera), not the brands' logos.
- **Claims the site can't back up are softened:** «پرطرفدار» / "Most popular" on the gold package is now «پیشنهاد
  ما» / "Our pick"; "the best engineering students" is now "active engineering students"; IEEE is "about 500,000
  members". The gold package offers the CVs only of volunteers who agree to share them.
- **The refund answers** in the courses and events questions now give the same rules as `/refunds`.

### Fixed
- **`ieee install` stopped at «firewall» on a fresh Ubuntu 24.04** (ArvanCloud image): the SSH-port lookup
  (`sshd -T | awk …`) failed under `pipefail` and ended the install. It now falls back to 22, and a domain with no DNS
  record gets the intended message instead of the same kind of silent stop.
- **A picture that fails to load no longer shows the browser's broken-image icon.** A cover shows its striped
  placeholder; other pictures stay invisible in their box. Screen readers still read their text.
- **Professor Jabehdar translated his textbooks; he didn't write them** (his own words at the ceremony). The event
  page and his speaker bio said «مؤلف». `db:content` corrects rows that still have the old text.
- **The old terms page said the national code was for certificates and that the theme was kept in a cookie.** Neither
  was true; the new pages say what the code does.
- **The gallery viewer's picture had no text when it had no caption**; it is now «عکس ۳» / "Photo 3". An exam
  question's picture is «تصویر سؤال».
- **Sara Mohammadi's English headline in the demo** described someone else.
- **`ops/ieee install` could overwrite itself.** On a server where `/usr/local/bin/ieee` was still a symlink to the
  script, writing the new wrapper went through the link into `ops/ieee`. The old file is now removed first.
- **Accessibility: the member rows in the panel.** Their buttons had a label that left out the name shown on them
  (axe, «label-content-name-mismatch»). The words for screen readers now sit inside the button, before the name.
- **The event page sent its English description to the browser.** The registration box received it along with the
  Persian description it already left out; both now stay on the server.
- **Docker could not install on an empty database.** `db-hardening.sql` revoked rights on `audit_logs` before any
  migration had created it, and stopped. Those revokes now skip tables that don't exist yet. The Docker migrate step
  also runs `scripts/migrate.js`, as the docs require, instead of a bare `prisma migrate deploy`.
- **`env:init --prod` wrote a file production refused.** It left `VOD_DRIVER=local` from the example, which serves the
  plain MP4. It now writes `hls`. It also takes `--domain`, `--api-domain` and `--out` instead of a fixed domain.
- **The nightly backup kept only the database.** The documented cron line pointed at a wrong path and had no
  `DATABASE_URL`. `backup.sh` also looked for `backend/uploads` relative to the folder cron starts in, so uploads and
  videos were skipped without a word. Both scripts now find the folders from their own location, and say so when a
  folder is missing.
- **CI: API tests (redis).** «Finishing twice at the same moment» counted the SMS before the queue had sent it.

### Removed
- **`database/ieee-site-v14.sql`.** It was 21 schema versions behind and nothing used it. `npm run db:schema` replaces
  it.

- **Printed membership cards** (migration `26_member_cards`, schema v35; panel «کارت‌های عضویت», `/admin/cards`).
  - **Artwork.** The designer's SVGs are the card (`backend/assets/card`, the sample member taken out). The server
    draws each member's name, major, student id, validity, serial, notice, photo and QR on top (sharp/Pango,
    Vazirmatn). The color is the card's: gold, emerald for graduates, silver, blue. Output: 1012×627 PNG (CR80 at 300
    dpi), front and back.
  - **Settings.** The domain printed on cards and in their QR, and the date new cards are valid until. Issuing is
    closed until both are set; a preview works earlier, marked SAMPLE. Changing the domain after cards are printed
    shows how many point to the old one.
  - **Photo.** The member sends a passport-style photo from «عضویت». It is normalized to 3:4 and kept in private
    storage. An admin approves it, or rejects it with a reason the member sees.
  - **Issuing.** A serial is the color's prefix and five digits (`GD-48213`). What is printed (name, major, student
    id, photo, domain, validity) is stored with the card, so reprinting prints the same card. One active card per
    member: issuing again revokes the old one. Revoking needs a reason and takes the RFID chip back. A refunded
    membership revokes its card.
  - **The panel.** It shows members with no card, photos to review, and issued cards with what makes each out of date
    (expired, another color now, the old domain). Each card's front/back PNG, or a ZIP of several, goes to the
    printer.
  - **The member.** They see their card's status and a digital copy they can save.
  - **The QR.** It opens `/c/<serial>/<signature>`; the HMAC signature stops anyone walking the serials. The page
    says whether the card is valid, expired or revoked, and the member's tier now. Staff signed in also get the photo
    on the card, the student id and a link to the member.
  - Tests: `backend/test/member-cards.e2e-spec.ts`, UI `21-member-cards`.
- UI tests are steadier. The sign-in helper waits out the OTP resend interval once, when `register()` has just sent a
  code to the same phone. Spec 19's `play()` retries a start interrupted by the player swapping its source.
- **Member tiers** (migration `25_member_tiers`, schema v34). Every member has an activity tier: blue → silver →
  gold, and a new member starts blue. An admin moves a member between tiers from the member panel and must give a
  reason. The history keeps who, when, why and the source (`admin` now; `points` once tasks exist). The members list
  shows the tier and filters by it, and the CSV has it. Applying again after a membership ended starts at blue.
  - Graduate members (master's or PhD, from the education fixed at approval) are recognised automatically.
  - Each tier, and being a graduate, has a percent off courses and events, set in the panel (`PUT
    /admin/memberships/tier-discounts`; public `GET /membership/tier-discounts`).
  - The percent comes off the member price and is rounded down to a whole 1,000 toman. A member who is both gets the
    larger one. A discount code applies after it.
  - An event or a course can switch it off ("تخفیف سطح اعضا").
  - A registration or an enrollment records the tier and the amount it got (`member_tier`, `tier_off`). The checkout
    shows the line, and the member's membership page shows their tier, their discount and every tier's.
  - Test: `backend/test/member-tiers.e2e-spec.ts`, UI `20-member-tiers`.
- Content (`npm run db:content`): the council on the home page and /about (Sina Fakhri, Reza Aliakbari, Taymaz
  Mahdizadeh, Arvin Saghafi, Amirkia Hajipour, with their roles and photos from `media/team`) and the Instagram and
  Telegram links of the footer and contact page. Like the rest of it, nothing an admin has already set is overwritten.
- **SEO, GEO and AEO, phase 2** (migration `24_faqs`, schema v33):
  - frequently asked questions at the bottom of /about, /courses and /events (the unfiltered first page only), as
    disclosure widgets whose answers are in the HTML, with schema.org `FAQPage`. Edited in «صفحه‌های سایت» →
    «سؤال‌های پرتکرار» (per page, ordered, hide without deleting; `content.manage`, audited); `GET /faqs?page=`.
    `db:content` writes the first questions (`prisma/content-faqs.ts`, every answer taken from the site and /terms)
    into a page that has none.
  - a page for each speaker and instructor, `/speakers/:id`: photo, headline, bio, LinkedIn, the courses they teach
    and the events they spoke at (upcoming and past, roles together), with `ProfilePage`/`Person` data. Names on
    course and event pages link to it; the course's `instructor` data carries its URL; listed in the sitemap once
    the speaker has a public course or event (no bio, course or event: `noindex`).
  - the about page and /llms.txt mention the podcast once there's a podcast with a published episode.
  - tests: `backend/test/faqs-speakers.e2e-spec.ts` (3), two more in `e2e/specs/20-seo.spec.ts`.
- **SEO, GEO and AEO, phase 1** (migration `23_persian_letters`, schema v32):
  - structured data: `Organization` (raster logo `brand/logo.png`, the University of Tabriz and IEEE as parents,
    address, founding year, email, official profiles, faculty advisor) and `WebSite` with site search on the home
    page; `AboutPage` on /about; a `BreadcrumbList` with every visible breadcrumb (the shared `Breadcrumb` component).
  - new settings in «معرفی انجمن»: a one-or-two-sentence description and the faculty advisor (shown on /about), and
    the branch's page on the IEEE site (search engines only).
  - `/llms.txt` for AI assistants: what the branch is, the facts from the settings, the site's sections, upcoming
    events, courses and the latest posts. robots.txt names the AI crawlers (OpenAI, Anthropic, Perplexity, Google,
    Apple, Common Crawl) and allows them the public pages.
  - RSS feed of news and blog posts at `/news/feed.xml`, announced in every page's head.
  - icons: PNG favicon, `apple-touch-icon`, a web app manifest with 192/512 and maskable icons.
  - Search Console / Bing verification codes from the site's env (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`,
    `NEXT_PUBLIC_BING_SITE_VERIFICATION`).
  - Arabic ي/ى/ك are stored as Persian ی/ک (every text field, post bodies, search and list filters), so a search finds
    a title whichever keyboard typed it; migration 23 converts what's already stored (logs untouched; a unique column
    where both spellings exist is skipped and reported).
  - tests: `backend/test/persian-text.e2e-spec.ts` (2), `e2e/specs/20-seo.spec.ts` (3).
- **Secure course playback, phase 1** (migration `20_playback_sessions`, schema v29). Every play of a lesson by a
  signed-in viewer is a playback session (IP, browser, start, last activity):
  - one stream at a time per student: a new playback ends the open one (advisory lock namespace 4); its links and its
    heartbeat are refused with `playback_replaced`, and that player offers «پخش در این دستگاه». Free previews and the
    course's own staff aren't limited. `GET /me/playback/:id` tells a player why its stream stopped.
  - stream links are tied to the session (they stop when it ends) and last 2 h; presigned S3 links 30 min.
    `Cache-Control: private, no-store` on the stream.
  - a moving watermark: the viewer's name, masked phone (`0912•••4567`) and the session's 12-letter code. Full screen
    always takes the player's frame, so the watermark comes along (the bare video or the provider's frame going full
    screen is moved to it; on iPhone the page draws its own full screen). Removing, hiding, emptying, shrinking or
    fading it stops the video. No picture-in-picture, casting or download button.
  - terms: a «دوره‌های ویدیویی» section (personal use only, no downloading or sharing, one stream per account, what
    is recorded and what happens on a breach).
  - tests: `backend/test/playback.e2e-spec.ts` (9) and `e2e/specs/19-secure-player.spec.ts` (3).
- **Secure course playback, phase 2: encrypted HLS** (migration `21_hls_assets`, schema v30). With `VOD_DRIVER=hls`
  (the production default; `local` is refused in production) an uploaded lesson video is turned by ffmpeg into
  360p/720p/1080p HLS with 6-second segments encrypted with AES-128 (queue `vod.hls`, one conversion at a time), and
  the MP4 is deleted. Existing MP4 lessons are converted after start-up; a replaced video keeps playing until the new
  one is ready. Segments are public files (fine behind a CDN); the key (encrypted with `PII_KEY`) and the playlists
  are in the database. Each viewer gets their own playlists from `/api/media/hls/<token>/…`; the key needs an open
  playback session, the same account signed in, a 10-minute link, and at most 40 requests per session. Player links
  now go through the site's own `/api` (`APP_URL`) so the sign-in cookie comes along. hls.js caps the quality at the
  player's size. The API's Docker image installs ffmpeg (`FFMPEG_PATH` / `FFPROBE_PATH`). Tests:
  `backend/test/hls.e2e-spec.ts` (6, skipped without ffmpeg); UI specs pass with `E2E_VOD_DRIVER=hls`.
- **Secure course playback, phase 3** (migration `22_playback_blocks`, schema v31):
  - lesson attachments are stored privately; `POST /admin/uploads/attachment` returns a `private:attachments/…`
    reference, and students download through `GET /me/attachments/:id` (enrolled, the course's staff, or a
    free-preview lesson; 404 for anyone else; on S3 a 60-second link made for that request). Attachments from before
    are moved to private storage on start-up.
  - «ویدیوی دوره‌ها» tab in «امنیت و گزارش‌ها»: the account and playback behind a watermark code
    (`GET /admin/playback/lookup`, audited), accounts that look shared in the last 24 hours / 7 days (distinct
    networks, addresses, browsers, take-overs: `GET /admin/playback/suspicious`), one account's playbacks, and the
    blocked list. `security.view` to look, `security.manage` to act.
  - stop an account's open playbacks (`POST /admin/playback/users/:id/revoke`) or block it with a reason
    (`PUT|DELETE /admin/playback/users/:id/block`): a blocked account gets `playback_blocked` for paid lessons and
    attachments. All audited (`playback.*`).
  - tests: `backend/test/attachments-abuse.e2e-spec.ts` (10).
- **Correcting a member's education.** After approval the member's university, faculty, major, student id and entry
  year were already locked by the API, but the site didn't show it and an admin had no way to fix a mistake. The
  profile now shows those fields read-only with a note saying why. The member panel has «اصلاح اطلاعات تحصیلی» for
  approved members (`PUT /admin/users/:id/education`, `members.review`).
- Admin payments know about membership fees: the «فقط حق عضویت» filter (`purpose=membership`), the «حق عضویت» label
  and what a refund does (the membership is cancelled and the member may apply again).
- UI test `18-voters-education-refunds`: election voter rules (faculty, entry years, the validation), an ineligible
  member told why (the API refuses too), the education lock and an admin's correction, then the vote; refunding a
  membership fee; an accepted article placed in an issue and listed on the issue's page. Spec 16 can run again after
  a failed attempt.
- UI tests: `E2E_BROWSER=msedge` (or `chrome`) runs them in the browser installed on the machine, for when Playwright's
  Chromium can't be downloaded.
- Content (`npm run db:content`): the tribute to Professor Parviz Jabehdar Maralani (25 Azar 1405) as one event in two
  parts (Dr. Jawad Salehi's talk “Towards Future Quantum Internet” in the Garnet hall, then the ceremony in the Kahroba
  hall) with its 8 speakers, a news report and a 23-photo album linked to the event (`media/jabehdar-1405`).
- **Paid membership** (migration `18_paid_membership`, schema v27). Signing up stays free; membership now has a
  one-time fee set by an admin on the members page (`PUT /admin/memberships/terms`: the fee, the charity's percent
  and, once decided, its name; `GET /membership/terms` is public). Most of it pays for the member's RFID card, the
  percent goes to a charity.
  - An approved request becomes «منتظر پرداخت» (`awaiting_payment`) with the fee and percent of that day fixed on
    it; `POST /me/membership/pay` goes through the bank (payment purpose `membership`), and paying makes the member
    (SMS). With no fee set, approval alone is enough, as before. Members approved earlier stay members.
  - A refunded fee ends the membership (`cancelled`); they may apply again.
  - The member's RFID card: `PUT /admin/memberships/:id/card` (UID in hex, one card per person), shown on their
    membership page.
  - `GET /admin/memberships/report`: fees collected, the charity share (each at its member's own percent), cards
    still to hand out — shown above the members queue.
- **Articles for the publication** (migration `19_article_submissions`, schema v28). Any signed-in user sends an
  article from «پنل کاربری › مقاله‌ها»: PDF or Word `.docx` up to 20 MB (`POST /me/uploads/article`; a Word file is
  recognised by its contents, and one with macros or ActiveX is refused), kept private like other user uploads.
  - New permission `articles.review` (admin and content editor): «مقاله‌های ارسالی» in the panel, with a badge.
    Reviewers move an article to reviewing / revision / accepted / rejected (a note for the author is required for
    revision and rejection) and the author is texted each time; a revision lets the author send a new version.
  - An accepted article is placed in an issue and listed (title and authors) on that issue's page.
  - At most three open articles per person; the author may withdraw one while it is with the editors.
- **Who may vote, per election** (migration `17_election_rules`, schema v26): besides «members only», an admin can
  limit voting to some faculties, majors and entry years («چه کسانی رأی می‌دهند» on the election page). They are
  read from the education fixed when the membership was approved: a member can no longer change it
  (`education_locked`); an admin corrects it (`PUT /admin/users/:id/education`). Frozen once voting starts; the
  public page states the rules and tells an ineligible member why. Candidates are still added by an admin.
- **Elections can be hidden from the whole site** («نمایش انتخابات در سایت» on the admin elections page,
  `PUT /admin/elections/site`, setting `elections.enabled`): when off, the election pages and API answer 404, the
  sitemap, menus, footer, home section and every «حق رأی» line disappear. The panel keeps working.
- **Naming:** the association is both an IEEE student branch and a student scientific association of the
  university. The formal name «انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز» is used in formal places
  (about, footer, terms, certificates, structured data); «IEEE دانشگاه تبریز» and «انجمن» in running text. The about
  and terms pages explain the two roles.

### Changed
- **The site gets only real data.** The made-up content (sample events, news, courses, team, the users
  `09900000001…08`, sample links) moved from `backend/prisma` to `e2e/fixtures/seed`: only the UI tests load it, into
  their own database. `db:demo`, `db:demo-en` and `db:demo-instructor` are gone; a database is set up with `db:seed`
  (reference data and the super admin) and `db:content` (the branch's real content).
- **Signup / profile: the specialization (گرایش) comes after the degree** and is asked only from a master's on;
  associate and bachelor students have none. The API drops a specialization sent with a lower degree.
- «عضویت رایگان» is gone from the site: it now says signing up is free and membership has a one-time fee.
- Editing an election from its main form keeps the voter rules (they were reset when left out).
- **Pre-selling a course** (migration `16_course_presale`, schema v25). An admin can sell a «به‌زودی» video course
  before it's published, with the day it's promised for (`POST /admin/courses/:id/presale`; the price must be set,
  and it can't then drop to 0 or turn in-person). The card, page and checkout say «پیش‌خرید» and show the day.
  - Buyers pay as usual but can't watch until it's published; my courses, the account home and the payment result
    page show it as pre-bought (no player link).
  - Until it's published a buyer may ask for a full refund from the course page (and take the request back).
    Finance gets a «درخواست بازپرداخت» tab on the payments page (with a sidebar count) and refunds with the usual
    button, the reason already filled in.
  - The instructors' shares of these sales are held: they become payable `EARNINGS_HOLD_DAYS` after the course is
    published (the instructor's earnings page says «بعد از انتشار دوره» until then).
  - SMS to the buyers when the day is moved later, once when it has passed without publishing (an hourly check on
    the queue worker; those courses are marked late in the panel and counted in the «دوره‌ها» badge), and when the
    course is published for the first time.
  - A pre-sold course (or one with buyers) can't be taken off the site.

### Fixed
- Editing one entry year of an election's voter rules is checked against the other one stored (`voter_years`),
  instead of failing on the database constraint.
- A refunded membership fee also frees the member's RFID card (it was left on the cancelled membership).
- Pre-sale shares: a payment settling at the moment its course is first published could leave the instructors'
  shares held forever; the payment now reads the course under a share lock, so publishing waits for it.
- A once-per-person course discount code could be used twice: since an unpaid enrollment no longer counted as a
  use (so that starting the same course over works), a person could start two courses with one code and pay for
  both. Only that course's own unpaid attempt is left out now; an unpaid enrollment in another course still holds
  the code.
- The site server's key (`X-Site-Key`) lifted every per-IP limit, sign-in and SMS codes included: a leaked key
  would have allowed unlimited password and code guessing. It now counts only on reads (GET/HEAD), which is all the
  site server sends; the test that sent a burst of logins with the key now expects them to be limited.
- Four follow-ups from the phase 3 review (`logic.e2e-spec.ts` › follow-ups, 7 cases, all failing before). Migration
  `15_exam_key_shown` (schema v24).
  - **A lesson whose video length couldn't be read** no longer stops the course from ever completing: it doesn't
    count until its length is known. The curriculum editor shows «مدت نامعلوم» and asks for the length in minutes; a
    measured length is never replaced. A student who was stuck completes the next time they open a lesson.
  - **The answer key and more attempts:** a student who has seen the right answers (after their last attempt) gets
    no new attempt when the limit is raised later. The exam editor says so under «دفعات مجاز».
  - **minTeamSize is enforced:** a team with fewer confirmed members than the minimum gets no score (it can still be
    disqualified, or its score emptied); the results page marks it «تیم ناقص», its members see how many are missing,
    and the leader gets an SMS when a member's leaving makes it incomplete. The demo's RoboTabriz teams now have two
    members each (the event's minimum).
  - **Invites follow their inviter:** an invite can only be accepted while the person who sent it could still give
    that role (account active, may hand out roles, holds every permission the role has). The invite page says so.
- Logic and concurrency review (phase 3; `backend/test/logic.e2e-spec.ts`, 20 cases, most of them failing on the code
  before). Migration `14_earnings_per_payment` (schema v23).
  - **Instructor shares after a refund:** a student refunded and buying the course again got no share for the
    instructor (shares were keyed by enrollment, and the enrollment row is reused). They're keyed by payment now.
  - **Waitlist order:** raising the capacity left the waitlist waiting while newcomers took the new seats. Saving the
    event now promotes it, and every registration serves the waitlist first, also when the waitlist was turned off
    meanwhile (that only stops new people joining it).
  - **A registration racing a cancel:** the event is read again under the registration lock (cancelling takes it
    too), so a registration that started before the cancel can't be confirmed, or paid, on a cancelled event.
    Cancelling also gives unpaid holds their discount use back.
  - **Paid in person:** an organizer confirming a registration closes its open online payment, so the person can't
    be charged again by finishing it.
  - **Teams:** when the leader leaves, the longest-standing member leads (and gets the invite code, by SMS); a team
    everyone left is removed so its name is free again, unless it already has results.
  - **Scores:** emptying a score removes the entrant from the round (saving 0 still ranked them); a round's name
    applies to the whole round; two judges saving at once no longer collide (409); a participant whose registration
    was cancelled drops off the public board.
  - **Double clicks and double scans:** one ticket scanned twice at once, «issue certificates» pressed twice, «start
    exam» pressed twice, a submission sent twice, two reviewers approving a course at once, finishing a course from
    two tabs: each now has one result and no error (one check-in, one certificate per person, one attempt, one
    submission, one «published» SMS, one completion certificate and SMS).
  - **Withdrawn submissions:** an organizer's decision arriving at the same moment no longer turns a withdrawal back
    into «accepted».
  - **Enrolling again after an abandoned payment:** the discount code no longer counts as already used, and the old
    unpaid payment is closed.
  - **Elections:** once voting has begun, a candidate's name, account, details and ballot position can't be edited
    and a candidate can't be deleted (only the statement and photo can change); edits and deletions are audited.
  - Check-in's «next session today» uses Tehran's day.
- Security review v17 (SECURITY.md has the table):
  - The site's server is no longer one IP to the API's rate limits. Its requests carry `X-Site-Key`, a hash of
    `REVALIDATE_SECRET`, and aren't counted per IP. Requests made for one visitor send the visitor's IP instead.
    Page floods are now limited by nginx `limit_req` (SETUP.md).
  - Certificate lookups: at most 30 per visitor in 10 minutes, since the codes are sequential. The page says so.
  - Deleting a lesson attachment or a gallery video no longer removes a file (MP4, poster) that another item still
    uses. Deleting a video no longer clears the album cover when another video has the same poster.
  - Gallery clips and lesson attachments that were uploaded but never saved are swept like other unused uploads.
  - The «خبرم کن» list shows phone numbers and e-mails to admins only; the instructor sees the names.
  - CSV exports also defuse a formula after a leading tab or line break. The instructor's student CSV uses the same
    escaping as the admin exports.
  - A blank value in `.env` means unset. `FRONTEND_REVALIDATE_URL=` as written by `env:init` no longer stops the API,
    and a blank limit no longer means "no limit".
  - Issues and episodes published between 00:00 and 03:30 Tehran time got the previous day's date. The date, and the
    check that shows them, now use Tehran's date.
- A UI and privacy review of every page (visitor, member, instructor, admin; phone and desktop; measured in the
  browser: overflow, names and labels, target size, text contrast, console errors). Found and fixed:
  - **«·» between facts beside Persian digits read as a zero** («بخش ۲ · ۱۰ درس» looked like «بخش ۲۰۱۰ درس»); Persian
    text now uses «،» (page titles «—», labels «:»). English text keeps «·». The home page takes it from its locale.
  - The signup page was 240px wider than a phone (a flex column that couldn't shrink).
  - The latest issue's drawn cover on a magazine's archive page: its text took the grey of the card's date line
    (1.25:1 on blue, nearly invisible); the date line has a class of its own now.
  - Copper text on its own tints was 3.9–4.3:1; `--copper` is now #a04a0d (4.7:1 or more). The sponsor tiers'
    silver was 4.4:1 (now `--muted`) and bronze under 3:1 in the dark theme (now has a dark value).
  - Small targets (WCAG 2.5.8, 24px): breadcrumbs in the panel and on the site, the panel boxes' header links,
    «نمایش» on a member's identity number, the banner's second link and the instructor's LinkedIn icon now have a
    24px target without changing how they look.
  - Every hidden file input has a name (they're opened by buttons; tests and assistive tech can address them).
  - On a phone, the event and post editors' save button was below the whole form: unsaved changes now show a bar
    at the bottom of the screen with the save button (only when the panel is one column wide). The post editor
    turns one column by the panel's width, like the event editor.
  - The panel's recent activity shows the same thing done several times in a row once, with a count.
- Privacy: a participant's own submissions no longer say which staff account reviewed them (an explicit list of
  fields instead of the whole row); an invite shows only the last four digits of the invited number
  (`09*****1234`, was `0912***1234`).
- Migrations ran out of order on a fresh database: Prisma applies migration folders by their names as text, so
  `10_event_archive` ran before `2_content_rules` (harmless by luck; `11_` wouldn't have been). The folders are now
  zero-padded (`00_init` … `11_team_groups`). `npm run db:migrate` (now `scripts/migrate.js`) renames the old names
  in `_prisma_migrations` of an existing database first (same files, same checksums), so nothing is applied twice;
  on a new or already-renamed database it changes nothing. Both test harnesses apply migrations in Prisma's order,
  CI's schema check uses `db:migrate`, and a unit test fails if a folder name breaks the order again. Docker:
  `node scripts/migrate.js --no-generate`. Never run a bare `prisma migrate deploy` on an existing database.
- Banner links (`linkUrl`, `secondaryUrl`) accepted any text, e.g. `javascript:`; they now take only a page of the
  site (`/events/x`) or an http(s) address, like the new section links (`OptLink`).
- The public team list names the fields it sends instead of omitting the private ones, so a column added later
  stays private by default (and the response type no longer claims `email` and `userId`, which were never sent).
- Found by the typed responses: on the certificate check page a pre-site certificate may carry only an English
  name or title (the page handled it; its type didn't). Admin form fields, earnings and balances per status, course
  lesson/student counts, audit and security `details`, the dashboard's sections and the security summary's IPs now
  have exact types in the API instead of `any`, `string`-keyed maps or "maybe missing". The dashboard queries each
  section only for someone allowed to see it, in one block per section.
- English landing: the console error "Encountered a script tag while rendering React component" on switching to
  English. The script that marks the page English before the first paint moved from the /en layout (React never runs
  a `<script>` it renders on the client) to the root layout's `<head>`, where it checks the path.
- The real content in `db:content` (YOL, IEEE Day, Harekat, Science Night) has English titles and summaries, so it
  shows on /en, which only lists items with English text. On a database loaded earlier, the seed fills in the
  English fields that are still empty and leaves anything typed in the panel alone.
- UI tests: the site's data cache is cleared with every fresh test database, so pages no longer show rows left
  over from an earlier run.
- `db:migrate` now regenerates the Prisma client after applying migrations, and `test:e2e` regenerates it
  before running. After pulling a schema change without `npm install`, the stale client used to reject the new
  columns (`Unknown argument registrationRequired`). Open entry is now set only by an explicit
  `registrationRequired = false`, so a row read without that column can't refuse registrations.
- Replaced or deleted pictures (covers, pictures in posts, logos, team photos), magazine PDFs and podcast audio
  used to stay online at their old address. An hourly sweep now deletes uploads nothing refers to any more
  (`FileGc`; `npm run files:gc -w backend -- --dry-run` / `--now`). Files younger than 24 hours are kept.
- Home page: a featured news post stays in the big slot until another post is featured or the flag is removed;
  it used to drop off once four newer posts were published.
- Profile pictures are re-encoded like every other published image (512px square WebP, EXIF dropped): the
  uploaded file used to be published as it was, so a phone photo exposed the GPS position where it was taken.
  A file that only looks like an image (valid magic bytes, broken pixel data) is now refused with `bad_image`.
- Payouts: two parallel "create payout" requests can no longer put the same sales in two payouts; paying and
  cancelling a draft can't race; a refund on a sale inside a draft becomes a clawback on the next payout.
- Exams: the answer key is shown only after passing or after the last attempt, not after a failed attempt.
- Sessions: two tabs refreshing at once no longer log the person out (`409 refresh_raced`, retried by the site).
- Public pages: an API outage at build time no longer bakes empty pages into the ISR cache; they're rendered per
  request instead, and an outage at runtime shows a 503 page instead of an empty one.
- SMS are sent after the database transaction commits (and through the queue with Redis), never inside it.
- Production: the site's server-side requests to the API declare HTTPS, so pages render behind `FORCE_HTTPS`.
- Elections: publishing results is conditional, so two admins can't both mark winners.
- `backend/Dockerfile` referenced a workspace that no longer exists.

### Added
- **Courses announced before they're published («به‌زودی»)** (migration `13_course_announce`, schema v22). An admin
  switch on a draft or in-review course puts it on the site with its page and the whole planned syllabus (titles
  only), in the list, search and sitemap, with nothing to buy. Signed-in visitors press «خبرم کن» (and can undo
  it); publishing the course sends them one SMS with its link (`course_waitlist.notified_at`, so never twice). The
  admin course page lists who's waiting, with a CSV. Instructors with `courses.view_students` can read the list
  through the API. Announcing, and publishing, refresh the site's course pages at once.
- **In-person courses** (`courses.delivery`: `video` | `in_person`, set by admins). They're never published: they
  stay «به‌زودی» and their «خبرم کن» list is the pre-registration («پیش‌ثبت‌نام (بدون پرداخت)»). The card and page
  say «حضوری» and leave out the video facts. A course still to come with no price shows «هزینه بعداً اعلام می‌شه»
  and isn't listed under «رایگان».
- Content (`npm run db:content`): the courses of 1404–1405 as «به‌زودی» (MATLAB, LinkedIn, Raspberry Pi, ADS, CST
  introductory and advanced, two PLC courses; their recordings are uploaded from the panel), the in-person
  industrial electrics course with Pulse and the robotics course with Vira Fanavar Toral, the Resilient Cooling
  talk (Dey 1404) and the pharmaceutical automation seminar (Azar 1405), and the «رزبری‌پای چیست؟» article. Speakers
  are matched by name, so Dr. Sheikh Ahmadi is one speaker on three courses.
- Content: the Resilient Cooling talk's report with its album (9 photos, on the event page too); the branch named one
  of Iran's top student branches at the 23rd IEEE Iran Section annual meeting (15 Mehr 1405; news, album and a
  featured achievement); Dr. Jafar Sobhi's Entrepreneurship Award at the same ceremony.

### Fixed (content)
- The Resilient Cooling talk was moved to Yasham Hall (channel post 1097); the Raspberry Pi article went out on
  26 Azar 1404. `db:content` corrects both where a database still has the first values (`wrong`,
  `wrongPublishedAt`), and leaves them alone if they were edited in the panel.
- Videos in gallery albums (migration `12_gallery_videos`, schema v21), in the same ordered list as the photos. Two
  kinds: a link to a video on **Aparat** (its page, its embed link or just its id; played in Aparat's own player —
  no storage or traffic on our server, the way for long videos; YouTube is filtered in Iran), or an **MP4** uploaded
  here (`POST /admin/uploads/clip`, ≤300MB, served as it is with ranges, so short clips). An optional poster shows on
  the tile and can be the album's cover. The viewer plays a video in place; its keys and swipes stay with the
  player. Album cards say what's inside («۱۲ عکس · ۲ ویدیو»). The API takes only its own uploads (of the right
  kind) as a video or poster, and only aparat.com as a link; the database checks each kind has exactly its own
  source.
- Team sections of the admin's own choosing (migration `11_team_groups`, schema v20). The team page had exactly two
  fixed sections (council, secretaries); a section is now a row the panel manages (site pages → «تیم» → «بخش‌ها»): a
  committee, advisors, an earlier year's council. Each has a name (fa/en), its anchor on /about (`#council`), an
  optional line of introduction, an optional link beside its heading, whether its members appear on the home page,
  and smaller cards. Council and secretaries became two such sections with their anchors, links and look; every
  member keeps its section and order. A section with members isn't deleted (409 `group_has_members`; the database
  refuses too). A member moved to another section goes to its end.
- Team cards show the start of the member's introduction (three lines); «بیشتر» opens all of it. Whether the text
  runs longer is measured in the browser, so it works at every card width.
- Typed API responses. `npm run api:contract` now also writes `frontend/src/lib/api-responses.gen.ts`: what each of
  the 302 routes returns, read with the TypeScript compiler from the controllers' own return types and turned into
  its JSON form (ids and dates as strings). `frontend/src/lib/api-contract.check.ts` holds each of the ~105 response
  types the pages declare to its route, so a field the frontend reads that is renamed, removed, made nullable or
  retyped on the API fails `npm run typecheck`, naming the route; `api:contract:check` in CI fails when the file is
  stale. New code can use `Res<'GET /api/events/{slug}'>` directly. No hand-kept OpenAPI response DTOs: the types
  come from the code that builds the response, so they can't drift from it.
- Unit tests for the site (Vitest, `npm run test:unit -w frontend`; the root `npm run test:unit` and CI run both
  workspaces): event phases, series, the next-session date, Persian and English dates and prices, what the English
  home page shows, award lines, the home news order, the panel's event labels and the language script.
- Removing events. **Delete** (panel → event → "بایگانی و حذف") for an event that has gathered nothing: no
  registrations, certificates, submissions, scores or attendance. Its sessions, form, speakers, sponsors, staff and
  own discount codes go with it; news posts and albums about it stay, unlinked; the audit log keeps who did it.
  Anything with history can't be deleted (`409 event_has_history`, with the counts) and is **archived** instead
  (migration `10_event_archive`): once over, cancelled or never published, it leaves the site (page, lists, search,
  sitemap, album links) and the panel's list ("بایگانی" tab), keeps registrations, payments and certificate checks,
  and can be brought back. People who registered still see their ticket, without a link.
- Series (migration `9_event_series`): "سری چندقسمتی" and the number of parts in the event editor. Until every part
  has a session the event is in progress, not over: it stays under upcoming/ongoing, the site writes "قسمت ۱ از ۵
  برگزار شد" and "زمان قسمت بعد اعلام می‌شود", and the event page lists the parts still to come. Registration,
  certificates, discount targets and the admin dashboard follow the same rule (`events/series.ts`). YOL is a
  series of 5 parts; `db:content` turns the YOL event already in a database into one.
- Event lists and the home page are ordered by the next session (a series waiting for a date goes last). The big
  card on the home page goes to an event with a session running now, else a featured one, else the soonest. The
  latest event held closes the list when there's room, and is shown alone when nothing is coming up.
- Open-entry events (migration `8_walk_in_events`): "ورود آزاد، بدون ثبت‌نام" in the event editor. The site shows
  the time and place instead of a registration box and the API refuses registrations (`registration_walk_in`).
- The event page lists the news posts written about the event and its photo albums ("گزارش‌ها و عکس‌ها").
- `npm run db:content -w backend`: real site content shipped with the repo (`backend/prisma/content.ts`): the
  Harekat 1405 and Science Night 1405 news posts with their albums, the Science Night best-booth achievement, and
  the YOL talk series (open-entry event, first session with its speaker, report and album), and IEEE Day 2025
  (the celebration held with the Sahand University of Technology branch: event, report and album).
  Pictures go through the same pipeline as admin uploads; items that already exist are skipped.
- Indexes for every foreign key (migration `7_fk_indexes`); `npm run db:drift` checks schema and migrations agree.
- RBAC cache invalidation across API instances (Redis pub/sub).
- Request ids (`X-Request-Id`), JSON logs, an access log, `/api/health/live` and `/api/health/ready`.
- Docker images for the site and the API, `deploy/docker-compose.prod.yml`, `ops/backup.sh` / `ops/restore.sh`,
  `OPERATIONS.md`.
- The API contract: `backend/openapi.json` generated from the code, the frontend's request types generated from it,
  and a check that both are current.
- ESLint (flat config) and Prettier for every workspace, CI (GitHub Actions), commit conventions, `CONTRIBUTING.md`.

### Changed
- The course list is titled «دوره‌ها» (it lists in-person classes too). The UI tests' `apiAs` waits out the SMS
  code's resend cooldown when the same phone signed in a moment earlier.
- `GET /api/team` returns the sections in order, each with its `members` (`[{ slug, nameFa, …, members: […] }]`)
  instead of `{ council, secretary }`; sections with nobody in them aren't listed. Members take `groupId` (from
  `GET /api/admin/team-groups`) instead of `teamGroup`. The secretaries' anchor on /about is `#secretary`
  (was `#secretaries`).
- Controllers only route (permissions, parsing, the HTTP response); every query and rule is in a service. The 20
  controllers that still used Prisma were moved: their DTOs to `*.dto.ts`, their queries and helpers to services
  (new ones registered in their modules; Audit, Payments and Rbac got the methods in their existing services). The
  lint rule that refuses `this.prisma` now covers `src/**/*.controller.ts`. Routes, DTOs and the API contract are
  unchanged; all backend tests pass as before.
- The Persian and English home pages are one page (`components/home/HomePage.tsx`) with a locale per language
  (`components/home/locale.tsx`: words, formats, which field of an item is read, which items the English page lists).
  The two route files only hold their metadata. A change to the home page is now made once; screenshots of both
  pages before and after are pixel-identical apart from the running countdowns.
- A cancelled event is no longer listed as upcoming or ongoing: it goes with the past events whatever its date, and
  its own page still says it was cancelled. Editing, archiving or deleting an event also refreshes the gallery
  pages, which link to it.
- Home page (fa and en): the row of figures under the hero buttons (founding year, members, events held, awards)
  is gone. The About and Partnership pages still show them.
- The frontend loads data through TanStack Query (`lib/query.ts`) instead of `useEffect` + `useState`.
- The events and elections controllers are HTTP-only; their rules live in services.
