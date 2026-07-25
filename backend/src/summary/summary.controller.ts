// ═══════════════════════════════════════════════════════════════════
// summary.controller.ts — HTTP endpoints for the summary feature
//
// POST /summary/trigger-now
//   Manually queues one summary job for testing.
//   Without this, you'd have to wait 24 hours to see it work.
//   Use Postman or curl: POST http://localhost:3000/summary/trigger-now
//   (Requires a valid JWT in the Authorization header)
// ═══════════════════════════════════════════════════════════════════

import { Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SummaryScheduler } from './summary.scheduler';

@Controller('summary')
export class SummaryController {
  constructor(private scheduler: SummaryScheduler) {}

  // Requires JWT so random people can't spam your Gemini API quota
  @UseGuards(JwtAuthGuard)
  @Post('trigger-now')
  async triggerNow() {
    await this.scheduler.triggerNow();
    return { message: 'Summary job queued — check backend logs for progress' };
  }
}
