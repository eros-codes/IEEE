import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JobsService } from './jobs/jobs.service';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(
    private prisma: PrismaService,
    private jobs: JobsService,
  ) {}

  async ready() {
    const [db, redis] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(
        () => true,
        () => false,
      ),
      this.jobs.ping(),
    ]);
    const checks = { database: db ? 'up' : 'down', redis: this.jobs.mode === 'redis' ? (redis ? 'up' : 'down') : 'not_used' };
    if (!db || !redis) throw new HttpException({ statusCode: 503, code: 'not_ready', message: 'service unavailable', checks }, HttpStatus.SERVICE_UNAVAILABLE);
    return { ok: true, time: new Date().toISOString(), checks };
  }
}
