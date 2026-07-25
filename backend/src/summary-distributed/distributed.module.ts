// ═══════════════════════════════════════════════════════════════════
// distributed.module.ts — Phase 5: all queues, workers, flow producer
//
// ─── WHAT'S DIFFERENT FROM Phase 4 ─────────────────────────────────
//  Phase 4: ONE queue, ONE processor, ONE class does everything.
//  Phase 5: FIVE queues, SIX workers, FlowProducer coordinates them.
//
// ─── QUEUES REGISTERED ──────────────────────────────────────────────
//  scheduler-queue     → the 24h repeatable entry point
//  group-summary-queue → parent jobs (one per active group)
//  fetch-queue         → fetch messages from DB
//  ai-queue            → call Gemini AI
//  save-queue          → save SYSTEM message to DB
//  publish-queue       → broadcast via WebSocket
//
// ─── FLOW PRODUCER ──────────────────────────────────────────────────
//  BullModule.registerFlowProducer() → registers a FlowProducer
//  @InjectFlowProducer('summary-flow') → injects it into SchedulerWorker
//  FlowProducer.add() → creates the nested parent-child job tree
// ═══════════════════════════════════════════════════════════════════

import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ChatModule } from '../chat/chat.module';
import { SummaryService } from '../summary/summary.service';

import { SCHEDULER_QUEUE, SUMMARY_FLOW_NAME } from './workers/scheduler.worker';
import { GROUP_SUMMARY_QUEUE } from './workers/group-summary.worker';
import { FETCH_QUEUE } from './workers/fetch.worker';
import { AI_QUEUE } from './workers/ai.worker';
import { SAVE_QUEUE } from './workers/save.worker';
import { PUBLISH_QUEUE } from './workers/publish.worker';

import { SchedulerWorker } from './workers/scheduler.worker';
import { GroupSummaryWorker } from './workers/group-summary.worker';
import { FetchWorker } from './workers/fetch.worker';
import { AiWorker } from './workers/ai.worker';
import { SaveWorker } from './workers/save.worker';
import { PublishWorker } from './workers/publish.worker';

import { DistributedSchedulerService } from './distributed-scheduler.service';
import { DistributedController } from './distributed.controller';

@Module({
  imports: [
    // Redis connection (same Redis, different queues)
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
        },
      }),
      inject: [ConfigService],
    }),

    // Register all 5 queues
    BullModule.registerQueue(
      { name: SCHEDULER_QUEUE },
      { name: GROUP_SUMMARY_QUEUE },
      { name: FETCH_QUEUE },
      { name: AI_QUEUE },
      { name: SAVE_QUEUE },
      { name: PUBLISH_QUEUE },
    ),

    // Register the FlowProducer (creates parent-child job trees)
    BullModule.registerFlowProducer({ name: SUMMARY_FLOW_NAME }),

    DatabaseModule,  // workers need Prisma
    ChatModule,      // PublishWorker needs ChatGateway
  ],

  providers: [
    // ── Workers (one per queue) ──────────────────────────────────
    SchedulerWorker,       // scheduler-queue   — finds groups, creates flows
    GroupSummaryWorker,    // group-summary-queue — parent, logs completion
    FetchWorker,           // fetch-queue        — queries messages from DB
    AiWorker,              // ai-queue           — calls Gemini
    SaveWorker,            // save-queue         — saves SYSTEM message
    PublishWorker,         // publish-queue      — broadcasts via WebSocket

    // ── Services ─────────────────────────────────────────────────
    DistributedSchedulerService,  // registers repeatable job on startup
    SummaryService,               // Gemini AI logic (reused from Phase 4)
  ],

  controllers: [DistributedController],
})
export class DistributedModule {}
