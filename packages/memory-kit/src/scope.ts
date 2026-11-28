import type { MemoryScope, ScopeResolution } from './types.js';

export interface ScopeResolutionInput {
  requested: MemoryScope | 'AUTO';
  accountId: string;
  workspaceId?: string;
  projectId?: string;
  conversationId?: string;
  deviceId?: string;
  /** Authorized workspace IDs for the caller. If omitted, workspace-scoped requests are denied. */
  authorizedWorkspaceIds?: readonly string[];
  /** Authorized project IDs for the caller. If omitted, project-scoped requests are denied. */
  authorizedProjectIds?: readonly string[];
  /** Authorized device IDs for the caller. If omitted, device-scoped requests are denied. */
  authorizedDeviceIds?: readonly string[];
  /** When true, personal ACCOUNT writes are blocked (e.g. shared team sessions). */
  teamMode?: boolean;
}

/**
 * Fail-closed memory scope resolver.
 * Never silently broadens or downgrades a requested scope when required IDs or grants are missing.
 */
export function resolveMemoryScope(input: ScopeResolutionInput): ScopeResolution {
  const accountId = input.accountId?.trim();
  const workspaceId = input.workspaceId?.trim() || undefined;
  const projectId = input.projectId?.trim() || undefined;
  const conversationId = input.conversationId?.trim() || undefined;
  const deviceId = input.deviceId?.trim() || undefined;

  if (!accountId) {
    return {
      requested: input.requested,
      resolved: null,
      allowed: false,
      accountId: '',
      reasonCode: 'MISSING_ACCOUNT_ID',
    };
  }

  let targetScope: MemoryScope;
  if (input.requested === 'AUTO') {
    if (conversationId) targetScope = 'CONVERSATION';
    else if (projectId) targetScope = 'PROJECT';
    else if (workspaceId) targetScope = 'WORKSPACE';
    else if (deviceId) targetScope = 'DEVICE';
    else targetScope = 'ACCOUNT';
  } else {
    targetScope = input.requested;
  }

  if (targetScope === 'ACCOUNT') {
    if (input.teamMode) {
      return {
        requested: input.requested,
        resolved: null,
        allowed: false,
        accountId,
        reasonCode: 'TEAM_MODE_ACCOUNT_WRITE_BLOCKED',
      };
    }
    return {
      requested: input.requested,
      resolved: 'ACCOUNT',
      allowed: true,
      accountId,
      reasonCode: 'OK',
    };
  }

  if (targetScope === 'WORKSPACE') {
    if (!workspaceId) {
      return { requested: input.requested, resolved: null, allowed: false, accountId, reasonCode: 'WORKSPACE_ID_REQUIRED' };
    }
    if (!input.authorizedWorkspaceIds?.includes(workspaceId)) {
      return { requested: input.requested, resolved: null, allowed: false, accountId, workspaceId, reasonCode: 'WORKSPACE_ACCESS_DENIED' };
    }
    return { requested: input.requested, resolved: 'WORKSPACE', allowed: true, accountId, workspaceId, reasonCode: 'OK' };
  }

  if (targetScope === 'PROJECT') {
    if (!projectId) {
      return { requested: input.requested, resolved: null, allowed: false, accountId, workspaceId, reasonCode: 'PROJECT_ID_REQUIRED' };
    }
    if (!input.authorizedProjectIds?.includes(projectId)) {
      return { requested: input.requested, resolved: null, allowed: false, accountId, workspaceId, projectId, reasonCode: 'PROJECT_ACCESS_DENIED' };
    }
    return { requested: input.requested, resolved: 'PROJECT', allowed: true, accountId, workspaceId, projectId, reasonCode: 'OK' };
  }

  if (targetScope === 'CONVERSATION') {
    if (!conversationId) {
      return { requested: input.requested, resolved: null, allowed: false, accountId, workspaceId, projectId, reasonCode: 'CONVERSATION_ID_REQUIRED' };
    }
    return {
      requested: input.requested,
      resolved: 'CONVERSATION',
      allowed: true,
      accountId,
      workspaceId,
      projectId,
      conversationId,
      reasonCode: 'OK',
    };
  }

  // DEVICE scope
  if (!deviceId) {
    return { requested: input.requested, resolved: null, allowed: false, accountId, reasonCode: 'DEVICE_ID_REQUIRED' };
  }
  if (!input.authorizedDeviceIds?.includes(deviceId)) {
    return { requested: input.requested, resolved: null, allowed: false, accountId, deviceId, reasonCode: 'DEVICE_ACCESS_DENIED' };
  }
  return { requested: input.requested, resolved: 'DEVICE', allowed: true, accountId, deviceId, reasonCode: 'OK' };
}
