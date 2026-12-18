const DATABASE_NAME = 'front-office-franchise';
const DATABASE_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'front-office-franchise-v1';
const SAVE_SLOT_KEYS = [
  'front-office-save-slot-1-v1',
  'front-office-save-slot-2-v1',
  'front-office-save-slot-3-v1',
] as const;

export type LeagueSaveSource = 'indexeddb' | 'localStorage' | 'none';

export type LoadedLeagueSave = {
  value: unknown | null;
  source: LeagueSaveSource;
};

export type GameSaveMode = 'franchise' | 'fantasy';

export type StoredSaveSlot = {
  version: 1;
  mode: GameSaveMode;
  name: string;
  savedAt: string;
  data: unknown;
};

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open browser save storage.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Could not read browser save storage.'));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Browser save transaction was aborted.'));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('Could not write browser save data.'));
  });
}

export async function readLeagueSave(): Promise<LoadedLeagueSave> {
  let indexedDbError: unknown;
  try {
    const database = await openDatabase();
    try {
      const request = database
        .transaction(STORE_NAME, 'readonly')
        .objectStore(STORE_NAME)
        .get(SAVE_KEY);
      const value = await requestResult(request);
      if (value !== undefined) return { value, source: 'indexeddb' };
    } finally {
      database.close();
    }
  } catch (error) {
    indexedDbError = error;
    console.error('Could not read the IndexedDB franchise save.', error);
  }

  const legacySave = window.localStorage.getItem(SAVE_KEY);
  if (legacySave !== null) {
    return { value: legacySave, source: 'localStorage' };
  }
  if (indexedDbError) throw indexedDbError;
  return { value: null, source: 'none' };
}

export async function writeLeagueSave(value: unknown): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const completed = transactionComplete(transaction);
    transaction.objectStore(STORE_NAME).put(value, SAVE_KEY);
    await completed;
  } finally {
    database.close();
  }

  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch (error) {
    console.warn('Could not remove the migrated localStorage save.', error);
  }
}

function isStoredSaveSlot(value: unknown): value is StoredSaveSlot {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    record.version === 1 &&
    (record.mode === 'franchise' || record.mode === 'fantasy') &&
    typeof record.name === 'string' &&
    typeof record.savedAt === 'string' &&
    'data' in record
  );
}

function asLegacyFranchiseSave(value: unknown): StoredSaveSlot {
  return {
    version: 1,
    mode: 'franchise',
    name: 'Franchise Save',
    savedAt: new Date().toISOString(),
    data: value,
  };
}

export async function readSaveSlots(): Promise<
  Array<StoredSaveSlot | null>
> {
  const slots: Array<StoredSaveSlot | null> = [null, null, null];
  let indexedDbError: unknown;

  try {
    const database = await openDatabase();
    try {
      const store = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
      const requests = SAVE_SLOT_KEYS.map((key) => requestResult(store.get(key)));
      const [slot1, slot2, slot3, legacy] = await Promise.all([
        ...requests,
        requestResult(store.get(SAVE_KEY)),
      ]);
      [slot1, slot2, slot3].forEach((value, index) => {
        if (isStoredSaveSlot(value)) slots[index] = value;
      });
      if (!slots[0] && legacy !== undefined) {
        slots[0] = isStoredSaveSlot(legacy)
          ? legacy
          : asLegacyFranchiseSave(legacy);
      }
    } finally {
      database.close();
    }
  } catch (error) {
    indexedDbError = error;
    console.error('Could not read the IndexedDB save slots.', error);
  }

  try {
    SAVE_SLOT_KEYS.forEach((key, index) => {
      if (slots[index]) return;
      const stored = window.localStorage.getItem(key);
      if (stored === null) return;
      const parsed: unknown = JSON.parse(stored);
      if (!isStoredSaveSlot(parsed)) {
        throw new Error(`Save slot ${index + 1} has invalid data.`);
      }
      slots[index] = parsed;
    });
    if (!slots[0]) {
      const legacySave = window.localStorage.getItem(SAVE_KEY);
      if (legacySave !== null) {
        slots[0] = asLegacyFranchiseSave(JSON.parse(legacySave) as unknown);
      }
    }
  } catch (error) {
    if (indexedDbError) {
      throw new AggregateError(
        [indexedDbError, error],
        'Could not load save slots from browser storage.',
      );
    }
    throw error;
  }

  if (indexedDbError && slots.every((slot) => slot === null)) {
    throw indexedDbError;
  }
  return slots;
}

export async function writeSaveSlot(
  slotIndex: number,
  value: StoredSaveSlot,
): Promise<void> {
  const key = SAVE_SLOT_KEYS[slotIndex];
  if (!key) throw new Error('Save slot must be between 1 and 3.');
  if (!isStoredSaveSlot(value)) throw new Error('Save slot data is invalid.');

  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const completed = transactionComplete(transaction);
    const store = transaction.objectStore(STORE_NAME);
    store.put(value, key);
    if (slotIndex === 0) store.delete(SAVE_KEY);
    await completed;
  } finally {
    database.close();
  }

  if (slotIndex === 0) {
    try {
      window.localStorage.removeItem(SAVE_KEY);
    } catch (error) {
      console.warn('Could not remove the migrated localStorage save.', error);
    }
  }
}

export async function deleteSaveSlot(slotIndex: number): Promise<void> {
  const key = SAVE_SLOT_KEYS[slotIndex];
  if (!key) throw new Error('Save slot must be between 1 and 3.');
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const completed = transactionComplete(transaction);
    transaction.objectStore(STORE_NAME).delete(key);
    if (slotIndex === 0) transaction.objectStore(STORE_NAME).delete(SAVE_KEY);
    await completed;
  } finally {
    database.close();
  }
  window.localStorage.removeItem(key);
  if (slotIndex === 0) window.localStorage.removeItem(SAVE_KEY);
}
