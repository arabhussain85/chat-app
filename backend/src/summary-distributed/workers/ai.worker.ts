// ═══════════════════════════════════════════════════════════════════
// ai.worker.ts — CHILD JOB: call Gemini AI
//
// Queue: ai-queue
// Runs AFTER fetch-messages completes (it's the parent of fetch in the tree).
//
// It reads:   messages[] from fetch-messages result (via getChildrenValues)
// It returns: AI summary text string
//
// HOW getChildrenValues WORKS:
//   When this job's children (fetch-messages) complete, BullMQ stores
//   their return values in Redis. This job calls getChildrenValues()
//   to read those stored results — like reading shared memory.
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DatabaseService } from '../../database/database.service';
import { SummaryService } from '../../summary/summary.service';
import { FetchedMessage } from './fetch.worker';

export const AI_QUEUE = 'ai-queue';

@Processor(AI_QUEUE)
export class AiWorker extends WorkerHost {
  private readonly logger = new Logger(AiWorker.name);

  constructor(
    private db: DatabaseService,
    private summaryService: SummaryService,
  ) {
    super();
  }

  async process(job: Job<{ groupId: number }>): Promise<string> {
    const { groupId } = job.data;
    this.logger.log(`[ai-queue] Generating summary for group ${groupId}`);

    // ── Read child result ─────────────────────────────────────────
    // getChildrenValues() returns: { 'fetch-queue:{jobId}': FetchedMessage[] }
    // We take the first (only) value — the fetch-messages result.
    const childValues = await job.getChildrenValues<FetchedMessage[]>();
    const messages: FetchedMessage[] = Object.values(childValues)[0] ?? [];

    if (messages.length === 0) {
      this.logger.warn(`[ai-queue] No messages from fetch step — skipping AI`);
      return '';
    }

    // Get group name for the prompt
    const group = await this.db.group.findUnique({
      where: { id: groupId },
      select: { name: true },
    });

    let summaryText: string;
    try {
      summaryText = await this.summaryService.generateSummary(
        messages,
        group?.name ?? 'Group',
      );
    } catch {
      // Fallback if Gemini quota exceeded
      this.logger.warn(`[ai-queue] Gemini unavailable — using fallback`);
      summaryText = this.summaryService.buildFallbackSummary(messages);
    }

    this.logger.log(
      `[ai-queue] Summary generated (${summaryText.length} chars)`,
    );
    return summaryText;
  }
}
