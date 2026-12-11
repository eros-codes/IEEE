import { Global, Module } from '@nestjs/common';
import { ImagesService } from './images.service';
import { ProtectedFiles } from './protected-files';
import { PrivateStorage, StorageService } from './storage.service';

@Global()
@Module({ providers: [StorageService, ImagesService, PrivateStorage, ProtectedFiles], exports: [StorageService, ImagesService, PrivateStorage, ProtectedFiles] })
export class StorageModule {}
