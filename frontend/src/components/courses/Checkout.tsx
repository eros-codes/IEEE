'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorText } from '@/lib/api';
import type { CourseDetail, Quote } from '@/lib/content-types';
import { TIER_LABEL } from '@/lib/tiers';
import { courseHref, learnHref, videoTime } from '@/lib/courses';
import { faDigits, formatJalali, isFree, toLatinDigits, toman } from '@/lib/fa';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormError, Input } from '@/components/ui/Form';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import styles from './Checkout.module.css';

export interface CourseQuote extends Quote {
  listPrice: string | null;
}

/** Review the order, add a discount code, accept the terms, then pay (or start right away when it's free). */
export function Checkout({
  course: c,
}: {
  /** presaleOn: a pre-sale (its promised day, or null when there's none yet) */
  course: { slug: string; titleFa: string; coverUrl: string | null; lessons: number; seconds: number; instructor: string | null; presaleOn?: string | null };
}) {
  const router = useRouter();
  const { status } = useAuth();
  const [quote, setQuote] = useState<CourseQuote | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [terms, setTerms] = useState(false);
  const [termsErr, setTermsErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const base = `/courses/${encodeURIComponent(c.slug)}`;

  useEffect(() => {
    if (status === 'guest') router.replace(`/login?next=${encodeURIComponent(`${base}/checkout`)}`);
    if (status !== 'user') return;
    let off = false;
    void (async () => {
      try {
        const d = await api<CourseDetail>(base);
        if (d.myEnrollment?.status === 'active') return router.replace(c.presaleOn !== undefined ? courseHref(c.slug) : learnHref(c.slug));
        const q = await api<CourseQuote>(`${base}/quote`, { json: {} });
        if (!off) setQuote(q);
      } catch (e) {
        if (!off) setFailed(errorText(e));
      }
    })();
    return () => {
      off = true;
    };
  }, [status, base, c.slug, c.presaleOn, router]);

  const apply = async () => {
    const v = toLatinDigits(code).trim().toUpperCase();
    if (!v) return setCodeErr('کد تخفیف را وارد کنید');
    setApplying(true);
    setCodeErr(null);
    try {
      setQuote(await api<CourseQuote>(`${base}/quote`, { json: { discountCode: v } }));
      setCode(v);
    } catch (e) {
      setCodeErr(errorText(e));
    } finally {
      setApplying(false);
    }
  };
  const remove = async () => {
    setCode('');
    setCodeErr(null);
    setQuote(await api<CourseQuote>(`${base}/quote`, { json: {} }).catch(() => quote));
  };

  const submit = async () => {
    setErr(null);
    if (!terms) return setTermsErr(true);
    setBusy(true);
    try {
      const r = await api<{ enrollment: { status: string }; payUrl?: string }>(`${base}/enroll`, { json: { discountCode: quote?.discount?.code } });
      if (r.payUrl) return window.location.assign(r.payUrl);
      // nothing to watch before a pre-sale is published: back to its page
      router.replace(c.presaleOn !== undefined ? courseHref(c.slug) : learnHref(c.slug));
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  if (failed)
    return (
      <div className={`wrap ${styles.page}`}>
        <FormError>{failed}</FormError>
        <Link href={courseHref(c.slug)} className={styles.back}>
          بازگشت به صفحهٔ دوره
        </Link>
      </div>
    );
  if (!quote) return <Loading />;

  const free = isFree(quote.amount);
  const memberOff = quote.isMember && quote.memberPrice !== null && BigInt(quote.memberPrice) < BigInt(quote.price) ? BigInt(quote.price) - BigInt(quote.memberPrice) : 0n;

  return (
    <div className={`wrap ${styles.page}`}>
      <div className={styles.top}>
        <h1>تکمیل خرید دوره</h1>
        <ol className={styles.steps} aria-label="مراحل خرید">
          <li className={styles.done}>انتخاب دوره</li>
          <li className={styles.now} aria-current="step">
            بررسی سفارش
          </li>
          <li>{free ? 'شروع دوره' : 'پرداخت'}</li>
        </ol>
      </div>

      <div className={styles.grid}>
        <div className={styles.col}>
          <section className={styles.panel} aria-labelledby="order">
            <h2 id="order">سفارش شما</h2>
            <div className={styles.item}>
              <Cover src={c.coverUrl} label="" className={styles.thumb} />
              <div>
                <strong>{c.titleFa}</strong>
                <span>{[c.instructor, c.lessons && `${faDigits(c.lessons)} درس`, c.seconds && videoTime(c.seconds)].filter(Boolean).join('، ')}</span>
              </div>
            </div>
            <dl className={styles.rows}>
              <div>
                <dt>قیمت دوره</dt>
                <dd>
                  {quote.listPrice && BigInt(quote.listPrice) > BigInt(quote.price) && <s>{toman(quote.listPrice)}</s>} {isFree(quote.price) ? 'رایگان' : toman(quote.price)}
                </dd>
              </div>
              {memberOff > 0n && (
                <div className={styles.off}>
                  <dt>تخفیف اعضای انجمن</dt>
                  <dd>−{toman(memberOff)}</dd>
                </div>
              )}
              {quote.tier && (
                <div className={styles.off}>
                  <dt>تخفیف سطح {TIER_LABEL[quote.tier.kind]}</dt>
                  <dd>−{toman(quote.tier.off)}</dd>
                </div>
              )}
              {quote.discount && (
                <div className={styles.off}>
                  <dt>
                    کد <span className="mono ltr">{quote.discount.code}</span>
                  </dt>
                  <dd>−{toman(quote.discount.off)}</dd>
                </div>
              )}
            </dl>
            <div className={styles.total}>
              <span>مبلغ قابل پرداخت</span>
              <strong>{free ? 'رایگان' : toman(quote.amount)}</strong>
            </div>
          </section>
          {quote.isMember ? (
            <p className={styles.memberNote}>
              <Icon name="users" size={18} />
              از آنجا که عضو تأییدشدهٔ انجمن هستید، {quote.tier ? `تخفیف اعضا و تخفیف سطح ${TIER_LABEL[quote.tier.kind]}` : 'تخفیف ویژهٔ اعضا'} به‌طور خودکار اعمال شد.
            </p>
          ) : (
            quote.memberPrice !== null &&
            BigInt(quote.memberPrice) < BigInt(quote.price) && (
              <p className={styles.memberNote}>
                <Icon name="users" size={18} />
                اعضای انجمن {isFree(quote.memberPrice) ? 'این دوره را رایگان دریافت می‌کنند' : `${toman(quote.memberPrice)} می‌پردازند`}.{' '}
                <Link href="/account/membership">درخواست عضویت</Link>
              </p>
            )
          )}
        </div>

        <section className={`${styles.panel} ${styles.payPanel}`} aria-label="پرداخت">
          {!isFree(quote.base) && (
            <div className={styles.code}>
              <label htmlFor="co-code">کد تخفیف</label>
              {quote.discount ? (
                <div className={styles.applied}>
                  <span className="mono ltr">{quote.discount.code}</span>
                  <span className={styles.ok}>
                    <Icon name="check" size={15} /> اعمال شد
                  </span>
                  <Button variant="ghost" onClick={remove}>
                    حذف
                  </Button>
                </div>
              ) : (
                <div className={styles.codeRow}>
                  <Input
                    id="co-code"
                    ltr
                    value={code}
                    placeholder="کد تخفیف"
                    maxLength={40}
                    invalid={!!codeErr}
                    aria-describedby={codeErr ? 'co-code-err' : undefined}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setCodeErr(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void apply();
                      }
                    }}
                  />
                  <Button variant="secondary" onClick={apply} loading={applying}>
                    اعمال
                  </Button>
                </div>
              )}
              {codeErr && (
                <span id="co-code-err" className={styles.err} role="alert">
                  {codeErr}
                </span>
              )}
            </div>
          )}

          {!free && (
            <fieldset className={styles.gateway}>
              <legend>روش پرداخت</legend>
              <label className={styles.gw}>
                <input type="radio" name="gw" checked readOnly />
                <span>
                  <strong>درگاه زرین‌پال</strong>
                  <small>همهٔ کارت‌های عضو شتاب</small>
                </span>
              </label>
            </fieldset>
          )}

          <div>
            <Checkbox
              checked={terms}
              invalid={termsErr}
              onChange={(v) => {
                setTerms(v);
                setTermsErr(false);
              }}
            >
              <Link href="/terms" target="_blank">
                قوانین
              </Link>{' '}
              و{' '}
              <Link href="/refunds" target="_blank">
                بازگشت وجه
              </Link>{' '}
              را خوانده‌ام و می‌پذیرم
            </Checkbox>
            {termsErr && (
              <span className={styles.err} role="alert">
                برای ادامه، پذیرش قوانین الزامی است
              </span>
            )}
          </div>

          {c.presaleOn !== undefined && (
            <p className={styles.presale} role="note">
              <Icon name="calendar" size={16} />
              {`این خرید یک پیش‌خرید است: دوره ${c.presaleOn ? `در ${formatJalali(c.presaleOn)} ` : ''}منتشر می‌شود و از همان روز قابل تماشا است. تا پیش از انتشار، هر زمان که بخواهید می‌توانید از صفحهٔ دوره کل مبلغ را پس بگیرید.`}
            </p>
          )}
          <FormError>{err}</FormError>
          <Button size="lg" full onClick={submit} loading={busy}>
            <Icon name={free ? 'play' : 'lock'} size={17} />
            {free ? 'شروع رایگان دوره' : `پرداخت ${toman(quote.amount)}`}
          </Button>
          <ul className={styles.trust}>
            {!free && (
              <li>
                <Icon name="shield" size={16} />
                پرداخت امن؛ اطلاعات کارت شما نزد انجمن ذخیره نمی‌شود
              </li>
            )}
            <li>
              <Icon name="play" size={16} />
              دسترسی دائمی {free ? 'پس از ثبت‌نام' : 'پس از پرداخت'}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
