import crypto from 'node:crypto';
import {
  StorageError,
  type CreateUploadInput,
  type PresignedDownloadResult,
  type PresignedUploadResult,
  type StorageObjectMetadata,
  type StorageProvider,
} from './types.js';
import {
  DEFAULT_ALLOWED_MIME_TYPES,
  DEFAULT_MAX_UPLOAD_BYTES,
  sanitizeFilename,
  sanitizeFolderPath,
} from './validation.js';

export class MemoryStorageProvider implements StorageProvider {
  readonly name = 'memory';
  private readonly objects = new Map<string, StorageObjectMetadata>();
  private readonly payloads = new Map<string, Buffer>();

  clear(): void {
    this.objects.clear();
    this.payloads.clear();
  }

  async getUsageBytes(ownerId: string): Promise<number> {
    let total = 0;
    for (const obj of this.objects.values()) {
      if (obj.ownerId === ownerId && (obj.status === 'AVAILABLE' || obj.status === 'PENDING_UPLOAD')) {
        total += obj.sizeBytes;
      }
    }
    return total;
  }

  async createPresignedUpload(input: CreateUploadInput): Promise<PresignedUploadResult> {
    if (!DEFAULT_ALLOWED_MIME_TYPES.has(input.mimeType)) {
      throw new StorageError('UNSUPPORTED_MIME_TYPE', `MIME type '${input.mimeType}' is not permitted.`, 400);
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > DEFAULT_MAX_UPLOAD_BYTES) {
      throw new StorageError('FILE_TOO_LARGE', `File size must be between 1 and ${DEFAULT_MAX_UPLOAD_BYTES} bytes.`, 400);
    }
    const safeName = sanitizeFilename(input.filename);
    if (!safeName) {
      throw new StorageError('UNSAFE_FILENAME', 'Filename is unsafe or empty.', 400);
    }
    if (input.quotaBytes !== undefined) {
      const used = await this.getUsageBytes(input.ownerId);
      if (used + input.sizeBytes > input.quotaBytes) {
        throw new StorageError('STORAGE_QUOTA_EXCEEDED', 'Storage quota exceeded.', 403);
      }
    }

    const objectId = `obj_${crypto.randomUUID().replace(/-/g, '')}`;
    const folder = sanitizeFolderPath(input.folder);
    const now = new Date();
    const obj: StorageObjectMetadata = {
      objectId,
      ownerId: input.ownerId,
      folder,
      filename: safeName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageKey: `${input.ownerId}/${folder}/${objectId}-${safeName}`,
      status: 'PENDING_UPLOAD',
      createdAt: now,
      updatedAt: now,
    };
    this.objects.set(objectId, obj);
    return {
      object: { ...obj },
      uploadUrl: `memory://upload/${objectId}`,
      expiresInSeconds: input.expiresInSeconds ?? 300,
    };
  }

  putPayload(ownerId: string, objectId: string, bytes: Buffer): void {
    const obj = this.objects.get(objectId);
    if (!obj || obj.ownerId !== ownerId) {
      throw new StorageError('OBJECT_NOT_FOUND', 'Storage object not found.', 404);
    }
    this.payloads.set(objectId, Buffer.from(bytes));
  }

  getPayload(ownerId: string, objectId: string): Buffer | null {
    const obj = this.objects.get(objectId);
    if (!obj || obj.ownerId !== ownerId || obj.status !== 'AVAILABLE') return null;
    return this.payloads.get(objectId) ?? null;
  }

  async completeUpload(ownerId: string, objectId: string): Promise<StorageObjectMetadata> {
    const obj = this.objects.get(objectId);
    if (!obj || obj.ownerId !== ownerId || obj.status === 'DELETED') {
      throw new StorageError('OBJECT_NOT_FOUND', 'Storage object not found.', 404);
    }
    obj.status = 'AVAILABLE';
    obj.updatedAt = new Date();
    return { ...obj };
  }

  async createPresignedDownload(
    ownerId: string,
    objectId: string,
    expiresInSeconds = 300,
  ): Promise<PresignedDownloadResult> {
    const obj = this.objects.get(objectId);
    if (!obj || obj.ownerId !== ownerId || obj.status !== 'AVAILABLE') {
      throw new StorageError('OBJECT_NOT_FOUND', 'Storage object not available.', 404);
    }
    return {
      object: { ...obj },
      downloadUrl: `memory://download/${objectId}`,
      expiresInSeconds,
    };
  }

  async listObjects(ownerId: string, folder?: string, limit = 50): Promise<StorageObjectMetadata[]> {
    const safeLimit = Math.min(100, Math.max(1, limit));
    return Array.from(this.objects.values())
      .filter(
        (o) =>
          o.ownerId === ownerId &&
          o.status !== 'DELETED' &&
          o.status !== 'EXPIRED' &&
          (!folder || o.folder === sanitizeFolderPath(folder)),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, safeLimit)
      .map((o) => ({ ...o }));
  }

  async deleteObject(ownerId: string, objectId: string): Promise<boolean> {
    const obj = this.objects.get(objectId);
    if (!obj || obj.ownerId !== ownerId) return false;
    obj.status = 'DELETED';
    obj.updatedAt = new Date();
    this.payloads.delete(objectId);
    return true;
  }
}
