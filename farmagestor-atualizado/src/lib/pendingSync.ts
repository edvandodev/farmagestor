import { createId } from './id';
import type { LocalStore } from './localStore';

export const pendingSyncKey = (key: string) => key + '_sync_pending';

export function markSyncPending(store: LocalStore, key: string) {
  store.set(pendingSyncKey(key), createId(), '');
}
