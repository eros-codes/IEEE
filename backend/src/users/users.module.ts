import { Module } from '@nestjs/common';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { MeController } from './me.controller';
import { ProfileService } from './profile.service';

@Module({ providers: [AdminUsersService, ProfileService], controllers: [MeController, AdminUsersController], exports: [ProfileService] })
export class UsersModule {}
