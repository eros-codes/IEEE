import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { JobsService } from '../jobs/jobs.service';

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

/** 0912***4567 — phone numbers are personal data and don't belong in logs whole. */
export const maskPhone = (p: string) => (p.length >= 7 ? `${p.slice(0, 4)}***${p.slice(-4)}` : '***');

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SMS provider ${res.status}: ${text.slice(0, 300)}`);
  return text;
}

/** Melipayamak REST console API. OTP uses a "shared service" pattern (bodyId) whose single variable is the code. */
class MelipayamakSms implements SmsDriver {
  constructor(
    private key: string,
    private otpBodyId: string,
  ) {}
  async sendOtp(phone: string, code: string) {
    await postJson(`https://console.melipayamak.com/api/send/shared/${this.key}`, { bodyId: Number(this.otpBodyId), to: phone, args: [code] });
  }
  async sendText(phone: string, text: string) {
    await postJson(`https://console.melipayamak.com/api/send/simple/${this.key}`, { to: phone, text });
  }
}

/** SMS.ir v1. OTP uses a verify template whose parameter is named CODE. */
class SmsIrSms implements SmsDriver {
  constructor(
    private key: string,
    private templateId: string,
    private line?: string,
  ) {}
  async sendOtp(phone: string, code: string) {
    await postJson(
      'https://api.sms.ir/v1/send/verify',
      { mobile: phone, templateId: Number(this.templateId), parameters: [{ name: 'CODE', value: code }] },
      { 'X-API-KEY': this.key },
    );
  }
  async sendText(phone: string, text: string) {
    if (!this.line) throw new Error('SMSIR_LINE_NUMBER is required for plain-text SMS');
    await postJson('https://api.sms.ir/v1/send/bulk', { lineNumber: Number(this.line), messageText: text, mobiles: [phone] }, { 'X-API-KEY': this.key });
  }
}

@Injectable()
export class SmsService implements SmsDriver, OnModuleInit {
  private readonly driver: SmsDriver;
  private readonly log = new Logger('SMS');
  constructor(
    cfg: AppConfig,
    private jobs: JobsService,
  ) {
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
  onModuleInit() {
    // a failed send throws here, so the queue retries it with backoff
    this.jobs.handle<{ phone: string; text: string }>('notify.sms', (d) => this.driver.sendText(d.phone, d.text));
  }

  /**
   * A notification text, without making the caller wait for the SMS provider. With Redis it goes on the queue
   * (survives a restart, retried 5 times with backoff); without Redis (development, tests) it's sent right away.
   * Never call it inside a transaction: collect it with AfterCommit and run it after the commit.
   */
  async notify(phone: string, text: string) {
    if (this.jobs.mode === 'redis') {
      await this.jobs.add('notify.sms', { phone, text }, { attempts: 5 }).catch((e) => this.log.error(`queueing SMS failed: ${(e as Error).message}`));
      return;
    }
    await this.sendText(phone, text);
  }

  /** Notifications must never break the request that triggered them. */
  async sendText(phone: string, text: string) {
    try {
      await this.driver.sendText(phone, text);
    } catch (e) {
      this.log.warn(`sendText failed for ${maskPhone(phone)}: ${(e as Error).message}`);
    }
  }
}
