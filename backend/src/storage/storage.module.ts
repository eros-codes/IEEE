import { Global, Module } from '@nestjs/common';
import { FileGc } from './file-gc.service';
import { ImagesService } from './images.service';
import { ProtectedFiles } from './protected-files';
import { PrivateStorage, StorageService } from './storage.service';

@Global()
@Module({ providers: [StorageService, ImagesService, PrivateStorage, ProtectedFiles, FileGc], exports: [StorageService, ImagesService, PrivateStorage, ProtectedFiles, FileGc] })
export class StorageModule {}
