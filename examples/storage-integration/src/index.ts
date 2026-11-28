import { MemoryStorageProvider, validateUpload } from '@openbird/cloud-storage';

async function main(): Promise<void> {
  const bytes = Buffer.from('OpenBird Open Source storage example');
  const validated = validateUpload({ bytes, filename: '../notes.txt' });

  const storage = new MemoryStorageProvider();
  const upload = await storage.createPresignedUpload({
    ownerId: 'demo_user',
    filename: validated.safeName,
    mimeType: validated.detectedMime,
    sizeBytes: validated.sizeBytes,
  });

  storage.putPayload('demo_user', upload.object.objectId, bytes);
  const completed = await storage.completeUpload('demo_user', upload.object.objectId);
  console.log('Stored object:', completed.storageKey, completed.status);
}

void main();
