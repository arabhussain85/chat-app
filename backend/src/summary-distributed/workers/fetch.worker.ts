// ═══════════════════════════════════════════════════════════════════
// fetch.worker.ts — CHILD JOB: fetch messages from DB
//
// Queue: fetch-queue
// This is the LEAF node in the BullMQ Flow tree — it runs FIRST.
//
// It receives: { groupId, since }
// It returns:  an array of formatted message objects
//
// The return value is stored in Redis. The next worker up the tree
// (ai.worker.ts) reads it via job.getChildrenValues()
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DatabaseService } from '../../database/database.service';

export const FETCH_QUEUE = 'fetch-queue';

export interface FetchedMessage {
  sender: string;
  content: string;
  time: string;
}

@Processor(FETCH_QUEUE)
export class FetchWorker extends WorkerHost {
  private readonly logger = new Logger(FetchWorker.name);

  constructor(private db: DatabaseService) {
    super();
  }

  async process(
    job: Job<{ groupId: number; since: string }>,
  ): Promise<FetchedMessage[]> {
    const { groupId, since } = job.data;
    this.logger.log(`[fetch-queue] Fetching messages for group ${groupId}`);

    const messages = await this.db.message.findMany({
      where: {
        groupId,
        type: 'USER',
        createdAt: { gte: new Date(since) },
      },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const formatted: FetchedMessage[] = messages.map((m) => ({
      sender: m.user?.name ?? 'Unknown',
      content: m.content,
      time: m.createdAt.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }));

    this.logger.log(
      `[fetch-queue] Found ${formatted.length} messages → returning to parent`,
    );

    // Returning data here stores it in Redis
    // The ai.worker reads it via: job.getChildrenValues()
    return formatted;
  }
}
