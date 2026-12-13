import { describe, expect, it } from 'vitest';
import { countItems, mediaCount } from './gallery';

describe('mediaCount', () => {
  it('names only the kinds an album has', () => {
    expect(mediaCount({ photoCount: 12, videoCount: 2 })).toBe('۱۲ عکس، ۲ ویدیو');
    expect(mediaCount({ photoCount: 12, videoCount: 0 })).toBe('۱۲ عکس');
    expect(mediaCount({ photoCount: 0, videoCount: 1 })).toBe('۱ ویدیو');
    expect(mediaCount({ photoCount: 3 })).toBe('۳ عکس');
    expect(mediaCount({ photoCount: 0, videoCount: 0 })).toBe('خالی');
  });

  it('counts an album from its items', () => {
    expect(countItems([{ mediaType: 'photo' }, { mediaType: 'video' }, { mediaType: 'aparat' }, { mediaType: 'photo' }])).toEqual({ photoCount: 2, videoCount: 2 });
  });
});
