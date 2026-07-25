// ═══════════════════════════════════════════════════════════════════
// summary.scheduler.ts — registers the repeatable BullMQ job
//
// ─── WHAT THIS FILE DOES ────────────────────────────────────────────
//  When the NestJS app starts, this class:
//  1. Gets a reference to the BullMQ 'chat-summary' queue
//  2. Adds a REPEATABLE job called 'chat-summary-scheduler'
//     that automatically re-runs every 24 hours
//
//  It does NOT run the job itself — it just schedules it.
//  The actual work happens in SummaryProcessor.
//
// ─── HOW REPEATABLE JOBS WORK ───────────────────────────────────────
//  BullMQ stores the repeat schedule in Redis.
//  Every time the job finishes, BullMQ checks: "when should it run next?"
//  and auto-adds a new job at that time.
//
//  You can see all scheduled jobs in Redis:
//    redis-cli KEYS "bull:chat-summary:*"
//
// ─── HOW TO CHANGE THE INTERVAL ─────────────────────────────────────
//  every: 24 * 60 * 60 * 1000  = every 24 hours (milliseconds)
//  every: 60 * 1000             = every 1 minute (for testing)
//  every: 60 * 60 * 1000        = every 1 hour
//
// ─── MANUAL TRIGGER ─────────────────────────────────────────────────
//  SummaryController exposes POST /summary/trigger-now
//  which calls triggerNow() below — adds one immediate job for testing.
// ═══════════════════════════════════════════════════════════════════

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export const SUMMARY_QUEUE = 'chat-summary';
export const SUMMARY_JOB   = 'chat-summary-scheduler';

@Injectable()
export class SummaryScheduler implements OnModuleInit {
  private readonly logger = new Logger(SummaryScheduler.name);

  constructor(
    // @InjectQueue('chat-summary') — injects the BullMQ Queue object
    // registered in summary.module.ts
    @InjectQueue(SUMMARY_QUEUE) private queue: Queue,
  ) {}

  // onModuleInit() — NestJS calls this automatically after the module loads.
  // Perfect place to register the repeatable job — runs once on startup.
  async onModuleInit() {
    // Remove any old versions of this job (prevents duplicates on restart)
    await this.queue.removeRepeatable(SUMMARY_JOB, {
      every: 24 * 60 * 60 * 1000,
    });

    // Add the repeatable job
    // jobId: unique key — BullMQ won't add a duplicate with the same jobId
    // repeat.every: milliseconds between runs
    await this.queue.add(
      SUMMARY_JOB,
      {},  // no data needed — the processor queries the DB itself
      {
        jobId: 'daily-summary-repeatable',
        repeat: { every: 24 * 60 * 60 * 1000 },
        // Retry up to 3 times if the job throws an error
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );

    this.logger.log('Daily summary job scheduled (every 24h)');
  }

  // ── triggerNow ───────────────────────────────────────────────────
  // Adds ONE immediate job (no repeat) so you can test without waiting 24h.
  // Called by SummaryController POST /summary/trigger-now
  // ─────────────────────────────────────────────────────────────────
  async triggerNow(): Promise<void> {
    const job = await this.queue.add(
      SUMMARY_JOB,
      { manual: true },
      {
        // removeOnComplete: true → clean up from Redis after done (keeps things tidy)
        removeOnComplete: true,
        attempts: 1,
      },
    );
    this.logger.log(`Manual trigger queued as job #${job.id}`);
  }
}
