import Link from 'next/link';
import type { CourseListItem } from '@/lib/content-types';
import { clock, courseHref, coursePrice, deliveryLabel, videoTime } from '@/lib/courses';
import { LEVEL_LABEL } from '@/lib/events';
import { faDigits } from '@/lib/fa';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import styles from './CourseCard.module.css';

export function CourseCard({ c }: { c: CourseListItem }) {
  const p = coursePrice(c);
  const who = c.instructors[0];
  return (
    <Link href={courseHref(c.slug)} className={styles.card}>
      <div className={styles.media}>
        <Cover src={c.coverUrl} className={styles.cover} />
        {c.comingSoon ? (
          <span className={styles.soon}>به‌زودی</span>
        ) : (
          c.delivery === 'video' && (
            <span className={styles.play} aria-hidden="true">
              <Icon name="play" size={20} />
            </span>
          )
        )}
        {c.seconds > 0 && (
          <span className={`${styles.len} mono`} dir="ltr" aria-hidden="true">
            {clock(c.seconds)}
          </span>
        )}
      </div>
      <div className={styles.body}>
        <span className={styles.kind}>{[c.level && LEVEL_LABEL[c.level], deliveryLabel(c), c.contentLang === 'en' && 'انگلیسی'].filter(Boolean).join('، ')}</span>
        <h3 className={styles.title}>{c.titleFa}</h3>
        {who && (
          <span className={styles.who}>
            {who.photoUrl ? <img src={who.photoUrl} alt="" loading="lazy" /> : <span className={styles.dot} aria-hidden="true" />}
            {who.fullNameFa}
            {c.instructors.length > 1 && ` و ${faDigits(c.instructors.length - 1)} مدرس دیگر`}
          </span>
        )}
        <span className={styles.facts}>
          {c.lessons > 0 && (
            <span>
              <Icon name="book" size={15} />
              {faDigits(c.lessons)} جلسه
            </span>
          )}
          {c.seconds > 0 && (
            <span>
              <Icon name="clock" size={15} />
              {videoTime(c.seconds)}
            </span>
          )}
          {c.hasCertificate && (
            <span>
              <Icon name="award" size={15} />
              {c.comingSoon || c.delivery === 'in_person' ? 'گواهی' : 'گواهی + آزمون'}
            </span>
          )}
        </span>
        <div className={styles.foot}>
          <span className={styles.price}>
            {p.old && <s>{p.old}</s>}
            <b className={p.free || p.memberFree ? styles.free : p.tbd ? styles.tbd : undefined}>{p.main}</b>
            {p.member && <small>{p.member}</small>}
          </span>
          <span className={styles.go}>{!c.comingSoon ? 'مشاهدهٔ دوره' : c.delivery === 'in_person' ? 'پیش‌ثبت‌نام' : c.presale ? 'پیش‌خرید' : 'خبرم کن'}</span>
        </div>
      </div>
    </Link>
  );
}
