import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import './auth-types.js';
import { CredentialsService } from './credentials.service.js';
import { MeEmailController } from './me-email.controller.js';
import { MePhoneController } from './me-phone.controller.js';
import { PhoneAuthController } from './phone-auth.controller.js';
import { PhoneAuthService } from './phone-auth.service.js';
import { PHONE_VERIFIER, type PhoneVerifier } from './phone-verifier.js';
import { TwilioVerifyClient } from './twilio-verify.client.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { TypeOrmRefreshTokenStore } from './refresh-token.store.js';
import { WelcomeMail } from './welcome.mail.js';

@Module({
  imports: [UsersModule],
  controllers: [
    AuthController,
    PhoneAuthController,
    MePhoneController,
    MeEmailController,
  ],
  providers: [
    CredentialsService,
    WelcomeMail,
    JwtAuth,
    TypeOrmRefreshTokenStore,
    {
      // Swap the SMS provider by returning another `PhoneVerifier` here.
      provide: PHONE_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PhoneVerifier | null => {
        const accountSid = config.get('TWILIO_ACCOUNT_SID', { infer: true });
        const authToken = config.get('TWILIO_AUTH_TOKEN', { infer: true });
        const serviceSid = config.get('TWILIO_VERIFY_SERVICE_SID', {
          infer: true,
        });
        return accountSid && authToken && serviceSid
          ? TwilioVerifyClient.fromCredentials(
              accountSid,
              authToken,
              serviceSid,
            )
          : null;
      },
    },
    PhoneAuthService,
  ],
})
export class AuthModule {}
