import { MemoryError, type MemoryProfileSection, type MemoryRecord } from './types.js';

export const ALL_PROFILE_SECTIONS: readonly MemoryProfileSection[] = [
  'PERSONAL_PROFILE',
  'BUSINESS_CONTEXT',
  'PROJECTS_ACTIVITIES',
  'GOALS_OBJECTIVES',
  'PREFERENCES',
  'ADDITIONAL_MEMORIES',
];

export const PROFILE_SECTION_TITLES: Record<MemoryProfileSection, string> = {
  PERSONAL_PROFILE: 'About You',
  BUSINESS_CONTEXT: 'Business & Work',
  PROJECTS_ACTIVITIES: 'Projects & Activities',
  GOALS_OBJECTIVES: 'Goals & Objectives',
  PREFERENCES: 'Preferences',
  ADDITIONAL_MEMORIES: 'Additional Memories',
};

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\bob_(?:live|test)_(?:sk|pub)_[A-Za-z0-9_-]{12,}\b/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]+PRIVATE KEY-----/,
  /\bmongodb(?:\+srv)?:\/\/[^\s:]+:[^\s@]+@/i,
];

export function containsSensitiveSecret(content: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(content));
}

export function assertSafeMemoryContent(content: string): void {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new MemoryError('INVALID_INPUT', 'Memory content must be a non-empty string.');
  }
  if (containsSensitiveSecret(trimmed)) {
    throw new MemoryError('SECRET_DETECTED', 'Memory content appears to contain a secret or private key and was rejected.');
  }
}

export function classifyProfileSection(
  rawTypeOrCategory: string | undefined,
  key: string | undefined,
  content: string,
): MemoryProfileSection {
  const hint = `${rawTypeOrCategory ?? ''} ${key ?? ''} ${content}`.toLowerCase();
  if (/\b(prefer|language|tone|style|format|dark mode|metric|imperial|interest|hobby)\b/.test(hint)) {
    return 'PREFERENCES';
  }
  if (/\b(goal|objective|target|milestone|aim|aspire|long-term plan)\b/.test(hint)) {
    return 'GOALS_OBJECTIVES';
  }
  if (/\b(project|building|app|website|launch|roadmap|sprint)\b/.test(hint)) {
    return 'PROJECTS_ACTIVITIES';
  }
  if (/\b(business|company|startup|work|job|role|occupation|founder|client|brand)\b/.test(hint)) {
    return 'BUSINESS_CONTEXT';
  }
  if (/\b(name|born|live|from|country|city|background|bio|person|family|profile)\b/.test(hint)) {
    return 'PERSONAL_PROFILE';
  }
  return 'ADDITIONAL_MEMORIES';
}

export interface ProfileSectionGroup {
  id: MemoryProfileSection;
  title: string;
  items: MemoryRecord[];
}

export function groupMemoriesIntoProfile(memories: readonly MemoryRecord[]): ProfileSectionGroup[] {
  const buckets = new Map<MemoryProfileSection, MemoryRecord[]>();
  for (const section of ALL_PROFILE_SECTIONS) {
    buckets.set(section, []);
  }
  for (const memory of memories) {
    if (memory.scope !== 'ACCOUNT' || memory.status !== 'ACTIVE') continue;
    const bucket = buckets.get(memory.profileSection) ?? buckets.get('ADDITIONAL_MEMORIES')!;
    bucket.push(memory);
  }
  return ALL_PROFILE_SECTIONS.map((id) => ({
    id,
    title: PROFILE_SECTION_TITLES[id],
    items: buckets.get(id) ?? [],
  })).filter((group) => group.items.length > 0);
}
