import { type ExecutionContext, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { AdminModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AuthGuard } from './common/guards/auth.guard';
import { AppConfig } from './config/app-config';
import { AppConfigModule } from './config/config.module';
import { ContentModule } from './content/content.module';
import { CoursesModule } from './courses/courses.module';
import { EarningsModule } from './earnings/earnings.module';
import { ElectionsModule } from './elections/elections.module';
import { EventsModule } from './events/events.module';
import { FrontendModule } from './frontend/frontend.module';
import { isSiteServer } from './frontend/site-key';
import { InvitesController } from './invites/invites.controller';
import { InvitesService } from './invites/invites.service';
import { JobsModule } from './jobs/jobs.module';
import { MembershipsController } from './memberships/memberships.controller';
import { MembershipsService } from './memberships/memberships.service';
import { CardsController } from './memberships/cards.controller';
import { CardsService } from './memberships/cards.service';
import { NotifyModule } from './notify/notify.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { RbacModule } from './rbac/rbac.module';
import { AdminReferenceController, ReferenceController } from './reference/reference.controller';
import { AdminReferenceService, ReferenceService } from './reference/reference.service';
import { SecurityModule } from './security/security.module';
import { ThrottleStore } from './security/throttle-store';
import { ThrottleStoreModule } from './security/throttle-store.module';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    CommonModule,
    // per IP; auth routes have a stricter @Throttle. Tests run without it unless a spec turns it on.
    ThrottlerModule.forRootAsync({
      imports: [ThrottleStoreModule],
      inject: [AppConfig, ThrottleStore],
      useFactory: (cfg: AppConfig, store: ThrottleStore) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: cfg.get('THROTTLE_LIMIT') }],
        storage: store.storage(),
        skipIf: (ctx: ExecutionContext) => {
          if (process.env.NODE_ENV === 'test' && process.env.THROTTLE_IN_TEST !== '1') return true;
          // the site's server only reads (rendering pages): its key never lifts the limits on sign-in, codes or writes,
          // so a leaked key can't be used to guess passwords or SMS codes
          const req = ctx.switchToHttp().getRequest<Request>();
          return (req.method === 'GET' || req.method === 'HEAD') && isSiteServer(req, cfg.get('FRONTEND_REVALIDATE_SECRET'));
        },
      }),
    }),
    SecurityModule,
    NotifyModule,
    StorageModule,
    JobsModule,
    AuditModule,
    RbacModule,
    AuthModule,
    UsersModule,
    ContentModule,
    PaymentsModule,
    EventsModule,
    CoursesModule,
    AdminModule,
    EarningsModule,
    ElectionsModule,
    FrontendModule,
  ],
  controllers: [AppController, InvitesController, ReferenceController, AdminReferenceController, MembershipsController, CardsController, SettingsController],
  providers: [
    InvitesService,
    AdminReferenceService,
    ReferenceService,
    MembershipsService,
    CardsService,
    SettingsService,
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
