import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { AppConfig } from '../config/app-config';

/**
 * Encryption for identity numbers (کد ملی, passport) and later the instructor IBAN.
 *  - encrypt(): AES-256-GCM, random 12-byte IV, field name as AAD (a value can't be moved to another column).
 *    Stored as "v1:<iv>:<ciphertext>:<tag>" in base64url.
 *  - blindIndex(): HMAC-SHA256 with a different key derived from the same PII_KEY — for UNIQUE and exact search.
 * PII_KEY = 32 random bytes, base64 (openssl rand -base64 32). Losing it = losing every encrypted value: back it up.
 * Rotation: add the new key as v2, keep v1 for decrypting, re-encrypt with a script; the prefix says which key a value uses.
 */
export type PiiField = 'national_code' | 'foreign_id' | 'payout_iban' | 'video_key';

@Injectable()
export class PiiService {
  private readonly encKey: Buffer;
  private readonly macKey: Buffer;

  constructor(cfg: AppConfig) {
    const master = Buffer.from(cfg.get('PII_KEY'), 'base64');
    this.encKey = Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'ieee-tabriz/pii/enc/v1', 32));
    this.macKey = Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'ieee-tabriz/pii/mac/v1', 32));
  }

  encrypt(field: PiiField, plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.encKey, iv);
    c.setAAD(Buffer.from(field));
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return ['v1', iv.toString('base64url'), ct.toString('base64url'), c.getAuthTag().toString('base64url')].join(':');
  }

  decrypt(field: PiiField, stored: string | null | undefined): string | null {
    if (!stored) return null;
    const [v, iv, ct, tag] = stored.split(':');
    if (v !== 'v1' || !iv || !ct || !tag) throw new Error(`unknown ciphertext format for ${field}`);
    const d = createDecipheriv('aes-256-gcm', this.encKey, Buffer.from(iv, 'base64url'));
    d.setAAD(Buffer.from(field));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
  }

  blindIndex(field: PiiField, normalized: string): string {
    return createHmac('sha256', this.macKey).update(`${field}:${normalized}`).digest('hex');
  }

  /** { enc, hash } pair for a column, or both null to clear it. */
  seal(field: PiiField, value: string | null) {
    return value === null ? { enc: null, hash: null } : { enc: this.encrypt(field, value), hash: this.blindIndex(field, value) };
  }

  /** "1234****90" — for lists where the full number isn't needed. */
  static mask(v: string | null) {
    return v ? `${v.slice(0, 3)}${'*'.repeat(Math.max(0, v.length - 5))}${v.slice(-2)}` : null;
  }
}
