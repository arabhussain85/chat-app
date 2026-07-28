// ═══════════════════════════════════════════════════════════════════
// publish.worker.ts — CHILD JOB: broadcast via WebSocket
//
// Queue: publish-queue
// Runs AFTER save-summary completes.
//
// It reads:   saved message ID from save-queue result
// It fetches: the full message from DB (with user relation)
// It broadcasts: via ChatGateway.broadcastSystemMessage
//
// WHY fetch from DB instead of passing the full message?
//   Job data in Redis should be small. We pass just the ID and
//   re-fetch the full object (with all relations) here.
// ═══════════════════════════════════════════════════════════════════
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DatabaseService } from '../../database/database.service';
import { ChatGateway } from '../../chat/chat.gateway';

export const PUBLISH_QUEUE = 'publish-queue';

@Processor(PUBLISH_QUEUE)
export class PublishWorker extends WorkerHost {
  private readonly logger = new Logger(PublishWorker.name);

  constructor(
    private db: DatabaseService,
    private chatGateway: ChatGateway,
  ) {
    super();
  }

  async process(job: Job<{ groupId: number }>): Promise<void> {
    const { groupId } = job.data;
    this.logger.log(
      `[publish-queue] Broadcasting summary for group ${groupId}`,
    );

    // Read saved message ID from the save-queue child result
    const childValues = await job.getChildrenValues<number>();
    const messageId: number = Object.values(childValues)[0] ?? -1;

    if (messageId === -1) {
      this.logger.warn(`[publish-queue] No message ID — skipping broadcast`);
      return;
    }

    // Fetch the full message with relations (for the WebSocket payload)
    const message = await this.db.message.findUnique({
      where: { id: messageId },
      include: { user: { select: { id: true, name: true, avatar: true } } },
    });

    if (!message) return;

    // Push to all sockets currently in room 'group:{groupId}'
    this.chatGateway.broadcastSystemMessage(groupId, message);
    this.logger.log(`[publish-queue] ✅ Broadcasted to room group:${groupId}`);
  }
}
