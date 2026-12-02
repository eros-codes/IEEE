import { Module } from '@nestjs/common';
import { ElectionsController } from './elections.controller';

@Module({ controllers: [ElectionsController] })
export class ElectionsModule {}
