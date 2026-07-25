// ═══════════════════════════════════════════════════════════════════
// distributed-scheduler.service.ts
//
// Registers the repeatable job in scheduler-queue on app startup.
// Same concept as SummaryScheduler in Phase 4, but now the job
// triggers the full distributed flow instead of a single processor.
// ═══════════════════════════════════════════════════════════════════
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SCHEDULER_QUEUE, SCHEDULER_JOB } from './workers/scheduler.worker';

@Injectable()
export class DistributedSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(DistributedSchedulerService.name);

  constructor(
    @InjectQueue(SCHEDULER_QUEUE) private schedulerQueue: Queue,
  ) {}

  async onModuleInit() {
    // Remove old schedule to avoid duplicates on restart
    await this.schedulerQueue.removeRepeatable(SCHEDULER_JOB, {
      every: 24 * 60 * 60 * 1000,
    });

    await this.schedulerQueue.add(
      SCHEDULER_JOB,
      {},
      {
        jobId: 'distributed-daily-summary',
        repeat: { every: 24 * 60 * 60 * 1000 },
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );

    this.logger.log('Distributed scheduler registered (every 24h)');
  }

  async triggerNow(): Promise<void> {
    const job = await this.schedulerQueue.add(
      SCHEDULER_JOB,
      { manual: true },
      { removeOnComplete: true, attempts: 1 },
    );
    this.logger.log(`Manual trigger queued as job #${job.id}`);
  }
}
