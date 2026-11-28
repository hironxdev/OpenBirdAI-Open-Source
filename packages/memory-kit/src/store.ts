import crypto from 'node:crypto';
import { assertSafeMemoryContent, classifyProfileSection } from './classifier.js';
import {
  MemoryError,
  type CreateMemoryInput,
  type MemoryQueryFilter,
  type MemoryRecord,
  type RetrievalResult,
} from './types.js';

export interface MemoryStoreAdapter {
  save(record: MemoryRecord): Promise<MemoryRecord>;
  findById(ownerAccountId: string, memoryId: string): Promise<MemoryRecord | null>;
  query(filter: MemoryQueryFilter): Promise<{ items: MemoryRecord[]; totalCount: number }>;
  update(
    ownerAccountId: string,
    memoryId: string,
    patch: { content?: string; status?: MemoryRecord['status']; expectedVersion?: number },
  ): Promise<MemoryRecord>;
  delete(ownerAccountId: string, memoryId: string): Promise<boolean>;
}

export class InMemoryStoreAdapter implements MemoryStoreAdapter {
  private readonly records = new Map<string, MemoryRecord>();

  clear(): void {
    this.records.clear();
  }

  async save(record: MemoryRecord): Promise<MemoryRecord> {
    this.records.set(record.memoryId, { ...record });
    return { ...record };
  }

  async findById(ownerAccountId: string, memoryId: string): Promise<MemoryRecord | null> {
    const found = this.records.get(memoryId);
    if (!found || found.ownerAccountId !== ownerAccountId) return null;
    return { ...found };
  }

  async query(filter: MemoryQueryFilter): Promise<{ items: MemoryRecord[]; totalCount: number }> {
    const q = filter.query?.trim().toLowerCase();
    const matched = Array.from(this.records.values())
      .filter((r) => {
        if (r.ownerAccountId !== filter.ownerAccountId) return false;
        if (filter.scope && r.scope !== filter.scope) return false;
        if (filter.workspaceId && r.workspaceId !== filter.workspaceId) return false;
        if (filter.projectId && r.projectId !== filter.projectId) return false;
        if (filter.conversationId && r.conversationId !== filter.conversationId) return false;
        if (filter.deviceId && r.deviceId !== filter.deviceId) return false;
        if (filter.category && r.category !== filter.category) return false;
        if (filter.status) {
          if (r.status !== filter.status) return false;
        } else if (r.status !== 'ACTIVE') {
          return false;
        }
        if (q && !r.content.toLowerCase().includes(q) && !(r.key?.toLowerCase().includes(q) ?? false)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    const offset = Math.max(0, filter.offset ?? 0);
    const limit = Math.min(100, Math.max(1, filter.limit ?? 50));
    return {
      items: matched.slice(offset, offset + limit).map((r) => ({ ...r })),
      totalCount: matched.length,
    };
  }

  async update(
    ownerAccountId: string,
    memoryId: string,
    patch: { content?: string; status?: MemoryRecord['status']; expectedVersion?: number },
  ): Promise<MemoryRecord> {
    const existing = this.records.get(memoryId);
    if (!existing || existing.ownerAccountId !== ownerAccountId) {
      throw new MemoryError('NOT_FOUND', `Memory '${memoryId}' not found.`);
    }
    if (patch.expectedVersion !== undefined && existing.version !== patch.expectedVersion) {
      throw new MemoryError(
        'VERSION_CONFLICT',
        `Expected version ${patch.expectedVersion}, but found ${existing.version}.`,
      );
    }
    const updated: MemoryRecord = {
      ...existing,
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      version: existing.version + 1,
      updatedAt: new Date(),
    };
    this.records.set(memoryId, updated);
    return { ...updated };
  }

  async delete(ownerAccountId: string, memoryId: string): Promise<boolean> {
    const existing = this.records.get(memoryId);
    if (!existing || existing.ownerAccountId !== ownerAccountId) return false;
    return this.records.delete(memoryId);
  }
}

export class MemoryService {
  constructor(private readonly store: MemoryStoreAdapter = new InMemoryStoreAdapter()) {}

  async createMemory(input: CreateMemoryInput): Promise<MemoryRecord> {
    if (!input.ownerAccountId?.trim()) {
      throw new MemoryError('INVALID_INPUT', 'ownerAccountId is required.');
    }
    if (input.consentGranted === false) {
      throw new MemoryError('CONSENT_REQUIRED', 'User consent is required before storing memory.');
    }
    assertSafeMemoryContent(input.content);

    const category = input.category ?? 'USER_PREFERENCE';
    const profileSection =
      input.profileSection ?? classifyProfileSection(category, input.key, input.content);
    const now = new Date();

    const record: MemoryRecord = {
      memoryId: `mem_${crypto.randomUUID().replace(/-/g, '')}`,
      ownerAccountId: input.ownerAccountId.trim(),
      scope: input.scope,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      conversationId: input.conversationId,
      deviceId: input.deviceId,
      category,
      profileSection,
      key: input.key?.trim() || undefined,
      content: input.content.trim(),
      status: 'ACTIVE',
      version: 1,
      consentGranted: input.consentGranted ?? true,
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    };

    return this.store.save(record);
  }

  async retrieve(filter: MemoryQueryFilter): Promise<RetrievalResult> {
    const offset = Math.max(0, filter.offset ?? 0);
    const limit = Math.min(100, Math.max(1, filter.limit ?? 50));
    const { items, totalCount } = await this.store.query({ ...filter, offset, limit });
    const hasMore = offset + items.length < totalCount;
    return {
      status: items.length > 0 ? 'FOUND' : 'EMPTY',
      entries: items,
      totalCount,
      hasMore,
      nextOffset: hasMore ? offset + items.length : null,
      reasonCode: items.length > 0 ? 'OK' : 'NO_MATCHING_MEMORIES',
    };
  }

  async updateContent(
    ownerAccountId: string,
    memoryId: string,
    content: string,
    expectedVersion?: number,
  ): Promise<MemoryRecord> {
    assertSafeMemoryContent(content);
    return this.store.update(ownerAccountId, memoryId, { content: content.trim(), expectedVersion });
  }

  async archive(ownerAccountId: string, memoryId: string): Promise<MemoryRecord> {
    return this.store.update(ownerAccountId, memoryId, { status: 'ARCHIVED' });
  }

  async delete(ownerAccountId: string, memoryId: string): Promise<boolean> {
    return this.store.delete(ownerAccountId, memoryId);
  }
}
