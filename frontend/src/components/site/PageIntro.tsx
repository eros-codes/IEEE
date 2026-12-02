import Link from 'next/link';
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

export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="مسیر صفحه" className={styles.crumbs}>
      <ol>
        <li>
          <Link href="/">خانه</Link>
        </li>
        {items.map((c, i) => (
          <li key={i}>
            {c.href && i < items.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
