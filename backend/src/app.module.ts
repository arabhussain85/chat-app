// app.module.ts — the ROOT module of the NestJS application
//
// Think of this as the main file that lists every "feature box" (module) our app uses.
// NestJS reads this and knows what exists in the app.
//
// HOW TO UPDATE:
//   - Adding a new feature? Create a new module, then import it here.
//   - Phase 1: AuthModule, GroupsModule, MessagesModule
//   - Phase 3: Added ChatModule (WebSocket)
//   - Phase 4: Added BullMQ and SummaryModule

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { GroupsModule } from './groups/groups.module';
import { MessagesModule } from './messages/messages.module';
import { ChatModule } from './chat/chat.module';       // ← Phase 3: WebSocket
import { SummaryModule } from './summary/summary.module'; // ← Phase 4: AI Summaries

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,    // Prisma connection to PostgreSQL
    AuthModule,        // POST /auth/register, POST /auth/login
    GroupsModule,      // GET/POST /groups, POST /groups/:id/join
    MessagesModule,    // GET/POST /groups/:id/messages
    ChatModule,        // WebSocket gateway for real-time chat (Phase 3)
    SummaryModule,     // BullMQ + Gemini AI daily summaries (Phase 4)
  ],
})
export class AppModule {}
