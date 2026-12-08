import { Controller, Get } from '@nestjs/common';

/** Process liveness only: no LLM call and no configuration details. */
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
