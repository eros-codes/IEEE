import { Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { AppConfig } from '../config/app-config';

export const mailOutbox: { to: string; subject: string; text: string }[] = [];

@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');
  private readonly tx?: Transporter;
  constructor(private cfg: AppConfig) {
    if (cfg.get('MAIL_DRIVER') === 'smtp') {
      const port = cfg.get('SMTP_PORT');
      this.tx = createTransport({
        host: cfg.get('SMTP_HOST'),
        port,
        secure: port === 465,
        auth: cfg.get('SMTP_USER') ? { user: cfg.get('SMTP_USER'), pass: cfg.get('SMTP_PASS') } : undefined,
      });
    }
  }
  async send(to: string, subject: string, text: string, html?: string) {
    if (!this.tx) {
      mailOutbox.push({ to, subject, text });
      this.log.log(`to ${to}: ${subject} — ${text}`);
      return;
    }
    await this.tx.sendMail({ from: this.cfg.get('MAIL_FROM'), to, subject, text, html });
  }
}
