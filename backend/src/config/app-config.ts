import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from './env';

/** Typed access to the validated env: `cfg.get('OTP_TTL_SEC')`. */
@Injectable()
export class AppConfig {
  constructor(private readonly cs: ConfigService<Env, true>) {}
  get<K extends keyof Env>(key: K): Env[K] {
    return this.cs.get(key, { infer: true });
  }
  get isProd() {
    return this.get('NODE_ENV') === 'production';
  }
}
