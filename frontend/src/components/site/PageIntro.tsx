import Link from 'next/link';
import { SITE_URL } from '@/lib/site';
import { JsonLd } from './JsonLd';
import styles from './PageIntro.module.css';

export interface Crumb {
  href?: string;
  label: string;
}

/** The top of an inner page: breadcrumb, title and a short lead, with a rule under it. */
export function PageIntro({ title, lead, crumbs, children }: { title: string; lead?: React.ReactNode; crumbs?: Crumb[]; children?: React.ReactNode }) {
  return (
    <div className={styles.intro}>
      <div className="wrap">
        {crumbs && <Breadcrumb items={crumbs} />}
        <h1 className={styles.title}>{title}</h1>
        {lead && <p className={styles.lead}>{lead}</p>}
        {children}
      </div>
    </div>
  );
}

/** The visible trail, and the same trail as a schema.org BreadcrumbList (search results show it instead of the URL). */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  const trail = [{ href: '/', label: 'خانه' }, ...items];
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
    <nav aria-label="مسیر صفحه" className={styles.crumbs}>
      <JsonLd data={ld} />
      <ol>
        <li>
          <Link href="/">خانه</Link>
        </li>
        {items.map((c, i) => (
          <li key={i}>{c.href && i < items.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
