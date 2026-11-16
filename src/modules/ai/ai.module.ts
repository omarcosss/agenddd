import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { AI_TEXT_PROVIDER, type AiTextProvider } from './ai-text-provider.js';
import { AiService } from './ai.service.js';
import { GeminiProvider } from './gemini.provider.js';

@Global()
@Module({
  providers: [
    {
      // Swap the model vendor by returning another `AiTextProvider` here.
      provide: AI_TEXT_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): AiTextProvider | null => {
        const apiKey = config.get('GEMINI_API_KEY', { infer: true });
        const model = config.get('GEMINI_MODEL', { infer: true });
        return apiKey && model ? new GeminiProvider(apiKey, model) : null;
      },
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
