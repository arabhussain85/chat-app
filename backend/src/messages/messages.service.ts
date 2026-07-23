// src/messages/messages.service.ts
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { QueryMessagesDto } from './dto/query-messages.dto';

@Injectable()
export class MessagesService {
  constructor(private db: DatabaseService) {}

  async create(userId: number, groupId: number, dto: CreateMessageDto) {
    // Verify user is member of group
    const member = await this.db.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this group');
    }

    return this.db.message.create({
      data: {
        content: dto.content,
        userId,
        groupId,
        type: 'USER',
      },
      include: {
        user: {
          select: { id: true, name: true, avatar: true },
        },
      },
    });
  }

// src/messages/messages.service.ts
// Find this section and replace:

async findAll(
  userId: number,
  groupId: number,
  query: QueryMessagesDto,
) {
  const group = await this.db.group.findUnique({
    where: { id: groupId },
  });
  if (!group) throw new NotFoundException('Group not found');

  const member = await this.db.groupMember.findUnique({
    where: { userId_groupId: { userId, groupId } },
  });
  if (!member) {
    throw new ForbiddenException('You are not a member of this group');
  }

  // Add default values here — fixes the undefined error
  const page = query.page ?? 1;
  const limit = query.limit ?? 50;
  const skip = (page - 1) * limit;

  const [messages, total] = await Promise.all([
    this.db.message.findMany({
      where: { groupId },
      include: {
        user: {
          select: { id: true, name: true, avatar: true },
        },
      },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
    }),
    this.db.message.count({ where: { groupId } }),
  ]);

  return {
    data: messages,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
    },
  };
}
}