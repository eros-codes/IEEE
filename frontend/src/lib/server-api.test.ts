import { describe, expect, it } from 'vitest';
import { siteKeyHeader } from './server-api';

describe('siteKeyHeader', () => {
  it('is sha256("ssr:" + secret) in hex — what backend/src/frontend/site-key.ts expects', () => {
    // echo -n 'ssr:abc' | sha256sum
    expect(siteKeyHeader('abc')).toEqual({ 'X-Site-Key': 'f3d82c36b8de9888e9b64ed04fdd61a230710dd20972f83d6a1f37810a45f843' });
  });
  it('sends nothing without a secret, and never the secret itself', () => {
    expect(siteKeyHeader(undefined)).toEqual({});
    expect(siteKeyHeader('')).toEqual({});
    expect(Object.values(siteKeyHeader('my-secret')).join()).not.toContain('my-secret');
  });
});
