import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDoc, type LegalSection } from '@/components/legal/LegalDoc';
import { Controller } from '@/components/legal/Controller';
import { LEGAL_UPDATED } from '@/components/legal/dates';
import { getSettings } from '@/lib/content';
import { featuresFrom } from '@/lib/features';
import { EN_NAME } from '@/lib/en';
import type { Settings } from '@/lib/content-types';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: `The terms for using the ${EN_NAME} website: accounts, events, video courses, membership, the magazine, certificates and payments.`,
  alternates: { canonical: '/en/terms', languages: { fa: '/terms', en: '/en/terms', 'x-default': '/terms' } },
};

/** A translation of /terms, section for section (same anchors); change both together. */
const sections = (settings: Settings, elections: boolean): LegalSection[] => [
  {
    id: 'about',
    title: 'About these terms',
    body: (
      <>
        <p>
          By creating an account or using the site’s services (registering for an event, buying a course, applying for membership and so on) you accept these terms. How your data
          is used is set out in the <Link href="/en/privacy">privacy policy</Link>, the rules for getting money back in the <Link href="/en/refunds">refund policy</Link>, and
          cookies in the <Link href="/en/cookies">cookie policy</Link>; all three are part of these terms.
        </p>
        <Controller settings={settings} en />
      </>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <p>
        Creating an account is free and uses your own mobile number. Each person has one account; enter correct details (certificates are issued in this name) and don’t let anyone
        else use your account. You are responsible for what is done with it. An account created with false details or used for misuse may be deactivated.
      </p>
    ),
  },
  {
    id: 'events',
    title: 'Events',
    body: (
      <p>
        Registering for an event follows the conditions on that event’s page (capacity, price, member price, teams and so on). Each registration’s ticket and QR code are personal
        and are scanned at the door on the day. The branch may change an event’s time or place or cancel it; if so, it tells you by text message and the{' '}
        <Link href="/en/refunds#events">refund policy</Link> applies. Photos and videos may be taken at events and published on the site and the branch’s channels; if you don’t
        want your face published, tell the photographer or the staff, and if a photo of you has been published that you don’t want, ask through the{' '}
        <Link href="/contact" hrefLang="fa">
          contact form
        </Link>{' '}
        for it to be removed.
      </p>
    ),
  },
  {
    id: 'courses',
    title: 'Video courses',
    body: (
      <>
        <p>
          Buying a course gives you permission to watch its videos personally, only with your own account and only on the site. The videos and attachments belong to the instructor
          and the branch; downloading, screen-recording, republishing, selling or giving them to anyone else (even part of a lesson), and several people using one account, are not
          allowed.
        </p>
        <p>
          Each account plays video on one device or tab at a time; starting playback on another device stops the first. The video shows your name, part of your mobile number and a
          playback code. If a video is found outside the site, or there are signs of an account being shared, the branch may close that account’s access to courses without a refund
          and, if necessary, take legal action.
        </p>
        <p>A course announced as “coming soon” and bought before it is published can’t be watched until it is published; until then you can get all your money back.</p>
      </>
    ),
  },
  {
    id: 'membership',
    title: 'Membership and the statute',
    body: (
      <>
        <p>
          We are both an IEEE Student Branch (part of the IEEE Iran Section) and the student scientific association of the University of Tabriz; “membership” means membership of
          this branch and is separate from membership of IEEE itself. A membership application is reviewed by the staff and becomes active once the one-time membership fee is paid.
          The branch sets the fee and shows it on the membership page; most of it pays for the RFID membership card, and a share, stated on the same page, goes to charity. The fee
          and the charity share are those shown on the day your application is approved. Members approved before a fee was set remain members.
        </p>
        <p>
          Approved members receive a membership card and pay the member price for courses and events that have one
          {elections
            ? '; in council elections they may also vote if they meet that election’s conditions (for example, faculty or year of entry). The branch announces the candidates'
            : ''}
          . Education details are recorded when membership is approved and can afterwards be corrected only on request to the staff. If the membership fee is refunded, the
          membership is cancelled and you may apply again.
        </p>
        <p>
          By accepting the statute, members undertake to behave respectfully at the branch’s events and spaces, not to enter false details, and not to let anyone else use their
          account or membership card. For a breach, the council may cancel the membership.
        </p>
      </>
    ),
  },
  {
    id: 'articles',
    title: 'Sending an article to the magazine',
    body: (
      <p>
        Any user can send an article to the magazine from their account as a PDF or Word file (.docx, up to 20 MB; files with macros are not accepted). The magazine team reviews
        it, and every change of status (under review, changes needed, accepted or rejected) is sent by text message. An accepted article is listed with its title and authors on
        that issue’s page. By sending an article you confirm that it is your own work (and your co-authors’), that it does not infringe anyone else’s rights, and that you allow it
        to be published in the magazine.
      </p>
    ),
  },
  {
    id: 'certificates',
    title: 'Certificates',
    body: (
      <p>
        Every certificate has a unique code that anyone can check on the <Link href="/en/certificates">certificate check</Link>, which shows only the name, the event or course and
        the date. A certificate issued by mistake or through a breach, or for a course that was refunded, is revoked and shown as revoked. The branch’s certificates certify
        attending or completing an event or course; they are not university degrees or official certificates of IEEE itself.
      </p>
    ),
  },
  {
    id: 'payments',
    title: 'Payments',
    body: (
      <p>
        Prices are in tomans and are the amount shown before you pay. Payments go through the Zarinpal gateway, and the branch never sees your full card number or PIN. The rules
        for cancelling and getting money back are in the <Link href="/en/refunds">refund policy</Link>.
      </p>
    ),
  },
  {
    id: 'content',
    title: 'The site’s content',
    body: (
      <p>
        The text, photos, videos and design of this site belong to the branch or their owners. You may quote news with credit and a link to this site; ask permission for any other
        use of photos and videos. The IEEE name and logo belong to IEEE and are used by the branch as an IEEE Student Branch. If you believe something on the site infringes your
        rights, tell us through the{' '}
        <Link href="/contact" hrefLang="fa">
          contact form
        </Link>{' '}
        so it can be reviewed and, if necessary, removed.
      </p>
    ),
  },
  {
    id: 'limits',
    title: 'Limits of responsibility',
    body: (
      <p>
        We try to keep the site available and its information correct, but it may sometimes be unavailable for maintenance or because of a technical problem. Course content and the
        views of speakers and instructors are their own. We don’t control the other sites we link to.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law and disputes',
    body: (
      <p>
        These terms are governed by the laws of the Islamic Republic of Iran, and nothing in them takes away the rights the law gives you (including under the Electronic Commerce
        Act and the Consumer Rights Protection Act). If a problem comes up, please raise it with us first through the{' '}
        <Link href="/contact" hrefLang="fa">
          contact form
        </Link>{' '}
        so we can resolve it.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        If these terms change in an important way, the date at the top is updated and we tell you by e-mail or a notice on the site. A registration or purchase made before the
        change is judged by the terms of that day.
      </p>
    ),
  },
];

export default async function EnglishTerms() {
  const settings = await getSettings();
  return <LegalDoc en kind="terms" updated={LEGAL_UPDATED.en} sections={sections(settings, featuresFrom(settings).elections)} />;
}
