export type StorageObjectStatus = 'PENDING_UPLOAD' | 'AVAILABLE' | 'DELETED' | 'EXPIRED';

export interface StorageObjectMetadata {
  objectId: string;
  ownerId: string;
  folder: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  status: StorageObjectStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUploadInput {
  ownerId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  folder?: string;
  quotaBytes?: number;
  expiresInSeconds?: number;
}

export interface PresignedUploadResult {
  object: StorageObjectMetadata;
  uploadUrl: string | null;
  expiresInSeconds: number;
}

export interface PresignedDownloadResult {
  object: StorageObjectMetadata;
  downloadUrl: string | null;
  expiresInSeconds: number;
}

export interface StorageProvider {
  readonly name: string;
  createPresignedUpload(input: CreateUploadInput): Promise<PresignedUploadResult>;
  completeUpload(ownerId: string, objectId: string): Promise<StorageObjectMetadata>;
  createPresignedDownload(ownerId: string, objectId: string, expiresInSeconds?: number): Promise<PresignedDownloadResult>;
  listObjects(ownerId: string, folder?: string, limit?: number): Promise<StorageObjectMetadata[]>;
  deleteObject(ownerId: string, objectId: string): Promise<boolean>;
  getUsageBytes(ownerId: string): Promise<number>;
}

export type StorageErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_MIME_TYPE'
  | 'MIME_MISMATCH'
  | 'UNSAFE_FILENAME'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'OBJECT_NOT_FOUND'
  | 'PROVIDER_UNCONFIGURED';

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly status: number;

  constructor(code: StorageErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    this.status = status;
  }
}
