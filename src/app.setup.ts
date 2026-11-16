import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Env } from './config/env.js';

/**
 * Everything `main.ts` does to the application besides listening, so the
 * end-to-end tests run against the same configuration.
 * Call it right after the application is created, before `init()`.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const webOrigin = config.get('WEB_ORIGIN', { infer: true });

  // RNF03: cross-origin writes from a browser are refused, on every route,
  // unless they come from the web app. Server-to-server calls are unaffected.
  app.enableCsrfProtection({ trustedOrigins: [webOrigin] });
  app.useSecurityHeaders();
  app.enableCors({ origin: webOrigin });
  app.enableShutdownHooks();

  // Rate limits per IP need the client's address, not the proxy's.
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  if (trustProxy) {
    (app as NestExpressApplication).set('trust proxy', trustProxy);
  }
}

/** RNF11: OpenAPI document at `/docs-json`, Swagger UI at `/docs`. */
export function setupSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('agenddd API')
      .setDescription(
        [
          'Multi-tenant scheduling API.',
          'Send the access token as `Authorization: Bearer <token>` and the language as `x-lang` (`pt-BR` or `en`).',
          'Every error has the shape `{ statusCode, code, message, errors? }`, with `message` in the requested language.',
        ].join('\n\n'),
      )
      .setVersion('0.1')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('docs', app, document);
}
