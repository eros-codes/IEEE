import { describe, expect, it } from 'vitest';
import { collapseRuns } from './admin';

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
