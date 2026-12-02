import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config';

/** One-line OTP and plain-text messages. Drivers: console (dev), melipayamak, smsir — picked with SMS_DRIVER. */
export interface SmsDriver {
  sendOtp(phone: string, code: string): Promise<void>;
  sendText(phone: string, text: string): Promise<void>;
}

class ConsoleSms implements SmsDriver {
  private log = new Logger('SMS');
  /** Last messages, for tests: phone → text */
  static outbox: { phone: string; text: string }[] = [];
  async sendOtp(phone: string, code: string) {
    ConsoleSms.outbox.push({ phone, text: `OTP:${code}` });
    this.log.log(`OTP for ${phone}: ${code}`);
  }
  async sendText(phone: string, text: string) {
    ConsoleSms.outbox.push({ phone, text });
    this.log.log(`to ${phone}: ${text}`);
  }
}
export const smsOutbox = ConsoleSms.outbox;

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`SMS provider ${res.status}: ${text.slice(0, 300)}`);
  return text;
}

/** Melipayamak REST console API. OTP uses a "shared service" pattern (bodyId) whose single variable is the code. */
class MelipayamakSms implements SmsDriver {
  constructor(private key: string, private otpBodyId: string) {}
  async sendOtp(phone: string, code: string) {
    await postJson(`https://console.melipayamak.com/api/send/shared/${this.key}`, { bodyId: Number(this.otpBodyId), to: phone, args: [code] });
  }
  async sendText(phone: string, text: string) {
    await postJson(`https://console.melipayamak.com/api/send/simple/${this.key}`, { to: phone, text });
  }
}

/** SMS.ir v1. OTP uses a verify template whose parameter is named CODE. */
class SmsIrSms implements SmsDriver {
  constructor(private key: string, private templateId: string, private line?: string) {}
  async sendOtp(phone: string, code: string) {
    await postJson('https://api.sms.ir/v1/send/verify', { mobile: phone, templateId: Number(this.templateId), parameters: [{ name: 'CODE', value: code }] }, { 'X-API-KEY': this.key });
  }
  async sendText(phone: string, text: string) {
    if (!this.line) throw new Error('SMSIR_LINE_NUMBER is required for plain-text SMS');
    await postJson('https://api.sms.ir/v1/send/bulk', { lineNumber: Number(this.line), messageText: text, mobiles: [phone] }, { 'X-API-KEY': this.key });
  }
}

@Injectable()
export class SmsService implements SmsDriver {
  private readonly driver: SmsDriver;
  private readonly log = new Logger('SMS');
  constructor(cfg: AppConfig) {
    switch (cfg.get('SMS_DRIVER')) {
      case 'melipayamak':
        this.driver = new MelipayamakSms(cfg.get('MELIPAYAMAK_API_KEY')!, cfg.get('MELIPAYAMAK_OTP_BODY_ID')!);
        break;
      case 'smsir':
        this.driver = new SmsIrSms(cfg.get('SMSIR_API_KEY')!, cfg.get('SMSIR_OTP_TEMPLATE_ID')!, cfg.get('SMSIR_LINE_NUMBER'));
        break;
      default:
        this.driver = new ConsoleSms();
    }
  }
  sendOtp(phone: string, code: string) {
    return this.driver.sendOtp(phone, code);
  }
  /** Notifications must never break the request that triggered them. */
  async sendText(phone: string, text: string) {
    try {
      await this.driver.sendText(phone, text);
    } catch (e) {
      this.log.warn(`sendText failed for ${phone}: ${(e as Error).message}`);
    }
  }
}
