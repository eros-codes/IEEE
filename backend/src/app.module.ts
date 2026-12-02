import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppConfig } from './config/app-config';
import { SecurityModule } from './security/security.module';
import { ThrottleStore } from './security/throttle-store';
import { ThrottleStoreModule } from './security/throttle-store.module';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AuthGuard } from './common/guards/auth.guard';
import { AppConfigModule } from './config/config.module';
import { ContentModule } from './content/content.module';
import { JobsModule } from './jobs/jobs.module';
import { EventsModule } from './events/events.module';
import { PaymentsModule } from './payments/payments.module';
import { CoursesModule } from './courses/courses.module';
import { EarningsModule } from './earnings/earnings.module';
import { ElectionsModule } from './elections/elections.module';
import { FrontendModule } from './frontend/frontend.module';
import { InvitesController } from './invites/invites.controller';
import { MembershipsController } from './memberships/memberships.controller';
import { NotifyModule } from './notify/notify.module';
import { PrismaModule } from './prisma/prisma.module';
import { RbacModule } from './rbac/rbac.module';
import { AdminReferenceController, ReferenceController } from './reference/reference.controller';
import { SettingsController } from './settings/settings.controller';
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
        skipIf: () => process.env.NODE_ENV === 'test' && process.env.THROTTLE_IN_TEST !== '1',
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
  controllers: [AppController, InvitesController, ReferenceController, AdminReferenceController, MembershipsController, SettingsController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
