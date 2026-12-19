import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalDoc, LegalTable, type LegalSection } from '@/components/legal/LegalDoc';
import { COOKIE_ROWS, STORAGE_ROWS } from '@/components/legal/storage-list';
import { LEGAL_UPDATED } from '@/components/legal/dates';
import { EN_NAME } from '@/lib/en';

export const metadata: Metadata = {
  title: 'Cookie policy',
  description: `The cookies and browser storage the ${EN_NAME} website uses: only what it needs, with no analytics or advertising.`,
  alternates: { canonical: '/en/cookies', languages: { fa: '/cookies', en: '/en/cookies', 'x-default': '/cookies' } },
};

const HEAD = ['Name', 'Purpose', 'Kept for'];

/** A translation of /cookies, section for section (same anchors); change both together. */
const SECTIONS: LegalSection[] = [
  {
    id: 'summary',
    title: 'In short',
    body: (
      <p>
        The site uses only the cookies and browser storage it needs to work: signing in, keeping your account secure, and remembering a few small choices of yours. We use no
        visitor analytics (such as Google Analytics), advertising, pixels or third-party trackers, and we share your browsing with no one.
      </p>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: (
      <>
        <p>
          These three cookies are created only when you sign in, and are removed when you sign out. On a secure (HTTPS) address their names start with <code>__Host-</code> or{' '}
          <code>__Secure-</code>.
        </p>
        <LegalTable caption="The site’s cookies" head={HEAD} rows={COOKIE_ROWS(true)} />
      </>
    ),
  },
  {
    id: 'storage',
    title: 'Browser storage',
    body: (
      <>
        <p>These stay in your own browser and are never sent to our server.</p>
        <LegalTable caption="Browser storage" head={HEAD} rows={STORAGE_ROWS(true)} />
      </>
    ),
  },
  {
    id: 'third',
    title: 'Other services',
    body: (
      <p>
        The Zarinpal payment page, and Aparat videos in the gallery (only when you press play), load from those services’ own sites and may set cookies under their own policies.
        Share links, links to the branch’s channels and “Directions on the map” load nothing from those sites until you click them.
      </p>
    ),
  },
  {
    id: 'consent',
    title: 'Why there is no cookie banner',
    body: (
      <p>
        Everything above is needed for something you asked the site to do (signing in, security, or a choice you made), so it needs no separate consent. If analytics or any
        non-essential cookie is ever added, this page will be updated first and your consent asked before it is set.
      </p>
    ),
  },
  {
    id: 'control',
    title: 'You are in control',
    body: (
      <p>
        You can clear the site’s cookies and storage in your browser’s settings; you will just be signed out and your choices forgotten. The data in your account is kept elsewhere
        and is described in the <Link href="/en/privacy">privacy policy</Link>.
      </p>
    ),
  },
];

export default function EnglishCookies() {
  return <LegalDoc en kind="cookies" updated={LEGAL_UPDATED.en} sections={SECTIONS} />;
}
