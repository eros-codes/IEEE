import { describe, expect, it } from 'vitest';
import type { PostCard } from './content-types';
import { homeNews } from './content';

const post = (id: string) => ({ id }) as PostCard;

describe('homeNews', () => {
  it('without a pinned post: the four latest', () => {
    expect(homeNews(['1', '2', '3', '4', '5'].map(post), undefined).map((p) => p.id)).toEqual(['1', '2', '3', '4']);
  });
  it('the pinned post comes first, however old, and is not repeated', () => {
    expect(homeNews(['1', '2', '3', '4'].map(post), post('9')).map((p) => p.id)).toEqual(['9', '1', '2', '3']);
    expect(homeNews(['1', '2', '3', '4'].map(post), post('2')).map((p) => p.id)).toEqual(['2', '1', '3', '4']);
  });
});
