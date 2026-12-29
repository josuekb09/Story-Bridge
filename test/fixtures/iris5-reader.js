// Explicitly synthetic state for offline reader tests. No recognition API request.
import crypto from 'node:crypto';
import { digest } from '../../server/iris5/store.js';
export const readerOwner = 'c'.repeat(64);
export async function seedReader(store, bytes = Buffer.from('offline video fixture'), edited = [
  { key: 'one', sourceKeys: ['one'], start: .3, end: 1, text: 'Hello.' },
  { key: 'two', sourceKeys: ['two'], start: 1, end: 2, text: 'I want to share my story.' },
]) {
  return store.create({ id: crypto.randomUUID(), ownerHash: digest(readerOwner), createdAt: new Date().toISOString(),
    videoHash: digest(bytes), video: { mime: 'video/mp4', seconds: 2.05, bytes: bytes.length }, phase: 'ready',
    machine: edited.map(part => ({ ...part, text: `PRIVATE_MACHINE_${part.key}` })), machineText: 'PRIVATE_MACHINE_TEXT',
    edited, revision: 1, approvedAt: null, remote: {} }, bytes);
}
