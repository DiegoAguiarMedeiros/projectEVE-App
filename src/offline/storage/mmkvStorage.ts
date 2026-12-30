export interface KeyValueStorage {
  getJSON<T = any>(key: string): T | null;
  setJSON<T = any>(key: string, value: T): void;
  removeKey(key: string): void;
  getAllKeys(): string[];
  clearAll(): void;
}

function createInMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getJSON<T = any>(key: string): T | null {
      const raw = map.get(key);
      if (raw === undefined) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    setJSON<T = any>(key: string, value: T): void {
      try {
        map.set(key, JSON.stringify(value));
      } catch {
        // ignore serialization errors
      }
    },
    removeKey(key: string): void {
      map.delete(key);
    },
    getAllKeys(): string[] {
      return Array.from(map.keys());
    },
    clearAll(): void {
      map.clear();
    },
  };
}

function createMMKVWrapper(id: string): KeyValueStorage {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MMKV } = require('react-native-mmkv');
    const instance = new MMKV({ id });
    return {
      getJSON<T = any>(key: string): T | null {
        try {
          const raw = instance.getString(key);
          if (!raw) return null;
          return JSON.parse(raw) as T;
        } catch {
          return null;
        }
      },
      setJSON<T = any>(key: string, value: T): void {
        try {
          instance.set(key, JSON.stringify(value));
        } catch {
          // ignore write errors
        }
      },
      removeKey(key: string): void {
        try {
          instance.delete(key);
        } catch {
          // ignore delete errors
        }
      },
      getAllKeys(): string[] {
        try {
          return instance.getAllKeys();
        } catch {
          return [];
        }
      },
      clearAll(): void {
        try {
          instance.clearAll();
        } catch {
          // ignore clear errors
        }
      },
    };
  } catch {
    // Safe fallback for environments without linked JSI bindings (Expo Go / Web)
    return createInMemoryStorage();
  }
}

const storageRegistry = new Map<string, KeyValueStorage>();

export function getBootstrapStorage(): KeyValueStorage {
  const id = 'eve-offline-bootstrap';
  let store = storageRegistry.get(id);
  if (!store) {
    store = createMMKVWrapper(id);
    storageRegistry.set(id, store);
  }
  return store;
}

export function getUserOfflineStorage(userId: string): KeyValueStorage {
  const id = `eve-offline-${userId}`;
  let store = storageRegistry.get(id);
  if (!store) {
    store = createMMKVWrapper(id);
    storageRegistry.set(id, store);
  }
  return store;
}

export function clearUserOfflineStorage(userId: string): void {
  const id = `eve-offline-${userId}`;
  const store = storageRegistry.get(id);
  if (store) {
    store.clearAll();
    storageRegistry.delete(id);
  } else {
    createMMKVWrapper(id).clearAll();
  }
}
