import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { CacheModule } from '@nestjs/cache-manager';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import {
  AcceptLanguageLocaleResolver,
  HeaderLocaleResolver,
  I18nModule,
  I18nStandardSchemaValidationPipe,
  JsonI18nLoader,
} from '@nestjs/i18n';
import { FileTemplateEngine, MailModule } from '@nestjs/mail';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'node:path';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter.js';
import { ValidationFailedException } from './common/errors/validation.exception.js';
import { SUPPORTED_LOCALES, validateEnv, type Env } from './config/env.js';
import { dataSourceOptions } from './database/data-source.js';
import './i18n/translations.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AgendaModule } from './modules/agenda/agenda.module.js';
import { phoneThrottlerOptions } from './modules/auth/phone-throttle.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AvailabilityModule } from './modules/availability/availability.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { mailTransport } from './modules/notifications/mail-transport.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PublicPageModule } from './modules/public-page/public-page.module.js';
import { ResourcesModule } from './modules/resources/resources.module.js';
import { ServicesModule } from './modules/services/services.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { UsersModule } from './modules/users/users.module.js';

type Config = ConfigService<Env, true>;

@Module({
  imports: [
    // RNF04: configuration comes from the environment and is validated at startup.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) =>
        dataSourceOptions(config.get('DATABASE_URL', { infer: true })),
    }),

    // RNF05: `x-lang` (sent by the web app) wins over `Accept-Language`.
    I18nModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) => ({
        defaultLocale: config.get('DEFAULT_LOCALE', { infer: true }),
        supportedLocales: [...SUPPORTED_LOCALES],
        fallbacks: { pt: 'pt-BR' },
        loader: new JsonI18nLoader({ path: join(import.meta.dirname, 'i18n') }),
        resolvers: [
          new HeaderLocaleResolver('x-lang'),
          new AcceptLanguageLocaleResolver(),
        ],
        missingKey: 'key' as const,
      }),
    }),

    // Authentication before authorization: global guards run in import order.
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          issuer: config.get('JWT_ISSUER', { infer: true }),
          audience: config.get('JWT_AUDIENCE', { infer: true }),
          ttl: config.get('ACCESS_TOKEN_TTL', { infer: true }),
        },
        refreshToken: { ttl: config.get('REFRESH_TOKEN_TTL', { infer: true }) },
        password: {
          logN: config.get('PASSWORD_SCRYPT_LOG_N', { infer: true }),
        },
      }),
    }),
    AuthorizationModule.forRoot(),

    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) => ({
        transport: mailTransport({
          MAIL_TRANSPORT: config.get('MAIL_TRANSPORT', { infer: true }),
          MAIL_DIRECTORY: config.get('MAIL_DIRECTORY', { infer: true }),
          SMTP_URL: config.get('SMTP_URL', { infer: true }),
          RESEND_API_KEY: config.get('RESEND_API_KEY', { infer: true }),
          SENDGRID_API_KEY: config.get('SENDGRID_API_KEY', { infer: true }),
        }),
        templates: new FileTemplateEngine({
          dir: join(import.meta.dirname, 'modules/notifications/templates'),
          layout: 'layout',
          cache: config.get('NODE_ENV', { infer: true }) === 'production',
        }),
        from: config.get('MAIL_FROM', { infer: true }),
      }),
    }),
    ScheduleModule.forRoot(),
    // In memory, per instance: holds generated texts that are cheap to lose.
    CacheModule.register({ isGlobal: true }),
    AiModule,
    // Used by the phone sign-in routes only: no guard is registered globally.
    ThrottlerModule.forRoot(phoneThrottlerOptions),

    HealthModule,
    UsersModule,
    AuthModule,
    TenantsModule,
    ResourcesModule,
    ServicesModule,
    PublicPageModule,
    AgendaModule,
    AvailabilityModule,
    BookingsModule,
    NotificationsModule,
    DashboardModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new I18nStandardSchemaValidationPipe({
        exceptionFactory: (issues) =>
          ValidationFailedException.fromIssues(issues),
      }),
    },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
