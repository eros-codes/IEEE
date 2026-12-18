import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { FrontendModule } from '../frontend/frontend.module';
import { AttachmentsService } from './attachments.service';
import { CourseAccess } from './course-access';
import { AdminCoursesController, CoursesController } from './courses.controller';
import { AdminCoursesService, CoursesService } from './courses.service';
import { EnrollmentsService } from './enrollments.service';
import { ExamsService } from './exams.service';
import { HlsService } from './hls.service';
import { MediaController } from './media.controller';
import { PlaybackAdminController } from './playback-admin.controller';
import { PlaybackAdminService } from './playback-admin.service';
import { PlaybackService } from './playback.service';
import { TeachingController } from './teaching.controller';
import { TeachingService } from './teaching.service';
import { VodService } from './vod.service';

@Module({
  imports: [EventsModule, FrontendModule],
  providers: [
    TeachingService,
    AdminCoursesService,
    CourseAccess,
    CoursesService,
    EnrollmentsService,
    ExamsService,
    VodService,
    PlaybackService,
    HlsService,
    PlaybackAdminService,
    AttachmentsService,
  ],
  controllers: [CoursesController, AdminCoursesController, MediaController, TeachingController, PlaybackAdminController],
})
export class CoursesModule {}
