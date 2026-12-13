import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppConfig } from '../src/config/app-config';
import { AppModule } from '../src/app.module';
import { JobsService } from '../src/jobs/jobs.service';
import { smsOutbox } from '../src/notify/sms.service';
import { mailOutbox } from '../src/notify/mail.service';
import { configureApp } from '../src/setup';

/** The app as main.ts builds it. `env` overrides configuration values for this app only (e.g. { ACCESS_LOG: true }). */
export async function makeApp(env: Record<string, unknown> = {}): Promise<INestApplication> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  if (Object.keys(env).length) {
    const cfg = mod.get(AppConfig);
    const get = cfg.get.bind(cfg);
    jest.spyOn(cfg, 'get').mockImplementation(((k: string) => (k in env ? env[k] : get(k as never))) as typeof cfg.get);
  }
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export const lastOtp = (phone: string) => {
  const m = [...smsOutbox].reverse().find((x) => x.phone === phone && x.text.startsWith('OTP:'));
  if (!m) throw new Error(`no OTP for ${phone}`);
  return m.text.slice(4);
};
export const lastMailCode = (to: string) => {
  const m = [...mailOutbox].reverse().find((x) => x.to === to);
  if (!m) throw new Error(`no mail for ${to}`);
  return m.text.match(/\d{5}/)![0];
};
export const lastSms = (phone: string) => [...smsOutbox].reverse().find((x) => x.phone === phone)?.text ?? '';
/**
 * The last SMS to `phone`, after every queued job has run: with REDIS_URL notifications go through the queue
 * (after the transaction commits), so reading the outbox right after the request would race the worker.
 */
export async function smsTo(app: INestApplication, phone: string) {
  await app.get(JobsService).drain();
  return lastSms(phone);
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Logs a phone in via OTP (registering it if new). Returns a cookie-keeping agent. */
export async function login(app: INestApplication, phone: string, profile?: { firstNameFa?: string; lastNameFa?: string; email?: string }) {
  const agent = request.agent(app.getHttpServer());
  const first = await agent.post('/api/auth/otp/request').send({ phone });
  if (first.status === 429 && first.body.code === 'otp_wait') {
    await wait(1100); // the same phone logged in a moment ago (another spec); OTP_RESEND_SEC=1 in tests
    await agent.post('/api/auth/otp/request').send({ phone }).expect(200);
  } else if (first.status !== 200) throw new Error(`otp request for ${phone}: ${first.status} ${JSON.stringify(first.body)}`);
  const v = await agent
    .post('/api/auth/otp/verify')
    .send({ phone, code: lastOtp(phone) })
    .expect(200);
  let csrf = v.body.csrfToken as string | undefined;
  if (v.body.isNew) {
    const r = await agent
      .post('/api/auth/register')
      .send({
        signupToken: v.body.signupToken,
        firstNameFa: profile?.firstNameFa ?? 'علی',
        lastNameFa: profile?.lastNameFa ?? 'رضایی',
        email: profile?.email ?? `u${phone}@test.local`,
      })
      .expect(201);
    csrf = r.body.csrfToken;
  }
  // like the site's api.ts: every request of this agent carries the session's CSRF token
  agent.set('X-CSRF-Token', csrf!);
  return agent;
}

/** Minimal MP4: ftyp + moov/mvhd saying `seconds` long (enough for the duration reader and the stream endpoint). */
export function mp4(seconds: number) {
  const box = (type: string, body: Buffer) => {
    const h = Buffer.alloc(8);
    h.writeUInt32BE(8 + body.length);
    h.write(type, 4, 'ascii');
    return Buffer.concat([h, body]);
  };
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12); // timescale
  mvhd.writeUInt32BE(seconds * 1000, 16); // duration
  return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0isomiso2mp41')), box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(4096, 7))]);
}
