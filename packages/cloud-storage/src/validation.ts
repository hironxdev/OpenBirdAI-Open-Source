import path from 'node:path';
import { StorageError } from './types.js';

export const DEFAULT_MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MiB

export const DEFAULT_ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'application/json',
  'text/plain',
  'text/csv',
  'text/markdown',
  'text/tab-separated-values',
  'application/zip',
  'application/octet-stream',
]);

const SAFE_NAME_RE = /[^A-Za-z0-9._() -]+/g;

export function sanitizeFilename(value: string): string | null {
  const base = path.basename(String(value || '').replace(/\\/g, '/')).trim();
  if (!base || base === '.' || base === '..') return null;
  const safe = base.replace(SAFE_NAME_RE, '_').replace(/\.{2,}/g, '.').slice(0, 160);
  return safe && safe !== '.' ? safe : null;
}

export function sanitizeFolderPath(folder?: string): string {
  if (!folder) return 'root';
  const cleaned = folder
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) => seg.replace(/[^A-Za-z0-9._-]+/g, '_'))
    .join('/');
  return cleaned || 'root';
}

/**
 * Inspects leading magic bytes for common raster image formats.
 */
export function detectImageMime(bytes: Buffer): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 6 &&
    (bytes.subarray(0, 6).equals(Buffer.from('GIF87a')) || bytes.subarray(0, 6).equals(Buffer.from('GIF89a')))
  ) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).equals(Buffer.from('RIFF')) &&
    bytes.subarray(8, 12).equals(Buffer.from('WEBP'))
  ) {
    return 'image/webp';
  }
  return null;
}

export function isSafeTextBuffer(bytes: Buffer): boolean {
  return !bytes.includes(0);
}

export interface ValidateUploadInput {
  bytes: Buffer;
  filename: string;
  declaredMime?: string;
  maxBytes?: number;
  allowedMimeTypes?: ReadonlySet<string>;
}

export interface ValidateUploadResult {
  safeName: string;
  detectedMime: string;
  sizeBytes: number;
}

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const TEXT_EXT_TO_MIME: Record<string, string> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.json': 'application/json',
};

export function validateUpload(input: ValidateUploadInput): ValidateUploadResult {
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const allowed = input.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES;

  if (!input.bytes || input.bytes.length === 0) {
    throw new StorageError('EMPTY_FILE', 'File must not be empty.', 400);
  }
  if (input.bytes.length > maxBytes) {
    throw new StorageError('FILE_TOO_LARGE', `File exceeds maximum allowed size of ${maxBytes} bytes.`, 400);
  }

  const safeName = sanitizeFilename(input.filename);
  if (!safeName) {
    throw new StorageError('UNSAFE_FILENAME', 'Filename is invalid or unsafe.', 400);
  }

  const ext = path.extname(safeName).toLowerCase();
  const expectedImageMime = IMAGE_EXT_TO_MIME[ext];
  const expectedTextMime = TEXT_EXT_TO_MIME[ext];

  if (expectedImageMime) {
    const actualImageMime = detectImageMime(input.bytes);
    if (actualImageMime !== expectedImageMime) {
      throw new StorageError('MIME_MISMATCH', 'File content does not match the image extension.', 400);
    }
    if (!allowed.has(expectedImageMime)) {
      throw new StorageError('UNSUPPORTED_MIME_TYPE', `MIME type '${expectedImageMime}' is not permitted.`, 400);
    }
    return { safeName, detectedMime: expectedImageMime, sizeBytes: input.bytes.length };
  }

  if (expectedTextMime) {
    if (!isSafeTextBuffer(input.bytes)) {
      throw new StorageError('MIME_MISMATCH', 'Text file contains binary NUL bytes.', 400);
    }
    if (!allowed.has(expectedTextMime)) {
      throw new StorageError('UNSUPPORTED_MIME_TYPE', `MIME type '${expectedTextMime}' is not permitted.`, 400);
    }
    return { safeName, detectedMime: expectedTextMime, sizeBytes: input.bytes.length };
  }

  const mime = input.declaredMime?.trim() || 'application/octet-stream';
  if (!allowed.has(mime)) {
    throw new StorageError('UNSUPPORTED_MIME_TYPE', `MIME type '${mime}' is not permitted.`, 400);
  }
  return { safeName, detectedMime: mime, sizeBytes: input.bytes.length };
}

export interface RollingQuotaState {
  remaining: number;
  activeCount: number;
  completedCount: number;
  nextSlotAt?: Date;
}

export function calculateRollingQuota(
  completedEvents: readonly { at: Date }[],
  activeReservations: readonly { at: Date }[],
  limit: number,
  windowMs: number,
  now = new Date(),
): RollingQuotaState {
  const floor = now.getTime() - windowMs;
  const active = activeReservations.filter((e) => e.at.getTime() >= floor);
  const completed = completedEvents.filter((e) => e.at.getTime() > floor);
  const used = active.length + completed.length;
  const all = [...active, ...completed].sort((a, b) => a.at.getTime() - b.at.getTime());
  return {
    remaining: Math.max(0, limit - used),
    activeCount: active.length,
    completedCount: completed.length,
    nextSlotAt: all.length >= limit ? new Date(all[0]!.at.getTime() + windowMs) : undefined,
  };
}
