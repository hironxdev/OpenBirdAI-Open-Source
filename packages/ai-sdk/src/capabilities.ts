export type CapabilityName =
  | 'text'
  | 'vision'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'toolCalling'
  | 'structuredOutput'
  | 'reasoning'
  | 'webSearch'
  | 'codeExecution'
  | 'longContext';

export interface ModelCapabilityProfile {
  provider: string;
  model: string;
  capabilities: ReadonlySet<CapabilityName>;
  maxContextTokens: number;
}

export class ModelCapabilityRegistry {
  private readonly profiles = new Map<string, ModelCapabilityProfile>();

  constructor(initialProfiles: ModelCapabilityProfile[] = []) {
    for (const profile of initialProfiles) {
      this.register(profile);
    }
  }

  register(profile: ModelCapabilityProfile): void {
    this.profiles.set(profile.model, {
      ...profile,
      capabilities: new Set(profile.capabilities),
    });
  }

  getProfile(model: string): ModelCapabilityProfile | undefined {
    return this.profiles.get(model);
  }

  getCapabilities(model: string): ReadonlySet<CapabilityName> {
    const profile = this.profiles.get(model);
    if (profile) return profile.capabilities;
    return new Set<CapabilityName>(['text']);
  }

  supports(model: string, capability: CapabilityName): boolean {
    return this.getCapabilities(model).has(capability);
  }

  listModels(): string[] {
    return Array.from(this.profiles.keys());
  }
}
