import Link from 'next/link';
import { SITE_URL } from '@/lib/site';
import { JsonLd } from './JsonLd';
import styles from './PageIntro.module.css';

export interface Crumb {
  href?: string;
  label: string;
}

/** The top of an inner page: breadcrumb, title and a short lead, with a rule under it. */
export function PageIntro({ title, lead, crumbs, children, en }: { title: string; lead?: React.ReactNode; crumbs?: Crumb[]; children?: React.ReactNode; en?: boolean }) {
  return (
    <div className={styles.intro}>
      <div className="wrap">
        {crumbs && <Breadcrumb items={crumbs} en={en} />}
        <h1 className={styles.title}>{title}</h1>
        {lead && <p className={styles.lead}>{lead}</p>}
        {children}
      </div>
    </div>
  );
}

/** The visible trail, and the same trail as a schema.org BreadcrumbList (search results show it instead of the URL). `en`: from /en. */
export function Breadcrumb({ items, en }: { items: Crumb[]; en?: boolean }) {
  const home = en ? { href: '/en', label: 'Home' } : { href: '/', label: 'خانه' };
  const trail = [home, ...items];
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      // the current page (the last one) needs no link
      ...(c.href && i < trail.length - 1 ? { item: new URL(c.href, SITE_URL).toString() } : {}),
    })),
  };
  return (
    <nav aria-label={en ? 'Breadcrumb' : 'مسیر صفحه'} className={styles.crumbs}>
      <JsonLd data={ld} />
      <ol>
        <li>
          <Link href={home.href}>{home.label}</Link>
        </li>
        {items.map((c, i) => (
          <li key={i}>{c.href && i < items.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
