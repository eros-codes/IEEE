import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDoc, type LegalSection } from '@/components/legal/LegalDoc';
import { LEGAL_UPDATED } from '@/components/legal/dates';
import { EN_NAME } from '@/lib/en';

export const metadata: Metadata = {
  title: 'Refund policy',
  description: `Cancelling an event registration and getting money back for a course or the membership fee at the ${EN_NAME}: when, how and how much.`,
  alternates: { canonical: '/en/refunds', languages: { fa: '/refunds', en: '/en/refunds', 'x-default': '/refunds' } },
};

const CONTACT = (
  <>
    through the{' '}
    <Link href="/contact" hrefLang="fa">
      contact form
    </Link>{' '}
    (subject “Payments and refunds”)
  </>
);

/** A translation of /refunds, section for section (same anchors); change both together. */
const SECTIONS: LegalSection[] = [
  {
    id: 'basics',
    title: 'In general',
    body: (
      <>
        <p>
          Under Iran’s Electronic Commerce Act, for a purchase made at a distance (such as on this site) you may withdraw without giving a reason within{' '}
          <strong>7 working days</strong> of paying, unless, with your agreement, the service has already begun before that period ends (for example, the event has taken place or
          you have watched a lesson of the course). The rules below apply that right, and wherever they give you more, they apply instead.
        </p>
        <p>
          Send refund requests {CONTACT}, with the name of the event or course and, if you have it, the payment tracking code. The branch’s treasurer reviews the request and tells
          you the outcome.
        </p>
      </>
    ),
  },
  {
    id: 'failed',
    title: 'Failed payments',
    body: (
      <p>
        If a payment failed but money was taken from your account, it never reached the branch: your bank returns it to your card within 72 hours. If it hasn’t come back after
        that, tell us with the tracking code.
      </p>
    ),
  },
  {
    id: 'events',
    title: 'Events',
    body: (
      <ul>
        <li>Cancel a free registration yourself, until the event starts, from “My events” in your account.</li>
        <li>
          You can cancel a paid registration until the event starts: send a request {CONTACT}. If the request arrives within 7 working days of paying, the full amount is refunded;
          after that, the branch’s treasurer reviews it.
        </li>
        <li>Once the event has started, it can no longer be cancelled or refunded.</li>
        <li>If the branch cancels an event, it texts everyone registered and refunds the full amount of every paid registration.</li>
        <li>A refund cancels the registration and its ticket, and your place goes to the next person on the waiting list, if the event has one.</li>
      </ul>
    ),
  },
  {
    id: 'courses',
    title: 'Video courses',
    body: (
      <ul>
        <li>
          A course announced as “coming soon” that you bought before it was published: until it is published, the button on the course page gets you the full amount back, with no
          reason needed. For these courses, the 7 working days start on the day the course is published.
        </li>
        <li>
          A published course: within 7 working days of buying it, if you have watched less than 20% of the course’s lessons (not counting the free previews), the full amount is
          refunded. Beyond that, or after 7 working days, your request (for example, because of a playback problem) is reviewed.
        </li>
        <li>A refund closes your access to the course and revokes its certificate, if one was issued.</li>
        <li>In-person courses run with a partner training centre have their own payment and refund rules on the course page.</li>
      </ul>
    ),
  },
  {
    id: 'membership',
    title: 'Membership fee',
    body: (
      <p>
        Within 7 working days of paying the membership fee, if your membership card has not yet been made, the full amount is refunded on request. After that, a request is accepted
        after review by the branch council. A refund cancels the membership and its card, and you may apply for membership again at any time.
      </p>
    ),
  },
  {
    id: 'how',
    title: 'How the money comes back',
    body: (
      <p>
        Once a request is approved, the money goes back within <strong>7 working days</strong> to the card you paid with (through the Zarinpal gateway or by card transfer).
      </p>
    ),
  },
];

export default function EnglishRefunds() {
  return <LegalDoc en kind="refunds" updated={LEGAL_UPDATED.en} sections={SECTIONS} />;
}
