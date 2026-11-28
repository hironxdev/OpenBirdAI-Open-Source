import { describe, expect, it } from 'vitest';
import {
  InMemoryStoreAdapter,
  MemoryError,
  MemoryService,
  classifyProfileSection,
  containsSensitiveSecret,
  groupMemoriesIntoProfile,
  resolveMemoryScope,
} from '../src/index.js';

describe('@openbird/memory-kit', () => {
  it('enforces fail-closed scope resolution', () => {
    expect(
      resolveMemoryScope({
        requested: 'PROJECT',
        accountId: 'acc_1',
        projectId: 'proj_1',
        authorizedProjectIds: ['proj_1'],
      }),
    ).toMatchObject({ allowed: true, resolved: 'PROJECT' });

    expect(
      resolveMemoryScope({
        requested: 'PROJECT',
        accountId: 'acc_1',
        projectId: 'proj_secret',
        authorizedProjectIds: ['proj_1'],
      }),
    ).toMatchObject({ allowed: false, resolved: null, reasonCode: 'PROJECT_ACCESS_DENIED' });

    expect(
      resolveMemoryScope({
        requested: 'ACCOUNT',
        accountId: 'acc_1',
        teamMode: true,
      }),
    ).toMatchObject({ allowed: false, reasonCode: 'TEAM_MODE_ACCOUNT_WRITE_BLOCKED' });
  });

  it('rejects secret-like memory content', async () => {
    const service = new MemoryService(new InMemoryStoreAdapter());
    expect(containsSensitiveSecret('my key is sk-1234567890abcdef123456')).toBe(true);
    await expect(
      service.createMemory({
        ownerAccountId: 'acc_1',
        scope: 'ACCOUNT',
        content: 'Token: -----BEGIN RSA PRIVATE KEY-----',
      }),
    ).rejects.toMatchObject({ code: 'SECRET_DETECTED' });
  });

  it('creates, queries, updates with optimistic concurrency, and groups memories', async () => {
    const service = new MemoryService(new InMemoryStoreAdapter());
    const created = await service.createMemory({
      ownerAccountId: 'acc_1',
      scope: 'ACCOUNT',
      content: 'I prefer concise TypeScript examples.',
    });
    expect(created.version).toBe(1);
    expect(classifyProfileSection(undefined, undefined, created.content)).toBe('PREFERENCES');

    const updated = await service.updateContent('acc_1', created.memoryId, 'I prefer concise TypeScript & Vitest examples.', 1);
    expect(updated.version).toBe(2);

    await expect(service.updateContent('acc_1', created.memoryId, 'Stale write', 1)).rejects.toBeInstanceOf(MemoryError);

    const retrieved = await service.retrieve({ ownerAccountId: 'acc_1', query: 'Vitest' });
    expect(retrieved.status).toBe('FOUND');
    expect(retrieved.entries).toHaveLength(1);

    const grouped = groupMemoriesIntoProfile(retrieved.entries);
    expect(grouped[0]?.id).toBe('PREFERENCES');
  });
});
