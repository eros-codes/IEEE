import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './common/decorators/auth.decorators';
import { JobsService } from './jobs/jobs.service';
import { PrismaService } from './prisma/prisma.service';

/**
 * Health checks for the orchestrator / load balancer / uptime monitor:
 *  - /health/live  — the process answers (restart it if not). No dependencies, so a database outage doesn't make
 *                    every instance get killed and restarted.
 *  - /health/ready — the database (and Redis, when used) answers: send traffic here. 503 with what failed otherwise.
 *  - /health       — same as ready (kept for existing checks, e.g. the Dockerfile's HEALTHCHECK).
 * They say nothing else about the server (no versions, no hostnames).
 */
@ApiTags('health')
@Controller('health')
@Public()
@SkipThrottle()
export class AppController {
  constructor(
    private prisma: PrismaService,
    private jobs: JobsService,
  ) {}

  @Get('live')
  live() {
    return { ok: true };
  }

  @Get(['', 'ready'])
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
