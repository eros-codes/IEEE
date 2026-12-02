import { Module } from '@nestjs/common';
import { AdminUsersController } from './admin-users.controller';
import { MeController } from './me.controller';
import { ProfileService } from './profile.service';

@Module({ providers: [ProfileService], controllers: [MeController, AdminUsersController], exports: [ProfileService] })
export class UsersModule {}
