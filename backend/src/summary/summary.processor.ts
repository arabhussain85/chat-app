// ═══════════════════════════════════════════════════════════════════
// summary.processor.ts — THE WORKER that processes summary jobs
//
// ─── WHAT IS A WORKER? ──────────────────────────────────────────────
//  BullMQ has two sides:
//    PRODUCER → adds jobs to the queue  (SummaryScheduler does this)
//    WORKER   → picks up jobs and runs code  (this file)
//
//  The worker runs in the background — completely separate from HTTP/WS.
//  Even if no browser is connected, the worker still runs.
//
//  Think of it like a mail sorting center:
//    Scheduler = mail carrier dropping letters in the mailbox (queue)
//    Worker    = sorter who picks up each letter and processes it
//
// ─── THE JOB FLOW ───────────────────────────────────────────────────
//  One job = one run of the scheduler = process ALL active groups.
//
//  For each active group:
//   1. Fetch messages from last 24h  (Prisma DB query)
//   2. Format messages for AI        (map to {sender, content, time})
//   3. Call Gemini API               (SummaryService.generateSummary)
//   4. Save result as SYSTEM message (Prisma DB write)
//   5. Broadcast via WebSocket       (ChatGateway.broadcastSystemMessage)
//
// ─── ERROR HANDLING ─────────────────────────────────────────────────
//  If one group fails, we catch the error and move to the next group.
//  The whole job doesn't fail just because one group had a problem.
//  BullMQ will retry failed jobs automatically (configured in module).
// ═══════════════════════════════════════════════════════════════════

import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DatabaseService } from '../database/database.service';
import { SummaryService } from './summary.service';
import { ChatGateway } from '../chat/chat.gateway';

// @Processor('chat-summary') — tells NestJS: "this class handles jobs from the 'chat-summary' queue"
// When BullMQ has a job in that queue, it calls this.process(job)
@Processor('chat-summary')
export class SummaryProcessor extends WorkerHost {
  private readonly logger = new Logger(SummaryProcessor.name);

  constructor(
    private db: DatabaseService,
    private summaryService: SummaryService,
    private chatGateway: ChatGateway,
  ) {
    super();
  }

  // ── process ──────────────────────────────────────────────────────
  // BullMQ calls this method every time a job is dequeued.
  // job.name = 'chat-summary-scheduler'
  // job.data = {} (we don't pass any data for the scheduler job)
  // ─────────────────────────────────────────────────────────────────
  async process(job: Job): Promise<void> {
    this.logger.log(`[Job #${job.id}] Starting daily summary run...`);

    // ── STEP 1: Find active groups ───────────────────────────────
    // "Active" = had at least one USER message in the last 24 hours.
    // We ignore groups that have been silent — no point summarizing nothing.
    //
    // Prisma raw query returns: [{ groupId: 1 }, { groupId: 5 }, ...]
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24h ago

    const activeGroups = await this.db.message.findMany({
      where: {
        type: 'USER',
        createdAt: { gte: since },
      },
      select: { groupId: true },
      distinct: ['groupId'], // DISTINCT = don't repeat the same groupId
    });

    this.logger.log(`Found ${activeGroups.length} active group(s)`);

    if (activeGroups.length === 0) {
      this.logger.log('No active groups — nothing to summarize.');
      return;
    }

    // ── STEP 2: Process each group ───────────────────────────────
    for (const { groupId } of activeGroups) {
      try {
        await this.processGroup(groupId, since);
      } catch (err) {
        // Catch per-group errors so one failure doesn't stop all groups
        this.logger.error(`Failed to process group ${groupId}:`, err);
      }
    }

    this.logger.log(`[Job #${job.id}] Daily summary run complete.`);
  }

  // ── processGroup ─────────────────────────────────────────────────
  // All the logic for a single group:
  //   fetch → AI → save → broadcast
  // ─────────────────────────────────────────────────────────────────
  private async processGroup(groupId: number, since: Date): Promise<void> {
    // Fetch the group name (needed for the prompt and the saved message)
    const group = await this.db.group.findUnique({
      where: { id: groupId },
      select: { name: true },
    });
    if (!group) return;

    // Fetch all USER messages from the last 24h in this group
    const messages = await this.db.message.findMany({
      where: {
        groupId,
        type: 'USER',
        createdAt: { gte: since },
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (messages.length === 0) return;

    this.logger.log(
      `Group "${group.name}" (id:${groupId}): ${messages.length} messages to summarize`,
    );

    // Format messages for the AI prompt
    // { sender: 'Arab', content: 'hello', time: '14:30' }
    const formatted = messages.map((m) => ({
      sender: m.user?.name ?? 'Unknown',
      content: m.content,
      time: m.createdAt.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }));

    // ── Call Gemini AI (with fallback) ──────────────────────────
    let summaryText: string;
    try {
      summaryText = await this.summaryService.generateSummary(
        formatted,
        group.name,
      );
    } catch (aiErr: unknown) {
      // Gemini quota exceeded or unavailable → use local fallback summary
      const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
      this.logger.warn(
        `Gemini unavailable (${msg.slice(0, 80)}) — using fallback summary`,
      );
      summaryText = this.summaryService.buildFallbackSummary(formatted);
    }

    if (!summaryText) {
      this.logger.warn(`Summary empty for group ${groupId}`);
      return;
    }

    // Build the header — shows the date range for the summary
    const dateStr = new Date().toLocaleDateString([], {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    const fullContent = `📋 Daily Summary — ${dateStr}\n\n${summaryText}`;

    // ── Save to DB as a SYSTEM message ───────────────────────────
    // type: 'SYSTEM' → renders as the purple AI card in the chat UI
    // userId: null   → no user, it's a system-generated message
    const savedMessage = await this.db.message.create({
      data: {
        content: fullContent,
        type: 'SYSTEM',
        groupId,
        userId: null,
      },
      include: {
        user: { select: { id: true, name: true, avatar: true } },
      },
    });

    // ── Broadcast via WebSocket ──────────────────────────────────
    // ChatGateway.broadcastSystemMessage() pushes 'new-message' event
    // to all sockets currently in room 'group:{groupId}'.
    // If no one is online, the message is still saved to DB —
    // they'll see it when they open the chat next time.
    this.chatGateway.broadcastSystemMessage(groupId, savedMessage);

    this.logger.log(`✅ Summary posted to group "${group.name}"`);
  }
}
