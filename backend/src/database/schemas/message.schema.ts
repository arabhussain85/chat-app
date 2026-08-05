// src/database/schemas/message.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type MessageDocument = HydratedDocument<Message>;
export type MessageType = 'USER' | 'SYSTEM';

@Schema({ _id: false })
export class Reaction {
  @Prop({ required: true })
  emoji: string;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }], default: [] })
  userIds: Types.ObjectId[];
}

export const ReactionSchema = SchemaFactory.createForClass(Reaction);

@Schema({ timestamps: true, collection: 'messages' })
export class Message {
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  userId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Group', required: true, index: true })
  groupId: Types.ObjectId;

  @Prop({ required: true, maxlength: 2000 })
  content: string;

  @Prop({ enum: ['USER', 'SYSTEM'], default: 'USER' })
  type: MessageType;

  @Prop({ default: false })
  deleted: boolean;

  @Prop({ type: [ReactionSchema], default: [] })
  reactions: Reaction[];
}

export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ groupId: 1, createdAt: -1 });
MessageSchema.index({ groupId: 1, content: 'text' });
