import { useEffect, useRef } from 'react';

/**
 * Hook que gerencia o foco quando modais abrem/fecham
 * Restaura o foco para o elemento ativo anterior quando o modal fecha
 */
export function useFocusManagement(isOpen: boolean) {
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      // Salvar elemento que tinha foco antes do modal abrir
      previousActiveElementRef.current = document.activeElement as HTMLElement;
      
      // Prevenir scroll quando modal está aberto
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.width = '100%';
      document.body.style.top = `-${scrollY}px`;
    } else {
      // Restaurar foco quando modal fecha
      if (previousActiveElementRef.current && previousActiveElementRef.current.focus) {
        // Usar setTimeout para garantir que o foco seja restaurado após render
        setTimeout(() => {
          previousActiveElementRef.current?.focus();
        }, 0);
      }
      
      // Restaurar scroll
      const scrollY = Math.abs(parseInt(document.body.style.top || '0'));
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.body.style.width = '';
      document.body.style.top = '';
      window.scrollTo(0, scrollY);
    }

    return () => {
      // Cleanup - restaurar estado ao desmontar
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.body.style.width = '';
      document.body.style.top = '';
    };
  }, [isOpen]);
}

/**
 * Hook que captura ESC para fechar modais
 */
export function useEscapeKey(callback: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog:modal')) {
        event.preventDefault();
        callback();
      }
    };

    document.addEventListener('keydown', handleEscape, { capture: true });
    return () => document.removeEventListener('keydown', handleEscape, { capture: true });
  }, [callback, enabled]);
}
