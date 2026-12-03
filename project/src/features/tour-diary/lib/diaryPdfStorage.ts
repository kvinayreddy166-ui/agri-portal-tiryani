// IndexedDB storage service for Tour Diary PDFs
// This service handles local storage of downloaded PDF files using IndexedDB

const DB_NAME = 'agronix-local';
const DB_VERSION = 2; // Unified with diaryStorage.ts
const STORE_NAME = 'diary-pdfs';

export interface DiaryPdfMetadata {
  id: string;
  diaryId: string;
  month: number;
  year: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  totalEntries?: number; // Number of journey entries
  createdAt: string;
  updatedAt: string;
}

export interface DiaryPdfRecord extends DiaryPdfMetadata {
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

// Initialize IndexedDB database
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      dbPromise = null;
      reject(new Error('Failed to open IndexedDB database'));
    };

    request.onblocked = () => {
      console.warn('IndexedDB open blocked by another tab');
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        dbPromise = null;
        if (typeof db.close === 'function') db.close();
      };
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      
      // Create object store for diary PDFs
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        
        // Create indexes for efficient queries
        store.createIndex('diaryId', 'diaryId', { unique: false });
        store.createIndex('month', 'month', { unique: false });
        store.createIndex('year', 'year', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
  });
}

async function getDatabase(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = openDatabase();
  }
  return dbPromise;
}

// Generate unique ID for PDF record
function generatePdfId(diaryId: string, month: number, year: number): string {
  return `${diaryId}_${year}-${String(month).padStart(2, '0')}`;
}

// Generate default filename
function generateFileName(month: number, year: number): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                  'July', 'August', 'September', 'October', 'November', 'December'];
  return `Tour-Diary-${months[month - 1]}-${year}.pdf`;
}

// Format file size for display
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// Save PDF to IndexedDB
export async function saveDiaryPdf(
  diaryId: string,
  month: number,
  year: number,
  blob: Blob,
  fileName?: string,
  totalEntries?: number
): Promise<DiaryPdfMetadata> {
  try {
    const db = await getDatabase();
    const id = generatePdfId(diaryId, month, year);
    const finalFileName = fileName || generateFileName(month, year);
    const now = new Date().toISOString();

    const record: DiaryPdfRecord = {
      id,
      diaryId,
      month,
      year,
      fileName: finalFileName,
      mimeType: blob.type || 'application/pdf',
      fileSize: blob.size,
      totalEntries,
      blob,
      createdAt: now,
      updatedAt: now
    };

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const { blob: _, ...metadata } = record;
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve(metadata);
        }
      };
      const fail = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Failed to save PDF to IndexedDB'));
        }
      };
      if ('oncomplete' in transaction) {
        transaction.oncomplete = finish;
        transaction.onerror = fail;
        transaction.onabort = fail;
      }
      const request = store.put(record);

      request.onsuccess = () => {
        if (!('oncomplete' in transaction)) finish();
      };

      request.onerror = fail;
    });
  } catch (error) {
    throw new Error(`Failed to save PDF: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Check if PDF exists for a diary
export async function hasDiaryPdf(diaryId: string, month: number, year: number): Promise<boolean> {
  try {
    const db = await getDatabase();
    const id = generatePdfId(diaryId, month, year);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        resolve(!!request.result);
      };

      request.onerror = () => {
        reject(new Error('Failed to check PDF existence'));
      };
    });
  } catch {
    return false;
  }
}

// Get all PDF metadata (without blobs, optionally scoped to a specific officer/diaryId)
export async function getAllDiaryPdfs(officerId?: string): Promise<DiaryPdfMetadata[]> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        let records = request.result as DiaryPdfRecord[];
        if (officerId) {
          records = records.filter(
            (r) => r.diaryId === officerId || r.diaryId.startsWith(`${officerId}_`) || r.id.startsWith(`${officerId}_`)
          );
        }
        // Return metadata only, exclude blobs
        const metadata = records.map(({ blob: _, ...meta }) => meta);
        // Sort by creation date, newest first
        metadata.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(metadata);
      };

      request.onerror = () => {
        reject(new Error('Failed to get PDF metadata'));
      };
    });
  } catch (error) {
    console.error('Error getting PDF metadata:', error);
    return [];
  }
}

// Get PDF blob by ID
export async function getDiaryPdf(id: string): Promise<Blob | null> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        const record = request.result as DiaryPdfRecord | undefined;
        resolve(record?.blob || null);
      };

      request.onerror = () => {
        reject(new Error('Failed to get PDF blob'));
      };
    });
  } catch (error) {
    console.error('Error getting PDF blob:', error);
    return null;
  }
}

// Delete PDF from IndexedDB
export async function deleteDiaryPdf(id: string): Promise<boolean> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve(true);
        }
      };
      const fail = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Failed to delete PDF'));
        }
      };
      if ('oncomplete' in transaction) {
        transaction.oncomplete = finish;
        transaction.onerror = fail;
        transaction.onabort = fail;
      }
      const request = store.delete(id);

      request.onsuccess = () => {
        if (!('oncomplete' in transaction)) finish();
      };

      request.onerror = fail;
    });
  } catch (error) {
    console.error('Error deleting PDF:', error);
    return false;
  }
}

// Rename PDF
export async function renameDiaryPdf(id: string, newFileName: string): Promise<boolean> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve(true);
        }
      };
      const fail = (msg: string) => {
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      };
      if ('oncomplete' in transaction) {
        transaction.oncomplete = finish;
        transaction.onerror = () => fail('Failed to rename PDF');
        transaction.onabort = () => fail('Failed to rename PDF');
      }
      
      // First get the existing record
      const getRequest = store.get(id);
      
      getRequest.onsuccess = () => {
        const record = getRequest.result as DiaryPdfRecord | undefined;
        if (!record) {
          fail('PDF not found');
          return;
        }

        // Update the filename and updatedAt
        const updatedRecord: DiaryPdfRecord = {
          ...record,
          fileName: newFileName,
          updatedAt: new Date().toISOString()
        };

        const putRequest = store.put(updatedRecord);
        
        putRequest.onsuccess = () => {
          if (!('oncomplete' in transaction)) finish();
        };

        putRequest.onerror = () => fail('Failed to rename PDF');
      };

      getRequest.onerror = () => fail('Failed to get PDF for renaming');
    });
  } catch (error) {
    console.error('Error renaming PDF:', error);
    return false;
  }
}

// Helper function to format file size for display
export { formatFileSize };
