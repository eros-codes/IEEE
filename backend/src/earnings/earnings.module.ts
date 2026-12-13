import { EarningsService } from './earnings.service';
import { Module } from '@nestjs/common';
import { EarningsController } from './earnings.controller';

@Module({ controllers: [EarningsController], providers: [EarningsService] })
export class EarningsModule {}
