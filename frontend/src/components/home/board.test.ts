import { describe, expect, it } from 'vitest';
import { boardMarkup, boardScreens } from './board';

const NOW = Date.parse('2026-12-21T12:00:00Z');

describe('the hero board', () => {
  it('shows the member count on a third screen when it is set', () => {
    const svg = boardMarkup(boardScreens(undefined, NOW, '1388', 420));
    expect(svg).toContain('class="scr s3"');
    expect(svg).toContain('MEMBERS');
    expect(svg).toContain('>420<');
  });
  it('leaves the members screen out while the count is empty', () => {
    const svg = boardMarkup(boardScreens(undefined, NOW, '1388', 0));
    expect(svg).not.toContain('s3');
    expect(svg).not.toContain('MEMBERS');
    expect(svg).toContain('class="scr s1"');
    expect(svg).toContain('class="scr s2"');
  });
});
