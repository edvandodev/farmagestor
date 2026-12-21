import { useEffect, useState, useSyncExternalStore, useCallback, type Dispatch, type SetStateAction } from 'react';
import type { LocalStore } from '../lib/localStore';
import { accountStoreId } from '../lib/accountScope';
import { markSyncPending, pendingSyncKey } from '../lib/pendingSync';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, enableFirebaseOfflinePersistence, isFirebaseConfigured } from '../lib/firebase';

export function usePersistentState<T>(uid: string, localStore: LocalStore, key: string, fallback: T,
  codec?: { encode: (value: T) => unknown; decode: (value: T) => T }) {
  const pendingKey = pendingSyncKey(key);
  const subscribe = useCallback((listener: () => void) => localStore.subscribe(key, listener), [localStore, key]);
  const getSnapshot = useCallback(() => localStore.get(key, fallback), [localStore, key]);
  const state = useSyncExternalStore(subscribe, getSnapshot);
  const subscribePending = useCallback((listener: () => void) => localStore.subscribe(pendingKey, listener), [localStore, pendingKey]);
  const hasPending = useSyncExternalStore(subscribePending, () => Boolean(localStore.get(pendingKey, '')));
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null);

  const setState: Dispatch<SetStateAction<T>> = useCallback(next => localStore.transaction(() => {
    localStore.set(key, next, fallback);
    if (isFirebaseConfigured) markSyncPending(localStore, key);
  }), [localStore, key]);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    const stateDocument = doc(db, 'stores', accountStoreId(uid), 'appState', key.replace(/^farmagestor_/, ''));
    let cancelled = false;
    let writing = false;
    let ready = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: (() => void) | undefined;
    const active = () => !cancelled && auth?.currentUser?.uid === uid;

    const flush = async () => {
      if (!ready || writing || !active()) return;
      const pending = localStore.get(pendingKey, '');
      if (!pending) return;
      writing = true;
      let retryDelay = 0;
      try {
        const value = localStore.get(key, fallback);
        await setDoc(stateDocument, {
          value: JSON.parse(JSON.stringify(codec ? codec.encode(value) : value)),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        if (active() && localStore.get(pendingKey, '') === pending) {
          localStore.set(pendingKey, '', '');
          setConfirmedAt(new Date().toISOString());
        }
      } catch (error) {
        console.warn('Sincronização pendente:', key, error);
        retryDelay = 5000;
      } finally {
        writing = false;
        if (active() && localStore.get(pendingKey, '')) schedule(retryDelay);
      }
    };

    const schedule = (delay = 450) => {
      clearTimeout(timer);
      timer = setTimeout(() => { void flush(); }, delay);
    };
    const stopChanges = localStore.subscribe(pendingKey, () => schedule());

    void enableFirebaseOfflinePersistence().then(() => {
      if (!active()) return;
      unsubscribe = onSnapshot(stateDocument, { includeMetadataChanges: true }, snapshot => {
        if (!active() || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        ready = true;
        setConfirmedAt(new Date().toISOString());
        if (localStore.get(pendingKey, '')) {
          schedule(0);
          return;
        }
        if (!snapshot.exists()) {
          markSyncPending(localStore, key);
          return;
        }
        const raw = snapshot.data().value as T | undefined;
        const remote = codec && raw !== undefined ? codec.decode(raw) : raw;
        if (remote !== undefined && JSON.stringify(remote) !== JSON.stringify(localStore.get(key, fallback))) {
          localStore.set(key, remote, fallback);
        }
      }, error => console.warn('Leitura do Firebase indisponível:', key, error));
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubscribe?.();
      stopChanges();
    };
  }, [uid, key, pendingKey, localStore, codec]);

  return [state, setState, { confirmedAt, hasPending }] as const;
}
