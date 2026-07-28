// ═══════════════════════════════════════════════════════════════════
// save.worker.ts — CHILD JOB: save SYSTEM message to database
//
// Queue: save-queue
// Runs AFTER generate-ai-summary completes.
//
// It reads:   summary text from ai-queue result (via getChildrenValues)
// It returns: the saved message ID
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DatabaseService } from '../../database/database.service';

export const SAVE_QUEUE = 'save-queue';

@Processor(SAVE_QUEUE)
export class SaveWorker extends WorkerHost {
  private readonly logger = new Logger(SaveWorker.name);

  constructor(private db: DatabaseService) {
    super();
  }
 
  async process(job: Job<{ groupId: number }>): Promise<number> {
    const { groupId } = job.data;
    this.logger.log(`[save-queue] Saving summary for group ${groupId}`);

    // Read summary text from the ai-queue child result
    const childValues = await job.getChildrenValues<string>();
    const summaryText: string = Object.values(childValues)[0] ?? '';

    if (!summaryText) {
      this.logger.warn(`[save-queue] Empty summary — skipping save`);
      return -1;
    }

    const dateStr = new Date().toLocaleDateString([], {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });

    const saved = await this.db.message.create({
      data: {
        content: `📋 Daily Summary — ${dateStr}\n\n${summaryText}`,
        type: 'SYSTEM',
        groupId,
        userId: null,
      },
    });

    this.logger.log(`[save-queue] SYSTEM message saved → id:${saved.id}`);
    return saved.id;
  }
}
