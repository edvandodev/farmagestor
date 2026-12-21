import React, { useRef, useEffect } from 'react';
import { useFocusManagement } from '../hooks/useFocusManagement';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  overlayClassName?: string;
}

/**
 * Modal wrapper melhorado que gerencia foco e previne interferência com inputs
 */
export function Modal({ 
  isOpen, 
  onClose, 
  children, 
  className = "bg-white rounded-lg shadow-xl w-full max-w-md",
  overlayClassName = "bg-black/60 backdrop-blur-sm"
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  
  useFocusManagement(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    // Focar a modal quando abrir
    if (modalRef.current) {
      modalRef.current.focus();
    }

    // Prevenir propagação de eventos além do modal
    const handleMouseDown = (event: MouseEvent) => {
      // Só fechar se clicar exatamente no overlay
      if (event.target === event.currentTarget) {
        onClose();
      }
    };

    const overlayElement = modalRef.current?.parentElement;
    if (overlayElement) {
      overlayElement.addEventListener('mousedown', handleMouseDown);
      return () => overlayElement.removeEventListener('mousedown', handleMouseDown);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className={`modal-enter fixed inset-0 z-50 flex items-center justify-center p-4 ${overlayClassName}`}
      role="presentation"
      onClick={(e) => {
        // Prevenir que cliques no modal fechem ele
        if (e.currentTarget === e.target) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        className={className}
      >
        {children}
      </div>
    </div>
  );
}
