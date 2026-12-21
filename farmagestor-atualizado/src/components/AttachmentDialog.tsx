import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function AttachmentDialog({ title, wide, onClose, children }: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => event.stopPropagation()}
      className={`fixed inset-0 m-auto h-[min(94dvh,920px)] w-[calc(100%_-_1rem)] overflow-hidden rounded-3xl bg-white p-0 shadow-2xl backdrop:bg-black/60 sm:w-[calc(100%_-_2rem)] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-brand-600 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-brand-600 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}
    >
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-100 px-6 py-4">
          <h2 id={titleId} className="truncate text-lg font-bold text-gray-900">{title}</h2>
          <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-xl p-2 text-gray-500 hover:bg-gray-50"><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
