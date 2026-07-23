// src/types/index.ts
export interface User {
  id: number;
  name: string;
  email: string;
  avatar?: string;
}

export interface Group {
  id: number;
  name: string;
  description?: string;
  ownerId: number;
  _count: {
    members: number;
    messages: number;
  };
}

export interface Message {
  id: number;
  content: string;
  type: 'USER' | 'SYSTEM';
  createdAt: string;
  user?: {
    id: number;
    name: string;
    avatar?: string;
  };
}

export interface PaginatedMessages {
  data: Message[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}