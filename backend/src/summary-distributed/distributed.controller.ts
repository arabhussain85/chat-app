// POST /distributed/trigger-now — manually fire the full flow for testing
import { Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DistributedSchedulerService } from './distributed-scheduler.service';

@Controller('distributed')
export class DistributedController {
  constructor(private scheduler: DistributedSchedulerService) {}

  @UseGuards(JwtAuthGuard)
  @Post('trigger-now')
  async triggerNow() {
    await this.scheduler.triggerNow();
    return {
      message: 'Distributed flow queued — watch backend logs for the pipeline',
    };
  }
}
