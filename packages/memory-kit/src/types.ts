export type MemoryScope = 'ACCOUNT' | 'WORKSPACE' | 'PROJECT' | 'CONVERSATION' | 'DEVICE';

export type MemoryCategory =
  | 'USER_PREFERENCE'
  | 'ASSISTANT_CONTEXT'
  | 'DEVICE_MEMORY'
  | 'CONVERSATION_SUMMARY'
  | 'LEARNED_CONFIG'
  | 'APP_CONTEXT'
  | 'SHARED_ACCOUNT';

export type MemoryProfileSection =
  | 'PERSONAL_PROFILE'
  | 'BUSINESS_CONTEXT'
  | 'PROJECTS_ACTIVITIES'
  | 'GOALS_OBJECTIVES'
  | 'PREFERENCES'
  | 'ADDITIONAL_MEMORIES';

export type MemoryItemStatus = 'ACTIVE' | 'ARCHIVED' | 'SUPERSEDED' | 'FORGOTTEN';

export interface MemoryRecord {
  memoryId: string;
  ownerAccountId: string;
  scope: MemoryScope;
  workspaceId?: string;
  projectId?: string;
  conversationId?: string;
  deviceId?: string;
  category: MemoryCategory;
  profileSection: MemoryProfileSection;
  key?: string;
  content: string;
  status: MemoryItemStatus;
  version: number;
  consentGranted: boolean;
  metadata?: Record<string, string | number | boolean>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMemoryInput {
  ownerAccountId: string;
  scope: MemoryScope;
  workspaceId?: string;
  projectId?: string;
  conversationId?: string;
  deviceId?: string;
  category?: MemoryCategory;
  profileSection?: MemoryProfileSection;
  key?: string;
  content: string;
  consentGranted?: boolean;
  metadata?: Record<string, string | number | boolean>;
}

export interface MemoryQueryFilter {
  ownerAccountId: string;
  scope?: MemoryScope;
  workspaceId?: string;
  projectId?: string;
  conversationId?: string;
  deviceId?: string;
  category?: MemoryCategory;
  status?: MemoryItemStatus;
  query?: string;
  limit?: number;
  offset?: number;
}

export interface ScopeResolution {
  requested: MemoryScope | 'AUTO';
  resolved: MemoryScope | null;
  allowed: boolean;
  accountId: string;
  workspaceId?: string;
  projectId?: string;
  conversationId?: string;
  deviceId?: string;
  reasonCode: string;
}

export interface RetrievalResult {
  status: 'FOUND' | 'EMPTY' | 'DENIED';
  entries: MemoryRecord[];
  totalCount: number;
  hasMore: boolean;
  nextOffset: number | null;
  reasonCode: string;
}

export class MemoryError extends Error {
  readonly code:
    | 'INVALID_INPUT'
    | 'SECRET_DETECTED'
    | 'CONSENT_REQUIRED'
    | 'SCOPE_DENIED'
    | 'NOT_FOUND'
    | 'VERSION_CONFLICT';

  constructor(code: MemoryError['code'], message: string) {
    super(message);
    this.name = 'MemoryError';
    this.code = code;
  }
}
