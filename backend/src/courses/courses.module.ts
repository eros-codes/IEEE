import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { FrontendModule } from '../frontend/frontend.module';
import { CourseAccess } from './course-access';
import { AdminCoursesController, CoursesController } from './courses.controller';
import { AdminCoursesService, CoursesService } from './courses.service';
import { EnrollmentsService } from './enrollments.service';
import { ExamsService } from './exams.service';
import { MediaController } from './media.controller';
import { TeachingController } from './teaching.controller';
import { TeachingService } from './teaching.service';
import { VodService } from './vod.service';

@Module({
  imports: [EventsModule, FrontendModule],
  providers: [TeachingService, AdminCoursesService, CourseAccess, CoursesService, EnrollmentsService, ExamsService, VodService],
  controllers: [CoursesController, AdminCoursesController, MediaController, TeachingController],
})
export class CoursesModule {}
