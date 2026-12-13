import { aparatHash } from '../../src/content/gallery.dto';

describe('aparatHash: the id of an Aparat video from what an editor pastes', () => {
  it.each([
    ['https://www.aparat.com/v/zEPst', 'zEPst'],
    ['https://www.aparat.com/v/p179d58/عنوان_ویدیو', 'p179d58'],
    ['aparat.com/v/abc12?playlist=1', 'abc12'],
    ['https://www.aparat.com/video/video/embed/videohash/VhOK4/vt/frame', 'VhOK4'],
    ['https://www.aparat.com/video/video/embed/videohash/zEPst//vt/frame', 'zEPst'],
    ['  zEPst  ', 'zEPst'],
  ])('%s → %s', (input, id) => expect(aparatHash(input)).toBe(id));

  it.each(['https://evil.com/v/zEPst', 'https://aparat.com.evil.com/v/zEPst', 'javascript:alert(1)', 'https://www.aparat.com/', 'ab', 'https://www.aparat.com/v/a"b'])(
    'not an Aparat video: %s',
    (input) => expect(aparatHash(input)).toBeNull(),
  );
});
