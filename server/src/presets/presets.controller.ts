import { Controller, Get, Inject } from '@nestjs/common';
import {
  PRESETS,
  type Preset,
  type PublicPreset,
  toPublicPresets,
} from '../config/presets.js';

@Controller('presets')
export class PresetsController {
  private readonly response: { presets: PublicPreset[] };

  constructor(@Inject(PRESETS) presets: readonly Preset[]) {
    this.response = { presets: toPublicPresets(presets) };
  }

  @Get()
  list(): { presets: PublicPreset[] } {
    return this.response;
  }
}
