import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  db,
  enableFirebaseOfflinePersistence,
  ensureFirebaseAuth,
  firebaseStoreId,
  isFirebaseConfigured,
} from '../lib/firebase';

const WRITE_DEBOUNCE_MS = 450;

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function readFromLocalStorage<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeToLocalStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Não foi possível salvar ${key} no armazenamento local.`, error);
  }
}

function getStateDocument(key: string) {
  const cleanKey = key.replace(/^farmagestor_/, '');
  return doc(db!, 'stores', firebaseStoreId, 'appState', cleanKey);
}

export function usePersistentState<T>(key: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => readFromLocalStorage<T>(key, fallback));
  const stateRef = useRef(state);
  const lastPersistedValueRef = useRef(safeStringify(state));
  const firebaseReadyRef = useRef(!isFirebaseConfigured);

  useEffect(() => {
    stateRef.current = state;
    writeToLocalStorage(key, state);
  }, [key, state]);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const startSync = async () => {
      await enableFirebaseOfflinePersistence();
      await ensureFirebaseAuth();

      if (cancelled) return;

      const stateDocument = getStateDocument(key);

      unsubscribe = onSnapshot(
        stateDocument,
        async (snapshot) => {
          if (cancelled) return;

          if (!snapshot.exists()) {
            const currentState = stateRef.current;
            lastPersistedValueRef.current = safeStringify(currentState);
            firebaseReadyRef.current = true;
            try {
              await setDoc(
                stateDocument,
                {
                  value: currentState,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                { merge: true },
              );
            } catch (error) {
              console.warn(`Não foi possível criar o documento inicial ${key} no Firebase.`, error);
            }
            return;
          }

          const remoteValue = snapshot.data().value as T | undefined;
          const nextValue = remoteValue ?? fallback;
          const serialized = safeStringify(nextValue);
          lastPersistedValueRef.current = serialized;
          firebaseReadyRef.current = true;

          if (serialized !== safeStringify(stateRef.current)) {
            setState(nextValue);
          }
        },
        (error) => {
          console.warn(`Não foi possível sincronizar ${key} com o Firebase. Usando fallback local.`, error);
          firebaseReadyRef.current = true;
        },
      );
    };

    void startSync();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [key]);

  useEffect(() => {
    if (!db || !isFirebaseConfigured || !firebaseReadyRef.current) return;

    const serialized = safeStringify(state);
    if (serialized === lastPersistedValueRef.current) return;

    const stateDocument = getStateDocument(key);
    const timer = window.setTimeout(() => {
      setDoc(
        stateDocument,
        {
          value: state,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      )
        .then(() => {
          lastPersistedValueRef.current = serialized;
        })
        .catch((error) => {
          console.warn(`Não foi possível salvar ${key} no Firebase.`, error);
        });
    }, WRITE_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [key, state]);

  return [state, setState];
}
