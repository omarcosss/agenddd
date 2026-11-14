import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp, setupSwagger } from './app.setup.js';
import type { Env } from './config/env.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // RNF10: `LOG_FORMAT=json` writes one JSON object per line.
    logger: new ConsoleLogger({ json: process.env.LOG_FORMAT === 'json' }),
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  configureApp(app);
  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    setupSwagger(app);
  }
  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
