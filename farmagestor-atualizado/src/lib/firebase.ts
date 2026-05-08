import { initializeApp, getApp, getApps, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { enableIndexedDbPersistence, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredConfigValues = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.storageBucket,
  firebaseConfig.messagingSenderId,
  firebaseConfig.appId,
];

export const isFirebaseConfigured = requiredConfigValues.every(Boolean);
export const firebaseStoreId = import.meta.env.VITE_FIREBASE_STORE_ID || 'matriz';

export const firebaseApp: FirebaseApp | null = isFirebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const auth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;
export const db: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;
export const storage: FirebaseStorage | null = firebaseApp ? getStorage(firebaseApp) : null;

let authPromise: Promise<void> | null = null;
let persistencePromise: Promise<void> | null = null;

export function ensureFirebaseAuth(): Promise<void> {
  if (!auth) return Promise.resolve();
  if (auth.currentUser) return Promise.resolve();

  if (!authPromise) {
    authPromise = signInAnonymously(auth)
      .then(() => undefined)
      .catch((error) => {
        console.warn('Firebase Auth anônimo não está disponível. Verifique o provedor Anonymous no Firebase Console.', error);
      });
  }

  return authPromise;
}

export function enableFirebaseOfflinePersistence(): Promise<void> {
  if (!db) return Promise.resolve();

  if (!persistencePromise) {
    persistencePromise = enableIndexedDbPersistence(db)
      .then(() => undefined)
      .catch((error) => {
        // Isso pode falhar se houver múltiplas abas ou se o navegador bloquear IndexedDB.
        console.warn('Persistência offline do Firebase não pôde ser ativada. O app continuará funcionando online.', error);
      });
  }

  return persistencePromise;
}
