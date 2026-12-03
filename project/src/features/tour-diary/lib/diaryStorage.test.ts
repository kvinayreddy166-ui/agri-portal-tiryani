import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getAllDrafts,
  getAllSavedDiaries,
  saveDraft,
  saveDiary,
} from './diaryStorage';

type StoreMap = Map<string, Record<string, unknown>>;

function createMockIndexedDB() {
  const stores = new Map<string, StoreMap>();

  const getStoreMap = (name: string): StoreMap => {
    let map = stores.get(name);
    if (!map) {
      map = new Map<string, Record<string, unknown>>();
      stores.set(name, map);
    }
    return map;
  };

  const makeObjectStore = (name: string, notifyTx?: () => void) => ({
    createIndex: () => ({}),
    get: (key: string) => {
      const req: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        req.result = getStoreMap(name).get(key);
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });
      return req;
    },
    getAll: () => {
      const req: Record<string, unknown> = { result: [], onsuccess: null, onerror: null };
      queueMicrotask(() => {
        req.result = Array.from(getStoreMap(name).values());
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });
      return req;
    },
    put: (value: Record<string, unknown>) => {
      const req: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        getStoreMap(name).set(String(value.id), value);
        req.result = value.id;
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
        notifyTx?.();
      });
      return req;
    },
    delete: (key: string) => {
      const req: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        getStoreMap(name).delete(key);
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
        notifyTx?.();
      });
      return req;
    },
  });

  const db = {
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
    },
    createObjectStore: (name: string) => {
      getStoreMap(name);
      return makeObjectStore(name);
    },
    transaction: (_storeNames: string[]) => {
      const tx: Record<string, unknown> = {
        oncomplete: null,
        onerror: null,
        onabort: null,
      };
      const notifyTx = () => {
        queueMicrotask(() => {
          if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
        });
      };
      tx.objectStore = (name: string) => makeObjectStore(name, notifyTx);
      return tx;
    },
    onclose: null as (() => void) | null,
    onversionchange: null,
    close: () => {},
  };

  return {
    db,
    open: () => {
      const req: Record<string, unknown> = {
        result: db,
        onsuccess: null,
        onerror: null,
        onblocked: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (typeof req.onupgradeneeded === 'function') {
          (req.onupgradeneeded as (e: { target: { result: typeof db } }) => void)({ target: { result: db } });
        }
        if (typeof req.onsuccess === 'function') {
          (req.onsuccess as () => void)();
        }
      });
      return req;
    },
  };
}

describe('diaryStorage officer isolation and draft persistence', () => {
  const originalIndexedDB = globalThis.indexedDB;
  let mockDb: ReturnType<typeof createMockIndexedDB>;

  beforeEach(() => {
    mockDb = createMockIndexedDB();
    (globalThis as unknown as { indexedDB: unknown }).indexedDB = mockDb;
  });

  afterEach(() => {
    mockDb.db.onclose?.();
    (globalThis as unknown as { indexedDB: unknown }).indexedDB = originalIndexedDB;
  });

  it('scopes getAllDrafts strictly to the requested officer_id', async () => {
    await saveDraft(
      'officer-a',
      'Officer A',
      'MAO',
      'Kumurambheem Asifabad',
      'Tiryani',
      2026,
      12,
      1000,
      [{ id: 'j1' }],
      {},
      {},
      true
    );
    await saveDraft(
      'officer-b',
      'Officer B',
      'MAO',
      'Kumurambheem Asifabad',
      'Asifabad',
      2026,
      12,
      2000,
      [{ id: 'j2' }],
      {},
      {},
      true
    );

    const officerADrafts = await getAllDrafts('officer-a');
    expect(officerADrafts).toHaveLength(1);
    expect(officerADrafts[0].officer_id).toBe('officer-a');
    expect(officerADrafts[0].officer_name).toBe('Officer A');

    const officerBDrafts = await getAllDrafts('officer-b');
    expect(officerBDrafts).toHaveLength(1);
    expect(officerBDrafts[0].officer_id).toBe('officer-b');
    expect(officerBDrafts[0].officer_name).toBe('Officer B');
  });

  it('scopes getAllSavedDiaries strictly to the requested officer_id', async () => {
    await saveDiary(
      'officer-a',
      'Officer A',
      'MAO',
      'Kumurambheem Asifabad',
      'Tiryani',
      2026,
      11,
      1000,
      1120,
      120,
      [],
      {},
      {}
    );
    await saveDiary(
      'officer-b',
      'Officer B',
      'MAO',
      'Kumurambheem Asifabad',
      'Asifabad',
      2026,
      11,
      2000,
      2150,
      150,
      [],
      {},
      {}
    );

    const officerADiaries = await getAllSavedDiaries('officer-a');
    expect(officerADiaries).toHaveLength(1);
    expect(officerADiaries[0].officer_id).toBe('officer-a');

    const officerBDiaries = await getAllSavedDiaries('officer-b');
    expect(officerBDiaries).toHaveLength(1);
    expect(officerBDiaries[0].officer_id).toBe('officer-b');
  });

  it('preserves explicitly_saved flag when autosave updates the same draft', async () => {
    await saveDraft(
      'officer-a',
      'Officer A',
      'MAO',
      'Kumurambheem Asifabad',
      'Tiryani',
      2026,
      12,
      1000,
      [{ id: 'j1' }],
      {},
      {},
      true
    );

    const updated = await saveDraft(
      'officer-a',
      'Officer A',
      'MAO',
      'Kumurambheem Asifabad',
      'Tiryani',
      2026,
      12,
      1000,
      [{ id: 'j1' }, { id: 'j2' }],
      {},
      {},
      false
    );

    expect(updated.explicitly_saved).toBe(true);
    expect(updated.journeys).toHaveLength(2);
  });
});
