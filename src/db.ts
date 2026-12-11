import {
  BackupData,
  Boat,
  Category,
  DEFAULT_BOATS,
  DEFAULT_CATEGORIES,
  SlipImage,
  SubmissionRecord,
  Transaction,
} from './types';

const DB_NAME = 'BoatAccountingDB';
const DB_VERSION = 2;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('transactions')) {
        const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
        txStore.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('categories')) {
        db.createObjectStore('categories', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('boats')) {
        db.createObjectStore('boats', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('slips')) {
        db.createObjectStore('slips', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('submissions')) {
        db.createObjectStore('submissions', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getFromStore<T>(storeName: string, id: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function initializeDatabase(): Promise<{
  transactions: Transaction[];
  categories: Category[];
  boats: Boat[];
  submissions: SubmissionRecord[];
}> {
  // Request persistent storage on Android Chrome so the OS won't auto-evict IndexedDB when disk is low
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  let categories = await getAllFromStore<Category>('categories');
  if (categories.length === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await putInStore('categories', cat);
    }
    categories = [...DEFAULT_CATEGORIES];
  } else {
    // Keep default categories in logical priority order (Fuel -> Misc -> Maintenance -> Provisions -> Port -> custom)
    const defaultOrder = new Map(DEFAULT_CATEGORIES.map((c, idx) => [c.id, idx]));
    categories.sort((a, b) => {
      const oa = defaultOrder.has(a.id) ? defaultOrder.get(a.id)! : 100;
      const ob = defaultOrder.has(b.id) ? defaultOrder.get(b.id)! : 100;
      if (oa !== ob) return oa - ob;
      return a.id.localeCompare(b.id);
    });
  }

  let boats = await getAllFromStore<Boat>('boats');
  if (boats.length === 0) {
    for (const boat of DEFAULT_BOATS) {
      await putInStore('boats', boat);
    }
    boats = [...DEFAULT_BOATS];
  }

  const transactions = await getAllFromStore<Transaction>('transactions');
  transactions.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  const submissions = await getAllFromStore<SubmissionRecord>('submissions');
  submissions.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  return { transactions, categories, boats, submissions };
}

export const dbSaveTransaction = (t: Transaction) => putInStore('transactions', t);
export const dbDeleteTransaction = async (t: Transaction) => {
  await deleteFromStore('transactions', t.id);
  if (t.slipImageId) {
    await deleteFromStore('slips', t.slipImageId);
  }
};

export const dbSaveSubmission = (s: SubmissionRecord) => putInStore('submissions', s);
export const dbDeleteSubmission = async (s: SubmissionRecord) => {
  await deleteFromStore('submissions', s.id);
  if (s.proofImageId) {
    await deleteFromStore('slips', s.proofImageId);
  }
};

export const dbSaveCategory = (c: Category) => putInStore('categories', c);
export const dbDeleteCategory = (id: string) => deleteFromStore('categories', id);

export const dbSaveBoat = (b: Boat) => putInStore('boats', b);
export const dbDeleteBoat = (id: string) => deleteFromStore('boats', id);

export const dbSaveSlip = (s: SlipImage) => putInStore('slips', s);
export const dbGetSlip = (id: string) => getFromStore<SlipImage>('slips', id);
export const dbGetAllSlips = () => getAllFromStore<SlipImage>('slips');
export const dbDeleteSlip = (id: string) => deleteFromStore('slips', id);

export async function exportFullBackup(): Promise<BackupData> {
  const [boats, categories, transactions, slips, submissions] = await Promise.all([
    getAllFromStore<Boat>('boats'),
    getAllFromStore<Category>('categories'),
    getAllFromStore<Transaction>('transactions'),
    getAllFromStore<SlipImage>('slips'),
    getAllFromStore<SubmissionRecord>('submissions'),
  ]);
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    boats,
    categories,
    transactions,
    slips,
    submissions,
  };
}

export async function importFullBackup(backup: BackupData): Promise<void> {
  const db = await openDB();
  const storeNames = ['boats', 'categories', 'transactions', 'slips', 'submissions'] as const;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames as unknown as string[], 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    for (const item of backup.boats || DEFAULT_BOATS) {
      tx.objectStore('boats').put(item);
    }
    for (const item of backup.categories || DEFAULT_CATEGORIES) {
      tx.objectStore('categories').put(item);
    }
    for (const item of backup.transactions || []) {
      tx.objectStore('transactions').put(item);
    }
    for (const item of backup.slips || []) {
      tx.objectStore('slips').put(item);
    }
    for (const item of backup.submissions || []) {
      tx.objectStore('submissions').put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Compresses an uploaded/captured receipt image to a crisp JPEG data URL
 * (max 1280px longest side, 0.78 quality) so hundreds of slips fit effortlessly on Android.
 */
export function compressImageToDataUrl(file: File, maxDimension = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
