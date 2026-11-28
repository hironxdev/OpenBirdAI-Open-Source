import {
  InMemoryStoreAdapter,
  MemoryService,
  groupMemoriesIntoProfile,
  resolveMemoryScope,
} from '@openbird/memory-kit';

async function main(): Promise<void> {
  const scopeCheck = resolveMemoryScope({
    requested: 'PROJECT',
    accountId: 'acc_demo',
    projectId: 'proj_oss',
    authorizedProjectIds: ['proj_oss'],
  });

  if (!scopeCheck.allowed) {
    throw new Error(`Scope denied: ${scopeCheck.reasonCode}`);
  }

  const memoryService = new MemoryService(new InMemoryStoreAdapter());
  await memoryService.createMemory({
    ownerAccountId: 'acc_demo',
    scope: 'ACCOUNT',
    content: 'I prefer TypeScript with strict mode enabled.',
  });

  const result = await memoryService.retrieve({ ownerAccountId: 'acc_demo' });
  const profile = groupMemoriesIntoProfile(result.entries);
  console.log('Profile sections:', profile.map((s) => `${s.title} (${s.items.length})`));
}

void main();
