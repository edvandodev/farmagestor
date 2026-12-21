import { accountStorageKey } from './accountScope';

const JOURNAL = 'farmagestor_transaction_v1';
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Single-process transaction journal, preserving the existing storage keys. */
export class LocalStore {
  private cache = new Map<string, unknown>();
  private listeners = new Map<string, Set<() => void>>();
  private staged: Map<string, unknown> | null = null;
  private recovered = false;
  constructor(private storage: () => StorageLike) {}

  private recover() {
    if (this.recovered) return;
    const raw = this.storage().getItem(JOURNAL);
    if (raw) {
      const pending = JSON.parse(raw) as Record<string, unknown>;
      for (const [key, value] of Object.entries(pending)) this.cache.set(key, value);
      // A committed journal remains authoritative if materialization is interrupted.
      try {
        for (const [key, value] of Object.entries(pending)) this.storage().setItem(key, JSON.stringify(value));
        this.storage().removeItem(JOURNAL);
      } catch { /* retry on the next launch; the complete committed values are cached */ }
    }
    this.recovered = true;
  }
  get<T>(key: string, fallback: T): T {
    this.recover();
    if (this.staged?.has(key)) return this.staged.get(key) as T;
    if (!this.cache.has(key)) {
      const raw = this.storage().getItem(key);
      // Never silently replace a damaged database with an empty list.
      this.cache.set(key, raw === null ? fallback : JSON.parse(raw));
    }
    return this.cache.get(key) as T;
  }
  subscribe = (key: string, listener: () => void) => {
    if (!this.listeners.has(key)) this.listeners.set(key, new Set());
    this.listeners.get(key)!.add(listener);
    return () => { this.listeners.get(key)?.delete(listener); };
  };
  set<T>(key: string, next: T | ((prev: T) => T), fallback: T): void {
    if (!this.staged) { this.transaction(() => this.set(key, next, fallback)); return; }
    const prev = this.get(key, fallback);
    this.staged.set(key, typeof next === 'function' ? (next as (v: T) => T)(prev) : next);
  }
  transaction<T>(action: () => T): T {
    if (this.staged) return action();
    this.recover();
    this.staged = new Map();
    let result: T;
    let changes: Map<string, unknown>;
    let actionCompleted = false;
    try {
      result = action();
      actionCompleted = true;
      changes = this.staged;
      if (!changes.size) return result;
      // Include an earlier committed journal that could not be materialized yet.
      const prior = this.storage().getItem(JOURNAL);
      const pending = { ...(prior ? JSON.parse(prior) : {}), ...Object.fromEntries(changes) };
      this.storage().setItem(JOURNAL, JSON.stringify(pending));
      for (const [key, value] of changes) this.cache.set(key, value);
      try {
        for (const [key, value] of Object.entries(pending)) this.storage().setItem(key, JSON.stringify(value));
        this.storage().removeItem(JOURNAL);
      } catch { /* the durable journal contains the entire committed transaction */ }
    } catch (error) {
      if (!actionCompleted) throw error;
      throw new Error(`Não foi possível salvar a operação. Nenhuma alteração foi confirmada. Verifique o espaço disponível e faça um backup. ${error instanceof Error ? error.message : ''}`);
    } finally { this.staged = null; }
    for (const key of changes!.keys()) for (const notify of this.listeners.get(key) || []) notify();
    return result!;
  }
}
export function createAccountLocalStore(uid: string, getStorage: () => StorageLike = () => localStorage) {
  return new LocalStore(() => ({
    getItem: key => getStorage().getItem(accountStorageKey(uid, key)),
    setItem: (key, value) => getStorage().setItem(accountStorageKey(uid, key), value),
    removeItem: key => getStorage().removeItem(accountStorageKey(uid, key)),
  }));
}
