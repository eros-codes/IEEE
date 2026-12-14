import { describe, expect, it } from 'vitest';
import { collapseRuns, csvCell } from './admin';

describe('collapseRuns', () => {
  const a = { firstNameFa: 'مدیر', lastNameFa: 'سایت' };
  const b = { firstNameFa: 'دبیر', lastNameFa: 'آموزش' };
  it('one row per run of the same action by the same person, keeping the newest', () => {
    const rows = [
      { id: '9', action: 'album.photo_add', actor: a },
      { id: '8', action: 'album.photo_add', actor: a },
      { id: '7', action: 'album.photo_add', actor: a },
      { id: '6', action: 'album.photo_add', actor: b },
      { id: '5', action: 'album.publish', actor: a },
      { id: '4', action: 'album.photo_add', actor: a },
      { id: '3', action: 'login', actor: null },
      { id: '2', action: 'login', actor: null },
    ];
    expect(collapseRuns(rows).map((r) => [r.id, r.times])).toEqual([
      ['9', 3],
      ['6', 1],
      ['5', 1],
      ['4', 1],
      ['3', 2],
    ]);
  });
});

describe("csvCell (every CSV the panels download, the instructor's students too)", () => {
  it('quotes when needed', () => {
    expect(csvCell('ساده')).toBe('ساده');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
    expect(csvCell(42)).toBe('42');
  });
  it('defuses what a spreadsheet would run as a formula, also after a leading tab or line break', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('\t=1+1')).toBe("'\t=1+1");
    expect(csvCell('\r=1+1')).toBe(`"'\r=1+1"`);
  });
});
