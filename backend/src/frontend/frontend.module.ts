import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JobsModule } from '../jobs/jobs.module';
import { RevalidateInterceptor } from './revalidate.interceptor';
import { RevalidateService } from './revalidate.service';
import { SitemapController } from './sitemap.controller';
import { SitemapService } from './sitemap.service';

/** What the Next.js site needs from the API beyond the normal endpoints: cache revalidation and the sitemap list. */
@Module({
  imports: [JobsModule],
  controllers: [SitemapController],
  providers: [SitemapService, RevalidateService, { provide: APP_INTERCEPTOR, useClass: RevalidateInterceptor }],
  exports: [RevalidateService],
})
export class FrontendModule {}
