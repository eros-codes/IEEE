import { describe, expect, it } from 'vitest';
import { isElectionsHref, withFeatures } from './features';

describe('isElectionsHref', () => {
  it('matches the section, its pages and absolute links to it', () => {
    for (const h of ['/elections', '/elections/', '/elections/council-6', '/elections?x=1', '/elections#now', '/en/elections', 'https://ieeetbz.ir/elections/x'])
      expect(isElectionsHref(h)).toBe(true);
  });
  it('leaves look-alikes alone', () => {
    for (const h of ['/electionsx', '/news/elections', '/about#council', '/contact', 'https://example.com/news']) expect(isElectionsHref(h)).toBe(false);
  });
  it('drops menu items into elections only while they are off', () => {
    const items = [{ href: '/events' }, { href: '/elections' }];
    expect(withFeatures(items, { elections: false })).toEqual([{ href: '/events' }]);
    expect(withFeatures(items, { elections: true })).toEqual(items);
  });
});
