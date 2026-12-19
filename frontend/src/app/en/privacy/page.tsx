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
  title: 'Privacy policy',
  description: `What personal data the ${EN_NAME} collects, what it is for, who sees it, how long it is kept and what your rights are.`,
  alternates: { canonical: '/en/privacy', languages: { fa: '/privacy', en: '/en/privacy', 'x-default': '/privacy' } },
};

/** A translation of /privacy, section for section; change both together. */
const sections = (settings: Settings, elections: boolean): LegalSection[] => [
  {
    id: 'who',
    title: 'Who is responsible for your data',
    body: (
      <>
        <p>This site is run by the branch below, which is responsible for the data you enter here:</p>
        <Controller settings={settings} en />
      </>
    ),
  },
  {
    id: 'data',
    title: 'What we collect',
    body: (
      <>
        <p>
          <strong>Signing up:</strong> your name in Persian (and, if you wish, in English), your mobile number (to sign in with a text-message code), your e-mail address, and your
          education (university, faculty, major, specialisation, degree, year of entry and student number, or for non-students the last degree).
        </p>
        <p>
          <strong>Only if you apply for membership:</strong> your national ID number (or, for students who are not Iranian, a foreign national or passport number), date of birth
          and where you live (province, city, whether you are a local or non-local student, and an address and postcode, a dormitory or a PO box); and your IEEE membership number,
          if you have one and choose to give it. We don’t ask for these without a membership application, but if you enter them in your profile yourself, they are kept.
        </p>
        <p>
          <strong>What you do on the site:</strong> event registrations and the answers to their forms, tickets and check-in on the day, course purchases and progress, exam
          results, certificates, your membership application{elections ? ', election candidacy' : ''}, articles you send to the magazine, and messages you send through the contact
          or partnership forms (name, organisation, e-mail or mobile number, and the message; these forms also work without an account).
        </p>
        <p>
          <strong>Payments:</strong> the amount, status and tracking code of each payment, and the masked card number Zarinpal returns (only the first and last few digits). Only
          the Zarinpal payment gateway sees your full card number, PIN and CVV2; they never reach us.
        </p>
        <p>
          <strong>Security:</strong> sign-in times, the IP address, browser and device of each session, failed sign-in attempts and, for video courses, the time, IP address and
          browser of each playback. What our staff do with users’ data is also logged, with their IP address.
        </p>
        <p>
          We use no visitor analytics (such as Google Analytics), advertising or third-party trackers. The only statistic collected is a count of views of each news post, with no
          record of who viewed it (see the <Link href="/en/cookies">cookie policy</Link>).
        </p>
      </>
    ),
  },
  {
    id: 'why',
    title: 'What it is for',
    body: (
      <>
        <ul>
          <li>Signing in and keeping your account secure (text-message codes, spotting suspicious sign-ins, stopping several people from sharing one course account).</li>
          <li>Registering for events and courses, tickets and check-in codes, and text messages or e-mails about them (for example, a cancelled or rescheduled event).</li>
          <li>Issuing certificates with your correct name and a verification code.</li>
          <li>
            Reviewing and approving membership: your national ID or foreign national number identifies you uniquely (one account per person), and your education and residence
            details are shown to the branch staff in your membership file
            {elections ? '; who may vote in an election (for example, by faculty or year of entry) is also read from your education details' : ''}.
          </li>
          <li>Answering messages, reviewing magazine articles, and the branch’s internal statistics.</li>
        </ul>
        <p>
          We do not sell your data or give it to anyone for advertising. We send no promotional text messages; the site only texts you about something you did or asked for (such as
          a course’s “Notify me”).
        </p>
      </>
    ),
  },
  {
    id: 'access',
    title: 'Who sees your data',
    body: (
      <>
        <p>
          Only the branch staff, each only as far as their role needs: for example, an event’s organiser sees only that event’s registrations, and an instructor only the students
          of their own course.
        </p>
        <p>
          <strong>What becomes public:</strong> with a certificate’s code, anyone can see the holder’s name, the event or course and the date on the{' '}
          <Link href="/en/certificates">certificate check</Link>. The authors of an accepted article are listed on that magazine issue’s page
          {elections ? ', and election candidates’ names and statements are shown to members' : ''}. The names and photos of staff, speakers and instructors appear on the site with
          their permission.
        </p>
        <p>
          <strong>Services that work for us</strong> receive only what their job needs:
        </p>
        <ul>
          <li>Zarinpal, the payment gateway: the amount, and what you enter on its payment page.</li>
          <li>The text-message service: your mobile number and the text (sign-in codes and notices).</li>
          <li>The e-mail server: your e-mail address and the e-mail.</li>
          <li>Cloud infrastructure (ArvanCloud): hosting the site, its files and the course videos.</li>
        </ul>
        <p>
          If you play an Aparat video in the gallery, Aparat shows the player itself and deals with your browser under its own policies; nothing from Aparat loads until you press
          play. The “Directions on the map” link on event pages simply takes you to Google Maps.
        </p>
        <p>Apart from these, your data is given to no one unless a competent judicial authority requires it under the law.</p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Keeping it safe',
    body: (
      <p>
        Connections to the site are encrypted (HTTPS). National ID and foreign national numbers are stored encrypted.
        {elections ? ' Election votes are kept apart from the voter’s identity, and no one, not even the site administrator, can tell who voted for whom.' : ''} The article files
        you send to the magazine are private: only you and the magazine team can open them. Course videos show your name, part of your mobile number and a playback code, so that
        the source of a video shared outside the site can be traced.
      </p>
    ),
  },
  {
    id: 'retention',
    title: 'How long it is kept',
    body: (
      <>
        <p>
          <strong>Account data</strong> is kept for as long as your account exists.
        </p>
        <p>
          <strong>Security records</strong> (the time, IP address and browser of sign-ins and sessions, sign-in codes, video playbacks, security events, and the IP address recorded
          with staff actions) are deleted automatically after <strong>six months</strong>.
        </p>
        <p>
          <strong>If you ask us to delete your account</strong>, everything that identifies you is erased: your name, mobile number, e-mail, national ID number, date of birth,
          photo, residence, student number, sign-in sessions, registration form answers and contact-form messages; your membership is cancelled and its card revoked. These stay,
          without your name: payments and registrations (financial records for as long as the law requires, and statistics), certificates already issued (with the name on the
          certificate itself, so they can still be verified), and security records until their six months are up.
        </p>
      </>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <ul>
        <li>
          You can see and correct your account and profile at any time in your account. Education details after your membership is approved, and your national ID once entered, are
          changed only on request to the staff.
        </li>
        <li>
          You can ask for a copy of your data, for it to be corrected, or for your account to be deleted, through the{' '}
          <Link href="/contact" hrefLang="fa">
            contact form
          </Link>
          .
        </li>
        <li>If you get a text message you did not ask for, let us know.</li>
      </ul>
    ),
  },
  {
    id: 'minors',
    title: 'Users under 18',
    body: <p>The site is made for students and enthusiasts. If you are under 18, sign up and pay with the knowledge and permission of a parent or guardian.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>If this policy changes in an important way, the date at the top is updated and we tell you by e-mail or a notice on the site.</p>,
  },
];

export default async function EnglishPrivacy() {
  const settings = await getSettings();
  return <LegalDoc en kind="privacy" updated={LEGAL_UPDATED.en} sections={sections(settings, featuresFrom(settings).elections)} />;
}
