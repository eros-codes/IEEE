'use client';

/**
 * Last line of defence: the root layout itself failed. It replaces the whole document, so it can't use the site's
 * stylesheet or fonts — plain inline styles that work in light and dark mode.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body
        style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Tahoma, system-ui, sans-serif', background: 'Canvas', color: 'CanvasText' }}
      >
        <title>خطا · شاخهٔ دانشجویی IEEE دانشگاه تبریز</title>
        <main style={{ textAlign: 'center', padding: 24, maxWidth: 480 }}>
          <h1 style={{ fontSize: 24 }}>سایت موقتاً در دسترس نیست</h1>
          <p style={{ lineHeight: 1.9, opacity: 0.8 }}>چند ثانیهٔ دیگر دوباره امتحان کن.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 12, padding: '10px 20px', borderRadius: 8, border: 0, background: '#00629b', color: '#fff', fontSize: 15, cursor: 'pointer' }}
          >
            دوباره امتحان کن
          </button>
        </main>
      </body>
    </html>
  );
}
