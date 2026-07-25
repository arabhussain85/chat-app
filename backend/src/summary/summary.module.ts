// ═══════════════════════════════════════════════════════════════════
// summary.module.ts — wires everything together for Phase 4
//
// ─── WHAT THIS MODULE REGISTERS ─────────────────────────────────────
//  1. BullMQ queue ('chat-summary') — the Redis-backed job queue
//  2. SummaryScheduler — registers the repeatable job on startup
//  3. SummaryProcessor — the worker that processes jobs
//  4. SummaryService   — calls Gemini AI
//  5. SummaryController — POST /summary/trigger-now
//
// ─── BULLMQ SETUP ───────────────────────────────────────────────────
//  BullModule.forRoot()      — tells BullMQ how to connect to Redis (once)
//  BullModule.registerQueue() — creates a named queue in Redis
//
//  A "queue" is just a Redis key prefix. All jobs for 'chat-summary'
//  are stored under keys like: "bull:chat-summary:waiting", etc.
//
// ─── WHY IMPORT ChatModule? ─────────────────────────────────────────
//  SummaryProcessor needs ChatGateway to broadcast SYSTEM messages.
//  ChatModule exports ChatGateway, so importing it here makes it available.
// ═══════════════════════════════════════════════════════════════════

import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ChatModule } from '../chat/chat.module';
import { SummaryScheduler, SUMMARY_QUEUE } from './summary.scheduler';
import { SummaryProcessor } from './summary.processor';
import { SummaryService } from './summary.service';
import { SummaryController } from './summary.controller';

@Module({
  imports: [
    // BullModule.forRootAsync() — configure Redis connection from .env
    // We use "Async" because we need ConfigService to read env vars.
    // forRoot sets up the Redis connection ONCE for all queues in the app.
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

    // BullModule.registerQueue() — creates the 'chat-summary' queue in Redis
    // After this, @InjectQueue('chat-summary') works in other classes.
    BullModule.registerQueue({ name: SUMMARY_QUEUE }),

    DatabaseModule,   // SummaryProcessor needs Prisma (DatabaseService)
    ChatModule,       // SummaryProcessor needs ChatGateway (to broadcast)
  ],
  providers: [
    SummaryScheduler,  // schedules the repeatable job
    SummaryProcessor,  // processes jobs (the worker)
    SummaryService,    // calls Gemini AI
  ],
  controllers: [SummaryController],
})
export class SummaryModule {}
