import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { TokensService } from './tokens.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AuthService, OtpService, TokensService],
  controllers: [AuthController],
  exports: [AuthService, OtpService, TokensService],
})
export class AuthModule {}
