import { Module } from '@nestjs/common';
import { ThrottleStore } from './throttle-store';

@Module({ providers: [ThrottleStore], exports: [ThrottleStore] })
export class ThrottleStoreModule {}
