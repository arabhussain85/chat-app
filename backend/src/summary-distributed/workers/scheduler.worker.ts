// ═══════════════════════════════════════════════════════════════════
// scheduler.worker.ts — SCHEDULER: creates one Flow per active group
//
// Queue: scheduler-queue
// This is the ENTRY POINT of the entire Phase 5 system.
//
// It runs every 24 hours (repeatable job).
// For each active group it creates one BullMQ Flow using FlowProducer.
//
// ─── WHAT IS FlowProducer? ──────────────────────────────────────────
//  Normal queue.add() → adds ONE job.
//  flowProducer.add() → adds a TREE of jobs atomically:
//    - Parent + children are all added to Redis in one operation
//    - Children are immediately placed in "waiting" state
//    - Parent is placed in "waiting-children" state
//    - As children complete, parent moves toward "waiting"
//    - When ALL children done → parent moves to "waiting" → worker picks it up
//
// ─── THE NESTED TREE (sequential pipeline) ──────────────────────────
//  group-summary (parent)
//    └── publish-summary
//          └── save-summary
//                └── generate-ai-summary
//                      └── fetch-messages  ← runs FIRST (leaf)
//
//  Nesting = sequence. Each level waits for its child before running.
//  This gives us: fetch → ai → save → publish → parent ✅
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost, InjectFlowProducer } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FlowProducer, Job } from 'bullmq';
import { DatabaseService } from '../../database/database.service';
import { FETCH_QUEUE } from './fetch.worker';
import { AI_QUEUE } from './ai.worker';
import { SAVE_QUEUE } from './save.worker';
import { PUBLISH_QUEUE } from './publish.worker';
import { GROUP_SUMMARY_QUEUE } from './group-summary.worker';

export const SCHEDULER_QUEUE = 'scheduler-queue';
export const SCHEDULER_JOB = 'daily-summary-scheduler';
export const SUMMARY_FLOW_NAME = 'summary-flow';

@Processor(SCHEDULER_QUEUE)
export class SchedulerWorker extends WorkerHost {
  private readonly logger = new Logger(SchedulerWorker.name);

  constructor(
    private db: DatabaseService,
    // FlowProducer lets us create parent-child job trees
    @InjectFlowProducer(SUMMARY_FLOW_NAME) private flowProducer: FlowProducer,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    this.logger.log(
      `[scheduler-queue] Job #${job.id} started — finding active groups`,
    );

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Find groups with USER messages in the last 24h
    const activeGroups = await this.db.message.findMany({
      where: { type: 'USER', createdAt: { gte: since } },
      select: { groupId: true },
      distinct: ['groupId'],
    });

    this.logger.log(
      `[scheduler-queue] Found ${activeGroups.length} active group(s)`,
    );

    if (activeGroups.length === 0) {
      this.logger.log('[scheduler-queue] Nothing to process — done.');
      return;
    }

    // For each active group, create one Flow (a nested tree of jobs)
    for (const { groupId } of activeGroups) {
      await this.createGroupFlow(groupId, since);
    }

    this.logger.log(
      `[scheduler-queue] Created ${activeGroups.length} flow(s) in Redis`,
    );
  }

  // ── createGroupFlow ────────────────────────────────────────────────
  // Builds the nested job tree for one group.
  //
  // Structure (bottom → top = execution order):
  //   fetch-messages (runs first, leaf)
  //     → generate-ai-summary (reads fetch result)
  //       → save-summary (reads AI result)
  //         → publish-summary (reads save result)
  //           → group-summary (parent, runs last)
  // ─────────────────────────────────────────────────────────────────
  private async createGroupFlow(groupId: number, since: Date): Promise<void> {
    await this.flowProducer.add({
      // ── TOP: parent job (runs last) ──────────────────────────────
      name: SCHEDULER_JOB,
      queueName: GROUP_SUMMARY_QUEUE,
      data: { groupId },
      opts: { attempts: 2 },

      children: [
        {
          // ── LEVEL 2: publish (runs after save) ─────────────────────
          name: 'publish-summary',
          queueName: PUBLISH_QUEUE,
          data: { groupId },
          opts: { attempts: 2 },

          children: [
            {
              // ── LEVEL 3: save (runs after AI) ────────────────────────
              name: 'save-summary',
              queueName: SAVE_QUEUE,
              data: { groupId },
              opts: { attempts: 2 },

              children: [
                {
                  // ── LEVEL 4: AI (runs after fetch) ─────────────────────
                  name: 'generate-ai-summary',
                  queueName: AI_QUEUE,
                  data: { groupId },
                  opts: { attempts: 2 },

                  children: [
                    {
                      // ── LEVEL 5: fetch (runs FIRST — leaf) ───────────────
                      name: 'fetch-messages',
                      queueName: FETCH_QUEUE,
                      data: { groupId, since: since.toISOString() },
                      opts: { attempts: 3 },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    this.logger.log(`[scheduler-queue] Flow created for group ${groupId}`);
  }
}
