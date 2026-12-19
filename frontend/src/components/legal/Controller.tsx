import Link from 'next/link';
import type { Settings } from '@/lib/content-types';
import { setting, settingEn } from '@/lib/content';
import { EN_NAME } from '@/lib/en';

export const FA_NAME = 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز';

/** Who runs the site and how to reach them, from the admin's settings (the same address and e-mail as the footer). */
export function Controller({ settings, en }: { settings: Settings; en?: boolean }) {
  const email = setting(settings, 'site.email');
  const address = en
    ? settingEn(settings, 'site.address', 'Faculty of Electrical & Computer Engineering, University of Tabriz, Tabriz, Iran')
    : setting(settings, 'site.address', 'دانشکدهٔ مهندسی برق و کامپیوتر، دانشگاه تبریز، تبریز');
  return en ? (
    <ul>
      <li>
        <strong>Who we are:</strong> the {EN_NAME} (the University of Tabriz’s IEEE Student Branch and student scientific association), part of the IEEE Iran Section.
      </li>
      <li>
        <strong>Address:</strong> {address}
      </li>
      {email && (
        <li>
          <strong>E-mail:</strong>{' '}
          <a href={`mailto:${email}`} className="ltr">
            {email}
          </a>
        </li>
      )}
      <li>
        <strong>Contact form:</strong>{' '}
        <Link href="/contact" hrefLang="fa">
          the contact page
        </Link>{' '}
        (in Persian)
      </li>
    </ul>
  ) : (
    <ul>
      <li>
        <strong>ما کی هستیم:</strong> {FA_NAME}، زیرمجموعهٔ بخش ایران IEEE.
      </li>
      <li>
        <strong>نشانی:</strong> {address}
      </li>
      {email && (
        <li>
          <strong>ایمیل:</strong>{' '}
          <a href={`mailto:${email}`} className="ltr">
            {email}
          </a>
        </li>
      )}
      <li>
        <strong>فرم تماس:</strong> <Link href="/contact">صفحهٔ تماس با ما</Link>
      </li>
    </ul>
  );
}
