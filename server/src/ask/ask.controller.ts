import { Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { requestIdOf } from '../http/request-context.js';
import { parseAskRequest } from './ask-request.js';
import { AskService } from './ask.service.js';

@Controller('ask')
export class AskController {
  constructor(@Inject(AskService) private readonly askService: AskService) {}

  @Post()
  @HttpCode(200)
  async ask(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ answer: string }> {
    const request = parseAskRequest(req.body);
    const answer = await this.askService.ask(request, requestIdOf(res));
    return { answer };
  }
}
