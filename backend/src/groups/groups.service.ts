// src/groups/groups.service.ts
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CreateGroupDto } from './dto/create-group.dto';

@Injectable()
export class GroupsService {
  constructor(private db: DatabaseService) {}

  async create(userId: number, dto: CreateGroupDto) {
    // Create group and add creator as member in one transaction
    return this.db.$transaction(async (tx) => {
      const group = await tx.group.create({
        data: {
          name: dto.name,
          description: dto.description,
          ownerId: userId,
        },
      });

      // Creator automatically joins as admin
      await tx.groupMember.create({
        data: {
          userId,
          groupId: group.id,
          role: 'admin',
        },
      });

      return group;
    });
  }

  async findAll(userId: number) {
    // Return all groups with member count
    return this.db.group.findMany({
      include: {
        _count: {
          select: { members: true, messages: true },
        },
        members: {
          where: { userId },
          select: { id: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number) {
    const group = await this.db.group.findUnique({
      where: { id },
      include: {
        _count: {
          select: { members: true },
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, avatar: true },
            },
          },
        },
      },
    });

    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  async join(userId: number, groupId: number) {
    // Check group exists
    const group = await this.db.group.findUnique({
      where: { id: groupId },
    });
    if (!group) throw new NotFoundException('Group not found');

    // Check already a member
    const existing = await this.db.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    if (existing) throw new ConflictException('Already a member');

    return this.db.groupMember.create({
      data: { userId, groupId, role: 'member' },
    });
  }

  async leave(userId: number, groupId: number) {
    const member = await this.db.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    if (!member) throw new NotFoundException('Not a member');

    // Owner cannot leave — must delete group
    const group = await this.db.group.findUnique({
      where: { id: groupId },
    });
    if (group && group.ownerId === userId) {
      throw new ForbiddenException(
        'Owner cannot leave. Delete the group instead.',
      );
    }

    return this.db.groupMember.delete({
      where: { userId_groupId: { userId, groupId } },
    });
  }
}