import { Global, Module } from '@nestjs/common';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';

@Global()
@Module({ providers: [RbacService], controllers: [RbacController], exports: [RbacService] })
export class RbacModule {}
