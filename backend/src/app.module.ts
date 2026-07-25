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
import { ChatModule } from './chat/chat.module';
import { SummaryModule } from './summary/summary.module';
import { DistributedModule } from './summary-distributed/distributed.module'; // ← Phase 5

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    AuthModule,
    GroupsModule,
    MessagesModule,
    ChatModule,           // Phase 3: WebSocket
    SummaryModule,        // Phase 4: single-queue AI summary
    DistributedModule,    // Phase 5: multi-queue BullMQ Flows
  ],
})
export class AppModule {}
