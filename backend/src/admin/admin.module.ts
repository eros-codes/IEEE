import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { DashboardController } from './dashboard.controller';

@Module({ imports: [EventsModule], controllers: [DashboardController] })
export class AdminModule {}
