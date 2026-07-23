// src/messages/dto/create-message.dto.ts
import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class CreateMessageDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(2000)
  content: string;
}