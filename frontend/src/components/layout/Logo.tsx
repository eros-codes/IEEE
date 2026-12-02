import Link from 'next/link';

/** Blue logo on light pages, white on dark (swapped by CSS, so there's no flash on load). */
export function Logo({ height = 40, href = '/', label = 'صفحهٔ اصلی' }: { height?: number; href?: string | null; label?: string }) {
  const width = Math.round((height * 462) / 175);
  const imgs = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny SVG, no optimisation needed */}
      <img className="logo-light" src="/brand/logo.svg" alt="IEEE شاخهٔ دانشجویی دانشگاه تبریز" width={width} height={height} style={{ height, width: 'auto' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="logo-dark" src="/brand/logo-white.svg" alt="" aria-hidden="true" width={width} height={height} style={{ height, width: 'auto' }} />
    </>
  );
  if (!href) return <span style={{ display: 'flex' }}>{imgs}</span>;
  return (
    <Link href={href} aria-label={label} style={{ display: 'flex', alignItems: 'center', minHeight: 44 }}>
      {imgs}
    </Link>
  );
}
