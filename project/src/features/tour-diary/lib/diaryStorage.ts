// IndexedDB storage service for Tour Diary records
// This service handles local storage of completed/saved diary records and drafts using IndexedDB

import type { DateStatusOverride, TourJourney } from '../types/tourDiaryTypes';

const DB_NAME = 'agronix-local';
const DB_VERSION = 2; // Unified database version
const STORE_NAME = 'tour-diaries';
const DRAFTS_STORE_NAME = 'tour-diary-drafts';
const PDF_STORE_NAME = 'diary-pdfs';

export interface SavedDiaryRecord {
  id: string;
  officer_id: string;
  officer_name?: string;
  designation?: string;
  district?: string;
  mandal?: string;
  year: number;
  month: number;
  opening_meter: number;
  closing_meter: number | null;
  total_km: number;
  journeys: TourJourney[];
  dateStatusOverrides: Record<string, DateStatusOverride>;
  dateRemarks: Record<string, string>;
  status: 'SAVED';
  createdAt: string;
  updatedAt: string;
}

export interface DraftRecord {
  id: string;
  officer_id: string;
  officer_name?: string;
  designation?: string;
  customDesignation?: string;
  district?: string;
  customDistrict?: string;
  mandal?: string;
  customMandal?: string;
  division?: string;
  customDivision?: string;
  year: number;
  month: number;
  opening_meter: number;
  journeys: TourJourney[];
  dateStatusOverrides: Record<string, DateStatusOverride>;
  dateRemarks: Record<string, string>;
  status: 'DRAFT';
  totalEntries?: number; // Number of journey entries
  displayName?: string; // Custom display name for the draft
  explicitly_saved?: boolean; // True only when the user tapped "Save Draft" explicitly
  createdAt: string;
  updatedAt: string;
}

// Get or create cached database promise
let dbPromise: Promise<IDBDatabase> | null = null;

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
      
      // Create object store for saved diaries
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        
        // Create indexes for efficient queries
        store.createIndex('officer_id', 'officer_id', { unique: false });
        store.createIndex('month', 'month', { unique: false });
        store.createIndex('year', 'year', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      // Create object store for drafts
      if (!db.objectStoreNames.contains(DRAFTS_STORE_NAME)) {
        const draftStore = db.createObjectStore(DRAFTS_STORE_NAME, { keyPath: 'id' });
        
        // Create indexes for efficient queries
        draftStore.createIndex('officer_id', 'officer_id', { unique: false });
        draftStore.createIndex('month', 'month', { unique: false });
        draftStore.createIndex('year', 'year', { unique: false });
        draftStore.createIndex('createdAt', 'createdAt', { unique: false });
        draftStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      // Create object store for PDFs (if not already created by diaryPdfStorage)
      if (!db.objectStoreNames.contains(PDF_STORE_NAME)) {
        const pdfStore = db.createObjectStore(PDF_STORE_NAME, { keyPath: 'id' });
        
        // Create indexes for efficient queries
        pdfStore.createIndex('diaryId', 'diaryId', { unique: false });
        pdfStore.createIndex('month', 'month', { unique: false });
        pdfStore.createIndex('year', 'year', { unique: false });
        pdfStore.createIndex('createdAt', 'createdAt', { unique: false });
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

// Generate unique ID for saved diary
function generateDiaryId(officerId: string, month: number, year: number): string {
  return `${officerId}_${year}-${String(month).padStart(2, '0')}`;
}

// Save diary to IndexedDB
export async function saveDiary(
  officerId: string,
  officerName: string,
  designation: string,
  district: string,
  mandal: string,
  year: number,
  month: number,
  openingMeter: number,
  closingMeter: number | null,
  totalKm: number,
  journeys: any[],
  dateStatusOverrides: Record<string, any>,
  dateRemarks: Record<string, string>
): Promise<SavedDiaryRecord> {
  try {
    const db = await getDatabase();
    const id = generateDiaryId(officerId, month, year);
    const now = new Date().toISOString();

    const record: SavedDiaryRecord = {
      id,
      officer_id: officerId,
      officer_name: officerName,
      designation,
      district,
      mandal,
      year,
      month,
      opening_meter: openingMeter,
      closing_meter: closingMeter,
      total_km: totalKm,
      journeys,
      dateStatusOverrides,
      dateRemarks,
      status: 'SAVED',
      createdAt: now,
      updatedAt: now
    };

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve(record);
        }
      };
      const fail = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Failed to save diary to IndexedDB'));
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
    throw new Error(`Failed to save diary: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Get all saved diaries (optionally scoped to a specific officer)
export async function getAllSavedDiaries(officerId?: string): Promise<SavedDiaryRecord[]> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        let records = request.result as SavedDiaryRecord[];
        if (officerId) {
          records = records.filter(
            (r) => r.officer_id === officerId || r.id.startsWith(`${officerId}_`)
          );
        }
        // Sort by updatedAt, newest first
        records.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        resolve(records);
      };

      request.onerror = () => {
        reject(new Error('Failed to get saved diaries'));
      };
    });
  } catch (error) {
    console.error('Error getting saved diaries:', error);
    return [];
  }
}

// Get saved diary by ID
export async function getSavedDiary(id: string): Promise<SavedDiaryRecord | null> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        const record = request.result as SavedDiaryRecord | undefined;
        resolve(record || null);
      };

      request.onerror = () => {
        reject(new Error('Failed to get saved diary'));
      };
    });
  } catch (error) {
    console.error('Error getting saved diary:', error);
    return null;
  }
}

// Delete saved diary
export async function deleteSavedDiary(id: string): Promise<boolean> {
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
          reject(new Error('Failed to delete saved diary'));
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
    console.error('Error deleting saved diary:', error);
    return false;
  }
}

// Save draft to IndexedDB
export async function saveDraft(
  officerId: string,
  officerName: string,
  designation: string,
  district: string,
  mandal: string,
  year: number,
  month: number,
  openingMeter: number,
  journeys: any[],
  dateStatusOverrides: Record<string, any>,
  dateRemarks: Record<string, string>,
  explicitlySaved = false,
  extra?: {
    division?: string;
    customDesignation?: string;
    customDistrict?: string;
    customMandal?: string;
    customDivision?: string;
  }
): Promise<DraftRecord> {
  try {
    const db = await getDatabase();
    const id = generateDiaryId(officerId, month, year);
    const now = new Date().toISOString();
    const safeJourneys = Array.isArray(journeys) ? journeys : [];

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([DRAFTS_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(DRAFTS_STORE_NAME);
      let settled = false;
      let savedRecord: DraftRecord | null = null;
      const finish = () => {
        if (!settled && savedRecord) {
          settled = true;
          resolve(savedRecord);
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
        transaction.onerror = () => fail('Failed to save draft to IndexedDB');
        transaction.onabort = () => fail('Failed to save draft to IndexedDB');
      }

      const getRequest = store.get(id);

      getRequest.onsuccess = () => {
        const existing = getRequest.result as DraftRecord | undefined;
        const record: DraftRecord = {
          id,
          officer_id: officerId,
          officer_name: officerName || existing?.officer_name,
          designation: designation || existing?.designation,
          customDesignation: extra?.customDesignation ?? existing?.customDesignation,
          district: district || existing?.district,
          customDistrict: extra?.customDistrict ?? existing?.customDistrict,
          mandal: mandal || existing?.mandal,
          customMandal: extra?.customMandal ?? existing?.customMandal,
          division: extra?.division ?? existing?.division,
          customDivision: extra?.customDivision ?? existing?.customDivision,
          year,
          month,
          opening_meter: openingMeter,
          journeys: safeJourneys,
          dateStatusOverrides: dateStatusOverrides || {},
          dateRemarks: dateRemarks || {},
          status: 'DRAFT',
          totalEntries: safeJourneys.length,
          displayName: existing?.displayName,
          explicitly_saved: explicitlySaved || existing?.explicitly_saved || false,
          createdAt: existing?.createdAt || now,
          updatedAt: now
        };
        savedRecord = record;

        const putRequest = store.put(record);

        putRequest.onsuccess = () => {
          if (!('oncomplete' in transaction)) finish();
        };

        putRequest.onerror = () => fail('Failed to save draft to IndexedDB');
      };

      getRequest.onerror = () => fail('Failed to check existing draft in IndexedDB');
    });
  } catch (error) {
    throw new Error(`Failed to save draft: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Get all drafts (optionally scoped to a specific officer)
export async function getAllDrafts(officerId?: string): Promise<DraftRecord[]> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([DRAFTS_STORE_NAME], 'readonly');
      const store = transaction.objectStore(DRAFTS_STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        let records = request.result as DraftRecord[];
        if (officerId) {
          records = records.filter(
            (r) => r.officer_id === officerId || r.id.startsWith(`${officerId}_`)
          );
        }
        // Sort by updatedAt, newest first
        records.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        resolve(records);
      };

      request.onerror = () => {
        reject(new Error('Failed to get drafts'));
      };
    });
  } catch (error) {
    console.error('Error getting drafts:', error);
    return [];
  }
}

