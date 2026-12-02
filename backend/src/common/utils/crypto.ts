import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const hmac = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const numericCode = (digits: number) => String(randomInt(0, 10 ** digits)).padStart(digits, '0');
export function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
}
