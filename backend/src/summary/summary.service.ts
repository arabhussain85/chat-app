// ═══════════════════════════════════════════════════════════════════
// summary.service.ts — calls Google Gemini AI to generate summaries
//
// ─── WHY A SEPARATE SERVICE? ────────────────────────────────────────
//  The processor handles job logic (fetch → generate → save → broadcast).
//  This service ONLY handles the AI call.
//  Separation makes it easy to: test the AI call alone, swap Gemini for
//  another model later, or change the prompt without touching job logic.
//
// ─── VERCEL AI SDK ──────────────────────────────────────────────────
//  @ai-sdk/google = adapter that connects the Vercel AI SDK to Gemini.
//  generateText()  = send a prompt, get text back. Simple.
//
//  Under the hood it:
//  1. Formats the request for the Gemini API (JSON body, auth header)
//  2. Makes the HTTPS call to Google's servers
//  3. Parses the response and returns just the text string
//
// ─── HOW TO UPDATE ──────────────────────────────────────────────────
//  Change model?    → replace 'gemini-1.5-flash' with 'gemini-1.5-pro'
//  Change prompt?   → edit the template literal in generateSummary()
//  Add context?     → pass more data into generateSummary() and include it
// ═══════════════════════════════════════════════════════════════════

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

@Injectable()
export class SummaryService {
  // Logger prints messages to the terminal with a prefix so you can trace what's happening
  private readonly logger = new Logger(SummaryService.name);

  constructor(private config: ConfigService) {}

  // ── generateSummary ───────────────────────────────────────────────
  // Takes an array of {sender, content} messages and returns an AI summary string.
  //
  // Called by SummaryProcessor after fetching messages from the DB.
  // ─────────────────────────────────────────────────────────────────
  async generateSummary(
    messages: Array<{ sender: string; content: string; time: string }>,
    groupName: string,
  ): Promise<string> {
    if (messages.length === 0) return '';

    // Build the Gemini client using the API key from .env
    // createGoogleGenerativeAI() is from @ai-sdk/google
    const google = createGoogleGenerativeAI({
      apiKey: this.config.get<string>('GEMINI_API_KEY'),
    });

    // Format messages into a readable transcript for the AI
    const transcript = messages
      .map((m) => `[${m.time}] ${m.sender}: ${m.content}`)
      .join('\n');

    // The PROMPT — what we ask Gemini to do.
    // Be specific: "bullet points", "max 5", "no filler" → better output.
    const prompt = `You are a helpful assistant that summarizes group chat conversations.

Group: "${groupName}"
Time period: last 24 hours
Conversation:
${transcript}

Write a concise daily summary in 3–5 bullet points.
Focus on: decisions made, problems solved, topics discussed, and what is coming next.
Format each bullet with "•" and keep each point under 15 words.
Start directly with the bullets — no intro sentence needed.`;

    this.logger.log(
      `Calling Gemini for group "${groupName}" (${messages.length} messages)`,
    );

    // generateText() — the main function from the Vercel AI SDK
    // model: google('gemini-1.5-flash') → use Gemini 1.5 Flash (fast, free tier)
    // prompt: the string we built above
    // maxTokens: limit the response length (1 token ≈ 0.75 words)
    const { text } = await generateText({
      model: google('gemini-2.0-flash'),
      prompt,
    });

    this.logger.log(`Gemini responded: "${text.slice(0, 60)}..."`);
    return text.trim();
  }

  // ── fallbackSummary ───────────────────────────────────────────────
  // When Gemini quota is exhausted or unavailable, this generates a
  // basic summary from the messages directly — no AI needed.
  // Used automatically by the processor when Gemini fails.
  // ─────────────────────────────────────────────────────────────────
  buildFallbackSummary(
    messages: Array<{ sender: string; content: string }>,
  ): string {
    const uniqueSenders = [...new Set(messages.map((m) => m.sender))];
    const topics = messages.slice(0, 3).map((m) => m.content.slice(0, 50));

    return [
      `• ${messages.length} messages exchanged by ${uniqueSenders.join(', ')}`,
      ...topics.map((t) => `• "${t}${t.length === 50 ? '...' : ''}"`),
    ].join('\n');
  }
}
