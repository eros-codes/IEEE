import { Global, Module } from '@nestjs/common';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';

@Global()
@Module({ providers: [SecurityService], controllers: [SecurityController], exports: [SecurityService] })
export class SecurityModule {}
