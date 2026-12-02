import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { SmsService } from './sms.service';

@Global()
@Module({ providers: [SmsService, MailService], exports: [SmsService, MailService] })
export class NotifyModule {}
