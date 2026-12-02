import { Global, Module } from '@nestjs/common';
import { ImagesService } from './images.service';
import { PrivateStorage, StorageService } from './storage.service';

@Global()
@Module({ providers: [StorageService, ImagesService, PrivateStorage], exports: [StorageService, ImagesService, PrivateStorage] })
export class StorageModule {}
