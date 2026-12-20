import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { badRequest, tooMany } from '../common/errors';
import { hmac, numericCode, safeEqualHex } from '../common/utils/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../notify/mail.service';
import { SmsService } from '../notify/sms.service';
import { SecurityContext, SecurityService } from '../security/security.service';

export type OtpChannel = 'sms' | 'email';
export type OtpPurpose = 'login' | 'verify' | 'reset_password';
export const OTP_DIGITS = 5;

@Injectable()
export class OtpService {
  constructor(
    private prisma: PrismaService,
    private cfg: AppConfig,
    private sms: SmsService,
    private mail: MailService,
    private security: SecurityService,
  ) {}

  private hash(purpose: OtpPurpose, target: string, code: string) {
    return hmac(this.cfg.get('OTP_SECRET'), `otp:${purpose}:${target}:${code}`);
  }

  /** What send() answers, without sending anything (used where the answer must not reveal whether an account exists). */
  shape() {
    return { expiresIn: this.cfg.get('OTP_TTL_SEC'), resendIn: this.cfg.get('OTP_RESEND_SEC'), digits: OTP_DIGITS };
  }

  /**
   * SMS costs money, so besides the per-number limits below: OTP_MAX_PER_IP_HOUR codes per hour from one IP
   * (one machine can't text a list of numbers), and OTP_MAX_SMS_PER_DAY for the whole site (a botnet with many
   * IPs can't run up an unlimited bill; the security mailbox is told once when it trips).
   */
  private async assertSmsBudget(ctx: SecurityContext) {
    const ip = ctx.ip;
    const perIp = this.cfg.get('OTP_MAX_PER_IP_HOUR');
    if (ip && perIp > 0 && (await this.prisma.otpCode.count({ where: { ip, channel: 'sms', createdAt: { gt: new Date(Date.now() - 3_600_000) } } })) >= perIp) {
      await this.security.record('otp_ip_limit', ctx, { details: { perHour: perIp } });
      throw tooMany('otp_ip_limit', 'از این شبکه کد زیادی درخواست شده است؛ کمی بعد دوباره امتحان کنید');
    }
    const perDay = this.cfg.get('OTP_MAX_SMS_PER_DAY');
    const day = new Date(Date.now() - 86_400_000);
    if (perDay > 0 && (await this.prisma.otpCode.count({ where: { channel: 'sms', createdAt: { gt: day } } })) >= perDay) {
      const already = await this.prisma.securityEvent.count({ where: { eventType: 'otp_global_limit', createdAt: { gt: day } } });
      await this.security.record('otp_global_limit', ctx, { details: { perDay } });
      if (!already)
        await this.security.alert(
          'سقف روزانهٔ پیامک پر شد',
          `در ۲۴ ساعت گذشته ${perDay} کد پیامکی فرستاده شده و ارسال کد متوقف شد.\nاگر حمله نیست، OTP_MAX_SMS_PER_DAY را بالا ببرید.`,
        );
      throw tooMany('otp_daily_limit', 'ارسال پیامک موقتاً ممکن نیست؛ کمی بعد دوباره امتحان کنید');
    }
  }

  /** Creates and sends a code. Limits: one per OTP_RESEND_SEC, OTP_MAX_PER_HOUR per target+purpose, plus the SMS budget. */
  async send(target: string, channel: OtpChannel, purpose: OtpPurpose, ctx: SecurityContext = {}) {
    const now = Date.now();
    const recent = await this.prisma.otpCode.findMany({
      where: { target, purpose, createdAt: { gt: new Date(now - 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const resend = this.cfg.get('OTP_RESEND_SEC') * 1000;
    if (recent[0] && now - recent[0].createdAt.getTime() < resend) {
      const retryAfter = Math.ceil((resend - (now - recent[0].createdAt.getTime())) / 1000);
      throw tooMany('otp_wait', `برای ارسال دوباره ${retryAfter} ثانیه صبر کنید`, { retryAfter });
    }
    if (recent.length >= this.cfg.get('OTP_MAX_PER_HOUR')) throw tooMany('otp_hourly_limit', 'تعداد درخواست کد زیاد بوده است؛ یک ساعت دیگر دوباره امتحان کنید');
    if (channel === 'sms') await this.assertSmsBudget(ctx);

    const code = numericCode(OTP_DIGITS);
    const ttl = this.cfg.get('OTP_TTL_SEC');
    // only the newest code of a target+purpose is valid
    await this.prisma.otpCode.updateMany({ where: { target, purpose, consumedAt: null }, data: { consumedAt: new Date() } });
    await this.prisma.otpCode.create({ data: { target, channel, purpose, codeHash: this.hash(purpose, target, code), expiresAt: new Date(now + ttl * 1000), ip: ctx.ip ?? null } });

    if (channel === 'sms') await this.sms.sendOtp(target, code);
    else await this.mail.send(target, 'کد تأیید IEEE تبریز', `کد تأیید شما: ${code}\nاین کد ${Math.round(ttl / 60)} دقیقه اعتبار دارد.`);
    return this.shape();
  }

  /** Throws if wrong/expired; consumes the code on success. */
  async verify(target: string, purpose: OtpPurpose, code: string) {
    const row = await this.prisma.otpCode.findFirst({ where: { target, purpose, consumedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!row || row.expiresAt < new Date()) throw badRequest('otp_expired', 'کد منقضی شده است؛ دوباره کد بگیرید');
    const max = this.cfg.get('OTP_MAX_ATTEMPTS');
    if (row.attempts >= max) throw tooMany('otp_locked', 'تعداد تلاش‌ها زیاد بود؛ کد جدید بگیرید');
    // count the attempt first, atomically, so parallel guesses can't exceed the limit
    const bumped = await this.prisma.otpCode.updateMany({ where: { id: row.id, attempts: { lt: max }, consumedAt: null }, data: { attempts: { increment: 1 } } });
    if (bumped.count !== 1) throw tooMany('otp_locked', 'تعداد تلاش‌ها زیاد بود؛ کد جدید بگیرید');
    if (!safeEqualHex(row.codeHash, this.hash(purpose, target, String(code).trim()))) {
      const left = max - row.attempts - 1;
      throw badRequest('otp_wrong', left > 0 ? `کد اشتباه است؛ ${left} بار دیگر می‌توانید امتحان کنید` : 'کد اشتباه است؛ کد جدید بگیرید', { attemptsLeft: left });
    }
    const used = await this.prisma.otpCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (used.count !== 1) throw badRequest('otp_expired', 'کد منقضی شده است؛ دوباره کد بگیرید');
  }
}
