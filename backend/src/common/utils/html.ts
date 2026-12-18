import { normalizeFa } from './fa-text';
import sanitizeHtml from 'sanitize-html';

/**
 * Post bodies are HTML from the admin editor. Everything outside this list is removed, so a stolen editor account
 * still can't put scripts on the public site.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'hr',
    'h2',
    'h3',
    'h4',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'sub',
    'sup',
    'mark',
    'a',
    'ul',
    'ol',
    'li',
    'blockquote',
    'code',
    'pre',
    'img',
    'figure',
    'figcaption',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'span',
    'div',
    'iframe',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    iframe: ['src', 'width', 'height', 'allowfullscreen', 'title', 'sandbox', 'referrerpolicy', 'loading'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
    '*': ['dir', 'lang', 'class'],
  },
  allowedClasses: { '*': ['align-left', 'align-center', 'align-right', 'ltr', 'rtl', 'note', 'warning'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  // only video embeds from these hosts
  allowedIframeHostnames: ['www.aparat.com', 'aparat.com', 'www.youtube.com', 'www.youtube-nocookie.com'],
  transformTags: {
    a: (tag, attribs) => ({
      tagName: 'a',
      attribs: { ...attribs, ...(attribs.href && /^https?:/i.test(attribs.href) ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {}) },
    }),
    img: (tag, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy' } }),
    // embedded players run sandboxed: no top-page navigation, no forms, no popups taking over the site
    iframe: (tag, attribs) => ({
      tagName: 'iframe',
      attribs: { ...attribs, sandbox: 'allow-scripts allow-same-origin allow-presentation', referrerpolicy: 'strict-origin-when-cross-origin', loading: 'lazy' },
    }),
  },
};

export const sanitizeBody = (html: string) => normalizeFa(sanitizeHtml(html, OPTIONS));

export const plainText = (html: string) => sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

/** ~200 words per minute for Persian prose. */
export const readingMinutes = (html: string) => Math.max(1, Math.round(plainText(html).split(' ').filter(Boolean).length / 200));
