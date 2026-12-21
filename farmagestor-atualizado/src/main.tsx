import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/AppErrorBoundary';
import { ToastProvider } from './components/ToastProvider.tsx';
import './index.css';

if (import.meta.env.PROD && location.protocol === 'https:' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./offline-worker.js').catch(error => {
    console.warn('Não foi possível preparar a abertura sem internet.', error);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <ToastProvider>
        <App />
      </ToastProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
