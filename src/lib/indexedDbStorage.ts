import {
  DailyStorageSummary,
  SessionLogRow,
  getDateKey,
} from './trackerLogic';

const DB_NAME = 'SolarTrackerDB';
const STORE_NAME = 'logs';

function openTrackerDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('dateKey', 'dateKey', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB'));
  });
}

export async function saveRecordToDB(rec: SessionLogRow): Promise<void> {
  const db = await openTrackerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).add(rec);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function getDBSummary(): Promise<DailyStorageSummary[]> {
  const db = await openTrackerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const groups: Record<string, number> = {};

    const req = store.openCursor();
    req.onsuccess = (e) => {
      const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (cursor) {
        const key = String(cursor.value.dateKey);
        groups[key] = (groups[key] || 0) + 1;
        cursor.continue();
      } else {
        const summary = Object.keys(groups)
          .sort()
          .reverse()
          .map((dateKey) => {
            const count = groups[dateKey];
            const sizeKb = ((count * 95) / 1024).toFixed(1);
            return { dateKey, count, sizeKb };
          });
        db.close();
        resolve(summary);
      }
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function getRowsByDateDB(dateKey: string): Promise<SessionLogRow[]> {
  const db = await openTrackerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const idx = tx.objectStore(STORE_NAME).index('dateKey');
    const req = idx.getAll(dateKey);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as SessionLogRow[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function getAllRowsDB(): Promise<SessionLogRow[]> {
  const db = await openTrackerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as SessionLogRow[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function deleteDateRowsDB(dateKey: string): Promise<void> {
  const db = await openTrackerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const idx = tx.objectStore(STORE_NAME).index('dateKey');
    const req = idx.openCursor(IDBKeyRange.only(dateKey));
    req.onsuccess = (e) => {
      const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function runAutoCleanupDB(retentionDays = 7): Promise<number> {
  const db = await openTrackerDB();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
  const cutoffKey = getDateKey(cutoffDate);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    let deleted = 0;

    const req = store.openCursor();
    req.onsuccess = (e) => {
      const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (cursor) {
        if (String(cursor.value.dateKey) < cutoffKey) {
          cursor.delete();
          deleted += 1;
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(deleted);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
