import { Module } from '@nestjs/common';
import { TiersService } from '../memberships/tiers.service';
import { AttendanceService } from './attendance.service';
import { CertificatesService } from './certificates.service';
import { CompetitionService } from './competition.service';
import { DiscountsService } from './discounts.service';
import { EventAccess } from './event-access.service';
import { AdminEventsController, CheckinController, EventsController } from './events.controller';
import { EventsService } from './events.service';
import { FilesController } from './files.controller';
import { RegistrationsAdminService } from './registrations-admin.service';
import { RegistrationsService } from './registrations.service';
import { SubmissionsService } from './submissions.service';

@Module({
  providers: [
    EventAccess,
    EventsService,
    RegistrationsService,
    RegistrationsAdminService,
    CertificatesService,
    AttendanceService,
    CompetitionService,
    SubmissionsService,
    DiscountsService,
    TiersService,
  ],
  controllers: [EventsController, CheckinController, AdminEventsController, FilesController],
  exports: [EventAccess, CertificatesService, RegistrationsService, TiersService],
})
export class EventsModule {}
