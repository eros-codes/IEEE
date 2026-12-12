import { Global, Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module';
import { MailService } from './mail.service';
import { SmsService } from './sms.service';

@Global()
@Module({ imports: [JobsModule], providers: [SmsService, MailService], exports: [SmsService, MailService] })
export class NotifyModule {}
