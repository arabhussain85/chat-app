// ═══════════════════════════════════════════════════════════════════
// group-summary.worker.ts — PARENT JOB
//
// Queue: group-summary-queue
// This is the TOP of the tree. It runs LAST — only after ALL children
// (publish → save → ai → fetch) have completed successfully.
//
// WHY does the parent exist?
//   BullMQ Flows requires a parent job. It acts as the coordinator.
//   Its "waiting-children" state IS the coordination — BullMQ
//   automatically moves it to "waiting" once all children are done.
//
// WHAT does the parent do?
//   By the time this runs, everything is already done (fetch, AI,
//   save, broadcast). The parent just logs completion.
//   In a real system, you'd use this to: send Slack notifications,
//   update a dashboard, record audit logs, etc.
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

export const GROUP_SUMMARY_QUEUE = 'group-summary-queue';

@Processor(GROUP_SUMMARY_QUEUE)
export class GroupSummaryWorker extends WorkerHost {
  private readonly logger = new Logger(GroupSummaryWorker.name);

  process(job: Job<{ groupId: number }>): Promise<void> {
    // By the time this runs, the entire pipeline is complete.
    // fetch → ai → save → publish all succeeded.
    this.logger.log(
      `[group-summary-queue] ✅ Full pipeline complete for group ${job.data.groupId} ` +
        `(job #${job.id})`,
    );
    return Promise.resolve();
  }
}
