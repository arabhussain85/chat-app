// chat.module.ts — wires the gateway into NestJS
//
// In NestJS, a Module is like a box that groups related code together.
// Every class (gateway, service, controller) must be registered in a module.
//
// HOW TO UPDATE:
//   - If you add a new service to the chat feature, add it to `providers`
//   - If another module needs to call ChatGateway (like SummaryModule),
//     add ChatGateway to `exports` and import ChatModule in that module.

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ChatGateway } from './chat.gateway';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [
    DatabaseModule,

    // We need JwtModule here because ChatGateway verifies JWT tokens manually
    // (WebSocket connections don't go through HTTP interceptors/guards).
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [ChatGateway], // register the gateway as a provider
  exports: [ChatGateway],   // export so SummaryModule can use broadcastSystemMessage()
})
export class ChatModule {}
