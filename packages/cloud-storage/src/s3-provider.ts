import crypto from 'node:crypto';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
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

export interface S3StorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  namespace?: string;
}

export class S3CompatibleStorageProvider implements StorageProvider {
  readonly name = 's3-compatible';
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly namespace: string;
  private readonly metadata = new Map<string, StorageObjectMetadata>();

  constructor(config: S3StorageConfig) {
    if (!config.endpoint?.trim() || !config.bucket?.trim() || !config.accessKeyId?.trim() || !config.secretAccessKey?.trim()) {
      throw new StorageError('PROVIDER_UNCONFIGURED', 'S3 storage configuration requires endpoint, bucket, accessKeyId, and secretAccessKey.', 500);
    }
    this.bucket = config.bucket.trim();
    this.namespace = config.namespace?.trim() || 'openbird-oss';
    this.client = new S3Client({
      region: config.region?.trim() || 'auto',
      endpoint: config.endpoint.trim(),
      credentials: {
        accessKeyId: config.accessKeyId.trim(),
        secretAccessKey: config.secretAccessKey.trim(),
      },
      forcePathStyle: true,
    });
  }

  async getUsageBytes(ownerId: string): Promise<number> {
    let total = 0;
    for (const obj of this.metadata.values()) {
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
    const storageKey = `${this.namespace}/${input.ownerId}/${folder}/${objectId}-${safeName}`;
    const expiresInSeconds = input.expiresInSeconds ?? 300;

    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        ContentType: input.mimeType,
        ContentLength: input.sizeBytes,
      }),
      { expiresIn: expiresInSeconds },
    );

    const now = new Date();
    const obj: StorageObjectMetadata = {
      objectId,
      ownerId: input.ownerId,
      folder,
      filename: safeName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageKey,
      status: 'PENDING_UPLOAD',
      createdAt: now,
      updatedAt: now,
    };
    this.metadata.set(objectId, obj);
    return { object: { ...obj }, uploadUrl, expiresInSeconds };
  }

  async completeUpload(ownerId: string, objectId: string): Promise<StorageObjectMetadata> {
    const obj = this.metadata.get(objectId);
    if (!obj || obj.ownerId !== ownerId || obj.status === 'DELETED') {
      throw new StorageError('OBJECT_NOT_FOUND', 'Storage object not found.', 404);
    }
    await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: obj.storageKey }));
    obj.status = 'AVAILABLE';
    obj.updatedAt = new Date();
    return { ...obj };
  }

  async createPresignedDownload(
    ownerId: string,
    objectId: string,
    expiresInSeconds = 300,
  ): Promise<PresignedDownloadResult> {
    const obj = this.metadata.get(objectId);
    if (!obj || obj.ownerId !== ownerId || obj.status !== 'AVAILABLE') {
      throw new StorageError('OBJECT_NOT_FOUND', 'Storage object not available.', 404);
    }
    const downloadUrl = await getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: obj.storageKey }),
      { expiresIn: expiresInSeconds },
    );
    return { object: { ...obj }, downloadUrl, expiresInSeconds };
  }

  async listObjects(ownerId: string, folder?: string, limit = 50): Promise<StorageObjectMetadata[]> {
    const safeLimit = Math.min(100, Math.max(1, limit));
    return Array.from(this.metadata.values())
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
    const obj = this.metadata.get(objectId);
    if (!obj || obj.ownerId !== ownerId) return false;
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: obj.storageKey }));
    obj.status = 'DELETED';
    obj.updatedAt = new Date();
    return true;
  }
}
