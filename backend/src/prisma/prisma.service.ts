import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { pgAdapter } from './adapter';
import { PrismaClient } from '../generated/prisma/client';
import { AppConfig } from '../config/app-config';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(cfg: AppConfig) {
    super({ adapter: pgAdapter(cfg.get('DATABASE_URL')) });
  }
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
