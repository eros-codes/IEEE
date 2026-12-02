import { DOC_LANG_SCRIPT, DocLang } from '@/components/en/DocLang';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';

/** The English landing: its own English header and footer, the whole subtree marked as English / left-to-right. */
export default function EnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="en" dir="ltr" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <script dangerouslySetInnerHTML={{ __html: DOC_LANG_SCRIPT }} />
      <DocLang />
      <a href="#main" className="sr-only">
        Skip to content
      </a>
      <Header en />
      <main id="main" style={{ flex: 1 }}>
        {children}
      </main>
      <Footer en />
    </div>
  );
}
