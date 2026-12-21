import { DocumentCategory, StorageStats, StoredDocument } from '../types/pdf';
import { cloneBytes, sanitizePdfName, uid } from './format';

const DB_NAME = 'pdf_master_local_db';
const DB_VERSION = 1;
const STORE_META = 'documents_meta';
const STORE_BLOBS = 'documents_blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        const metaStore = db.createObjectStore(STORE_META, { keyPath: 'id' });
        metaStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open local storage database'));
  });
}

export async function saveDocument(params: {
  name: string;
  bytes: Uint8Array;
  category: DocumentCategory;
  pageCount: number;
  originalSizeBytes?: number;
}): Promise<StoredDocument> {
  const db = await openDb();
  const now = Date.now();
  const doc: StoredDocument = {
    id: uid('doc'),
    name: sanitizePdfName(params.name),
    category: params.category,
    pageCount: params.pageCount,
    sizeBytes: params.bytes.byteLength,
    originalSizeBytes: params.originalSizeBytes,
    createdAt: now,
    updatedAt: now,
  };

  const bufferCopy = cloneBytes(params.bytes).buffer;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(doc);
    tx.objectStore(STORE_BLOBS).put(bufferCopy, doc.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save document locally'));
  });

  db.close();
  return doc;
}

export async function getAllDocuments(): Promise<StoredDocument[]> {
  try {
    const db = await openDb();
    const docs = await new Promise<StoredDocument[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve((req.result as StoredDocument[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return docs.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getDocumentBytes(id: string): Promise<Uint8Array | null> {
  const db = await openDb();
  const result = await new Promise<ArrayBuffer | Uint8Array | null>((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(id);
    req.onsuccess = () => resolve((req.result as ArrayBuffer | Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();

  if (!result) return null;
  if (result instanceof Uint8Array) return cloneBytes(result);
  return new Uint8Array(result.slice(0));
}

export async function renameDocument(id: string, newName: string): Promise<StoredDocument | null> {
  const db = await openDb();
  const updated = await new Promise<StoredDocument | null>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredDocument | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const next: StoredDocument = {
        ...existing,
        name: sanitizePdfName(newName),
        updatedAt: Date.now(),
      };
      store.put(next);
      resolve(next);
    };
    getReq.onerror = () => reject(getReq.error);
  });
  db.close();
  return updated;
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function clearAllDocuments(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function computeStorageStats(docs: StoredDocument[]): StorageStats {
  return docs.reduce<StorageStats>(
    (acc, doc) => {
      acc.totalFiles += 1;
      acc.totalPages += doc.pageCount || 0;
      acc.totalSizeBytes += doc.sizeBytes || 0;
      if (doc.originalSizeBytes && doc.originalSizeBytes > doc.sizeBytes) {
        acc.totalBytesSaved += doc.originalSizeBytes - doc.sizeBytes;
      }
      return acc;
    },
    { totalFiles: 0, totalPages: 0, totalSizeBytes: 0, totalBytesSaved: 0 }
  );
}
