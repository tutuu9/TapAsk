import { Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { requestIdOf } from '../http/request-context.js';
import { parseDecodeRequest } from './decode-request.js';
import { DecodeService } from './decode.service.js';

@Controller('decode')
export class DecodeController {
  constructor(
    @Inject(DecodeService) private readonly decodeService: DecodeService,
  ) {}

  @Post()
  @HttpCode(200)
  async decode(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ candidates: string[] }> {
    const request = parseDecodeRequest(req.body);
    const candidates = await this.decodeService.decode(
      request,
      requestIdOf(res),
    );
    return { candidates };
  }
}
