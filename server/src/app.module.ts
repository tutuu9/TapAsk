import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AskBodyMiddleware } from './ask/ask-body.middleware.js';
import { AskRateLimiter } from './ask/ask-rate-limiter.js';
import { AskController } from './ask/ask.controller.js';
import { AskService } from './ask/ask.service.js';
import { DeviceAuthMiddleware } from './auth/device-auth.middleware.js';
import { CLOCK, systemClock } from './common/clock.js';
import {
  APP_CONFIG,
  type AppConfig,
  loadAppConfig,
} from './config/app-config.js';
import {
  DEFAULT_PRESETS_PATH,
  loadPresetsFile,
  PRESETS,
} from './config/presets.js';
import { DecodeController } from './decode/decode.controller.js';
import { DecodeService } from './decode/decode.service.js';
import { loadWordIndex, WORD_INDEX } from './decode/word-index.js';
import { HealthController } from './health/health.controller.js';
import { ApiExceptionFilter } from './http/api-exception.filter.js';
import { createLlmClient } from './llm/create-llm-client.js';
import { LLM_CLIENT } from './llm/llm-client.js';
import { PresetsController } from './presets/presets.controller.js';

@Module({
  controllers: [
    HealthController,
    PresetsController,
    AskController,
    DecodeController,
  ],
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadAppConfig(process.env) },
    {
      provide: PRESETS,
      useFactory: () => loadPresetsFile(DEFAULT_PRESETS_PATH),
    },
    { provide: WORD_INDEX, useFactory: () => loadWordIndex() },
    { provide: CLOCK, useValue: systemClock },
    {
      provide: LLM_CLIENT,
      useFactory: (config: AppConfig) => createLlmClient(config),
      inject: [APP_CONFIG],
    },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    AskRateLimiter,
    AskService,
    DecodeService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Order matters: the token is checked before the body is read.
    consumer
      .apply(DeviceAuthMiddleware)
      .forRoutes(
        { path: 'presets', method: RequestMethod.GET },
        { path: 'ask', method: RequestMethod.POST },
        { path: 'decode', method: RequestMethod.POST },
      );
    consumer
      .apply(AskBodyMiddleware)
      .forRoutes(
        { path: 'ask', method: RequestMethod.POST },
        { path: 'decode', method: RequestMethod.POST },
      );
  }
}
