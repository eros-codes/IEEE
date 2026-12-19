import { describe, expect, it } from 'vitest';
import { switchHref, toEn, toFa } from './lang';

describe('language switch', () => {
  it('a Persian page with an English twin leads to it', () => {
    expect(toEn('/')).toBe('/en');
    expect(toEn('/news')).toBe('/en/news');
    expect(toEn('/events/yol')).toBe('/en/events/yol');
    expect(toEn('/certificates/TBZ_000117')).toBe('/en/certificates/TBZ_000117');
    expect(toEn('/speakers/12')).toBe('/en/speakers/12');
    for (const p of ['/privacy', '/terms', '/cookies', '/refunds']) expect(toEn(p)).toBe(`/en${p}`);
  });

  it('a page without one leads to the English home page', () => {
    for (const p of ['/courses', '/courses/react', '/account', '/admin/cards', '/login', '/newsletter', '/eventsx']) {
      expect(toEn(p)).toBeNull();
      expect(switchHref(p, null)).toBe('/en');
    }
  });

  it('every English page leads back to its Persian twin', () => {
    expect(toFa('/en')).toBe('/');
    expect(toFa('/en/news/abc')).toBe('/news/abc');
    expect(switchHref('/en/about', null)).toBe('/about');
  });

  it("a page's own override wins (an item with no English text points at its English section)", () => {
    expect(switchHref('/news/fa-only', '/en/news')).toBe('/en/news');
  });
});
