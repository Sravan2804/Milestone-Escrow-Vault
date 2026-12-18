import '@testing-library/jest-dom/vitest';

// Node 26 defines an uninitialized global `localStorage` when `--localstorage-file`
// is omitted, which can shadow jsdom's Storage object during unit tests.
if (
  typeof window !== 'undefined' &&
  (typeof window.localStorage === 'undefined' ||
    typeof window.localStorage.getItem !== 'function')
) {
  const store = new Map<string, string>();
  const storageProto = Storage.prototype;
  const memoryStorage = Object.create(storageProto) as Storage;
  Object.defineProperties(memoryStorage, {
    length: {
      get() {
        return store.size;
      },
      configurable: true,
    },
  });
  storageProto.clear = () => {
    store.clear();
  };
  storageProto.getItem = (key: string) => (store.has(key) ? store.get(key)! : null);
  storageProto.key = (index: number) => Array.from(store.keys())[index] ?? null;
  storageProto.removeItem = (key: string) => {
    store.delete(key);
  };
  storageProto.setItem = (key: string, value: string) => {
    store.set(key, String(value));
  };
  Object.defineProperty(window, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
}
