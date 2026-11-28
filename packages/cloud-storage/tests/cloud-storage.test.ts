import { describe, expect, it } from 'vitest';
import {
  MemoryStorageProvider,
  S3CompatibleStorageProvider,
  StorageError,
  calculateRollingQuota,
  detectImageMime,
  sanitizeFilename,
  validateUpload,
} from '../src/index.js';

describe('@openbird/cloud-storage', () => {
  it('sanitizes unsafe filenames and detects image magic bytes', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('..')).toBeNull();

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(detectImageMime(pngHeader)).toBe('image/png');
  });

  it('validates uploads and rejects MIME spoofing or NUL bytes in text', () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
    expect(validateUpload({ bytes: pngHeader, filename: 'avatar.png' }).detectedMime).toBe('image/png');

    expect(() => validateUpload({ bytes: Buffer.from('not a png'), filename: 'fake.png' })).toThrow(StorageError);
    expect(() => validateUpload({ bytes: Buffer.from([0x41, 0x00, 0x42]), filename: 'note.txt' })).toThrow(StorageError);
  });

  it('calculates rolling-window quotas', () => {
    const now = new Date('2026-01-01T12:00:00Z');
    const state = calculateRollingQuota(
      [{ at: new Date('2026-01-01T11:00:00Z') }],
      [{ at: new Date('2026-01-01T11:30:00Z') }],
      3,
      2 * 60 * 60 * 1000,
      now,
    );
    expect(state.remaining).toBe(1);
    expect(state.activeCount).toBe(1);
    expect(state.completedCount).toBe(1);
  });

  it('manages full object lifecycle in MemoryStorageProvider', async () => {
    const storage = new MemoryStorageProvider();
    const upload = await storage.createPresignedUpload({
      ownerId: 'user_1',
      filename: 'hello.txt',
      mimeType: 'text/plain',
      sizeBytes: 11,
      quotaBytes: 100,
    });
    storage.putPayload('user_1', upload.object.objectId, Buffer.from('hello world'));
    const completed = await storage.completeUpload('user_1', upload.object.objectId);
    expect(completed.status).toBe('AVAILABLE');

    const dl = await storage.createPresignedDownload('user_1', upload.object.objectId);
    expect(dl.downloadUrl).toContain(upload.object.objectId);
    expect(await storage.getUsageBytes('user_1')).toBe(11);

    await expect(
      storage.createPresignedUpload({
        ownerId: 'user_1',
        filename: 'big.txt',
        mimeType: 'text/plain',
        sizeBytes: 95,
        quotaBytes: 100,
      }),
    ).rejects.toMatchObject({ code: 'STORAGE_QUOTA_EXCEEDED' });

    expect(await storage.deleteObject('user_1', upload.object.objectId)).toBe(true);
    expect(await storage.getUsageBytes('user_1')).toBe(0);
  });

  it('throws PROVIDER_UNCONFIGURED when S3 config is incomplete', () => {
    expect(
      () =>
        new S3CompatibleStorageProvider({
          endpoint: '',
          bucket: '',
          accessKeyId: '',
          secretAccessKey: '',
        }),
    ).toThrow(StorageError);
  });
});
