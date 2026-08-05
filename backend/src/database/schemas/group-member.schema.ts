// src/database/schemas/group-member.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type GroupMemberDocument = HydratedDocument<GroupMember>;

export type MemberRole = 'ADMIN' | 'MEMBER';

@Schema({ timestamps: true, collection: 'group_members' })
export class GroupMember {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Group', required: true, index: true })
  groupId: Types.ObjectId;

  @Prop({ enum: ['ADMIN', 'MEMBER'], default: 'MEMBER' })
  role: MemberRole;
}

export const GroupMemberSchema = SchemaFactory.createForClass(GroupMember);
GroupMemberSchema.index({ userId: 1, groupId: 1 }, { unique: true });
