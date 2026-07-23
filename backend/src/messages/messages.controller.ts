// src/messages/messages.controller.ts
import {
  Controller, Get, Post,
  Param, Body, Query,
  UseGuards, ParseIntPipe,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { QueryMessagesDto } from './dto/query-messages.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('groups/:groupId/messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post()
  create(
    @CurrentUser() user: any,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: CreateMessageDto,
  ) {
    return this.messagesService.create(user.id, groupId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: any,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query() query: QueryMessagesDto,
  ) {
    return this.messagesService.findAll(user.id, groupId, query);
  }
}