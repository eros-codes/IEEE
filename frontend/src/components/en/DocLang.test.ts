import { describe, expect, it } from 'vitest';
import { DOC_LANG_SCRIPT } from './DocLang';

/** Runs the inline script the root layout puts in <head>, for a page at `pathname`. */
function run(pathname: string) {
  const documentElement: { lang?: string; dir?: string } = {};
  new Function('location', 'document', DOC_LANG_SCRIPT)({ pathname }, { documentElement });
  return documentElement;
}

describe('DOC_LANG_SCRIPT', () => {
  it('marks /en and its sub-pages English, left to right', () => {
    expect(run('/en')).toEqual({ lang: 'en', dir: 'ltr' });
    expect(run('/en/')).toEqual({ lang: 'en', dir: 'ltr' });
  });
  it('leaves every other page as the root layout renders it (Persian)', () => {
    expect(run('/')).toEqual({});
    expect(run('/events')).toEqual({});
    expect(run('/english-club')).toEqual({});
  });
});
