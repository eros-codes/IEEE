import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service';
import { Public } from './common/decorators/auth.decorators';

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
  constructor(private app: AppService) {}

  @Get('live')
  live() {
    return { ok: true };
  }

  @Get(['', 'ready'])
  ready() {
    return this.app.ready();
  }
}
