import { NotFoundBody } from '@/components/site/NotFoundBody';

/**
 * notFound() in a site page (an event, a news item, an album… that doesn't exist): shown inside the site's layout,
 * which already has the header, the footer and <main> (app/not-found would add a second set of each).
 */
export default function SiteNotFound() {
  return <NotFoundBody />;
}
