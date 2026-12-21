/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENABLE_FIREBASE?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface DesktopUpdate {
  phase: 'disabled' | 'idle' | 'checking' | 'available' | 'current' | 'downloading' | 'ready' | 'installing' | 'error';
  version?: string;
  percent?: number;
}

interface Window {
  farmagestorDesktop?: {
    updates?: Record<'status' | 'check' | 'download' | 'install', () => Promise<DesktopUpdate>>;
    platform: string;
    dailyWhatsApp?: import('./hooks/useDailyClosing').DailyWhatsApp;
    recipeFiles?: import('./lib/localRecipeFiles').DesktopRecipeFiles;
    scanner?: import('./lib/windowsScanner').WindowsScanner;
  };
}