// Get draft by ID
export async function getDraft(id: string): Promise<DraftRecord | null> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([DRAFTS_STORE_NAME], 'readonly');
      const store = transaction.objectStore(DRAFTS_STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        const record = request.result as DraftRecord | undefined;
        resolve(record || null);
      };

      request.onerror = () => {
        reject(new Error('Failed to get draft'));
      };
    });
  } catch (error) {
    console.error('Error getting draft:', error);
    return null;
  }
}

// Delete draft
export async function deleteDraft(id: string): Promise<boolean> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([DRAFTS_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(DRAFTS_STORE_NAME);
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
          reject(new Error('Failed to delete draft'));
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
    console.error('Error deleting draft:', error);
    return false;
  }
}

// Rename draft
export async function renameDraft(id: string, newDisplayName: string): Promise<boolean> {
  try {
    const db = await getDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([DRAFTS_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(DRAFTS_STORE_NAME);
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
        transaction.onerror = () => fail('Failed to rename draft');
        transaction.onabort = () => fail('Failed to rename draft');
      }
      
      // First get the existing record
      const getRequest = store.get(id);
      
      getRequest.onsuccess = () => {
        const record = getRequest.result as DraftRecord | undefined;
        if (!record) {
          fail('Draft not found');
          return;
        }

        // Update the displayName and updatedAt
        const updatedRecord: DraftRecord = {
          ...record,
          displayName: newDisplayName,
          updatedAt: new Date().toISOString()
        };

        const putRequest = store.put(updatedRecord);
        
        putRequest.onsuccess = () => {
          if (!('oncomplete' in transaction)) finish();
        };

        putRequest.onerror = () => fail('Failed to rename draft');
      };

      getRequest.onerror = () => fail('Failed to get draft for renaming');
    });
  } catch (error) {
    console.error('Error renaming draft:', error);
    return false;
  }
}
