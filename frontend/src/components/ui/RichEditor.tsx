'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { errorText, upload } from '@/lib/api';
import { textToHtml } from '@/lib/teaching';
import { Icon } from './Icon';
import styles from './RichEditor.module.css';

type Cmd = 'bold' | 'italic' | 'h2' | 'h3' | 'ul' | 'ol' | 'quote' | 'clear';

/**
 * A small editor for page bodies (event and post descriptions): bold, italic, headings, lists, quote, link and an
 * uploaded picture. It writes plain HTML; the API keeps only the tags its sanitizer allows. Pasted text arrives
 * as plain paragraphs, so formatting copied from Word or a web page doesn't come along.
 */
export function RichEditor({
  value,
  onChange,
  labelledBy,
  dir = 'rtl',
  placeholder,
  invalid,
  images = true,
}: {
  value: string;
  onChange: (html: string) => void;
  labelledBy: string;
  dir?: 'rtl' | 'ltr';
  placeholder?: string;
  invalid?: boolean;
  images?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const range = useRef<Range | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState<string | null>(null);
  // an uploaded picture waiting for its description (alt text), which screen readers read in its place
  const [pic, setPic] = useState<{ url: string; alt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [empty, setEmpty] = useState(!value);
  const linkId = useId();

  // put outside changes (first load, "discard") into the box, but never our own echo: that would move the caret
  useEffect(() => {
    const el = ref.current;
    if (!el || value === last.current) return;
    el.innerHTML = value;
    last.current = value;
    setEmpty(!el.textContent?.trim() && !el.querySelector('img'));
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const html = el.innerHTML === '<br>' ? '' : el.innerHTML;
    last.current = html;
    setEmpty(!el.textContent?.trim() && !el.querySelector('img'));
    onChange(html);
  };
  const keep = () => {
    const s = window.getSelection();
    if (s?.rangeCount && ref.current?.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange();
  };
  const restore = () => {
    ref.current?.focus();
    const s = window.getSelection();
    if (range.current && s) {
      s.removeAllRanges();
      s.addRange(range.current);
    }
  };
  const run = (c: Cmd) => {
    restore();
    if (c === 'bold' || c === 'italic') document.execCommand(c);
    else if (c === 'h2' || c === 'h3' || c === 'quote') {
      const tag = c === 'quote' ? 'blockquote' : c;
      const cur = document.queryCommandValue('formatBlock').toLowerCase();
      document.execCommand('formatBlock', false, cur === tag ? 'p' : tag);
    } else if (c === 'ul') document.execCommand('insertUnorderedList');
    else if (c === 'ol') document.execCommand('insertOrderedList');
    else {
      document.execCommand('removeFormat');
      document.execCommand('formatBlock', false, 'p');
    }
    emit();
  };
  const addLink = () => {
    const url = (link ?? '').trim();
    setLink(null);
    restore();
    if (!url) return;
    const href = /^(https?:|mailto:|tel:|\/)/i.test(url) ? url : `https://${url}`;
    const s = window.getSelection();
    if (s && !s.isCollapsed) document.execCommand('createLink', false, href);
    else document.execCommand('insertHTML', false, `<a href="${href.replace(/"/g, '&quot;')}">${href.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a>`);
    emit();
  };
  const addImage = async (f: File) => {
    setErr(null);
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setErr('فقط JPG، PNG یا WebP');
    if (f.size > 10 * 1024 ** 2) return setErr('حجم عکس حداکثر ۱۰ مگابایت');
    setBusy(true);
    try {
      const up = await upload<{ url: string }>('/admin/uploads/image', f);
      setPic({ url: up.url, alt: '' });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };

  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  /** Puts the uploaded picture in, with its description; an empty one marks it decorative. */
  const addPic = () => {
    if (!pic) return;
    const { url, alt } = pic;
    setPic(null);
    restore();
    document.execCommand('insertHTML', false, `<img src="${esc(url)}" alt="${esc(alt.trim())}">`);
    emit();
  };

  const tools: { c: Cmd; label: string; text: string }[] = [
    { c: 'bold', label: 'پررنگ', text: 'B' },
    { c: 'italic', label: 'کج', text: 'I' },
    { c: 'h2', label: 'تیتر', text: 'H2' },
    { c: 'h3', label: 'زیرتیتر', text: 'H3' },
    { c: 'ul', label: 'فهرست نقطه‌ای', text: '•' },
    { c: 'ol', label: 'فهرست شماره‌دار', text: '۱.' },
    { c: 'quote', label: 'نقل‌قول', text: '❝' },
  ];
  return (
    <div className={`${styles.wrap} ${invalid ? styles.invalid : ''}`}>
      <div className={styles.bar} role="toolbar" aria-label="قالب‌بندی متن">
        {tools.map((t) => (
          <button key={t.c} type="button" className={styles.tool} aria-label={t.label} title={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(t.c)}>
            {t.text}
          </button>
        ))}
        <button
          type="button"
          className={styles.tool}
          aria-label="پیوند"
          title="پیوند"
          aria-expanded={link !== null}
          aria-controls={linkId}
          onMouseDown={(e) => (e.preventDefault(), keep())}
          onClick={() => setLink(link === null ? '' : null)}
        >
          <Icon name="link" size={15} />
        </button>
        {images && (
          <button
            type="button"
            className={styles.tool}
            aria-label="عکس"
            title="عکس"
            disabled={busy}
            onMouseDown={(e) => (e.preventDefault(), keep())}
            onClick={() => file.current?.click()}
          >
            <Icon name="image" size={15} />
          </button>
        )}
        <button type="button" className={styles.tool} aria-label="پاک کردن قالب" title="پاک کردن قالب" onMouseDown={(e) => e.preventDefault()} onClick={() => run('clear')}>
          <Icon name="x" size={15} />
        </button>
        {busy && <span className={styles.busy}>در حال آپلود عکس…</span>}
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          aria-label="تصویر برای متن"
          onChange={(e) => e.target.files?.[0] && void addImage(e.target.files[0])}
        />
      </div>
      {link !== null && (
        <div className={styles.linkRow} id={linkId}>
          <input
            className={styles.linkInput}
            dir="ltr"
            type="url"
            aria-label="نشانی پیوند"
            placeholder="https://…"
            value={link}
            autoFocus
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addLink();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setLink(null);
                restore();
              }
            }}
          />
          <button type="button" className={styles.linkBtn} onClick={addLink}>
            افزودن
          </button>
        </div>
      )}
      {pic && (
        <div className={styles.linkRow}>
          <input
            className={styles.linkInput}
            aria-label="توضیح عکس (متن جایگزین)"
            placeholder="توضیح عکس برای کسی که اون رو نمی‌بینه، مثلاً «غرفهٔ انجمن در شب علم»"
            value={pic.alt}
            maxLength={200}
            autoFocus
            onChange={(e) => setPic({ ...pic, alt: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addPic();
              }
            }}
          />
          <button type="button" className={styles.linkBtn} onClick={addPic}>
            افزودن عکس
          </button>
        </div>
      )}
      <div
        ref={ref}
        className={styles.area}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-labelledby={labelledBy}
        aria-invalid={invalid || undefined}
        dir={dir}
        data-placeholder={empty ? placeholder : undefined}
        onInput={emit}
        onBlur={() => (keep(), emit())}
        onKeyUp={keep}
        onMouseUp={keep}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          if (text) document.execCommand('insertHTML', false, text.includes('\n') ? textToHtml(text) : text.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
          emit();
        }}
        onDrop={(e) => e.preventDefault()}
      />
      {err && (
        <span className={styles.err} role="alert">
          {err}
        </span>
      )}
    </div>
  );
}
