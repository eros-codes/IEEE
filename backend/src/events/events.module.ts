import { Module } from '@nestjs/common';
import { CertificatesService } from './certificates.service';
import { EventAccess } from './event-access.service';
import { AdminEventsController, CheckinController, EventsController } from './events.controller';
import { EventsService } from './events.service';
import { FilesController } from './files.controller';
import { RegistrationsService } from './registrations.service';

@Module({
  providers: [EventAccess, EventsService, RegistrationsService, CertificatesService],
  controllers: [EventsController, CheckinController, AdminEventsController, FilesController],
  exports: [EventAccess, CertificatesService, RegistrationsService],
})
export class EventsModule {}
