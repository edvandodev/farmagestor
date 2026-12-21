import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Minus, Plus } from 'lucide-react';

export function PreviewButton({ label, onClick, disabled, children }: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-gray-700 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-transparent">
      {children}
    </button>
  );
}

export function ZoomControls({ zoom, onChange }: { zoom: number; onChange: (zoom: number) => void }) {
  return (
    <div role="group" aria-label="Zoom do documento" className="flex items-center gap-1">
      <PreviewButton label="Diminuir zoom" disabled={zoom <= 0.5} onClick={() => onChange(zoom - 0.25)}><Minus size={16} /></PreviewButton>
      <PreviewButton label="Restaurar zoom" onClick={() => onChange(1)}>
        <span className="min-w-9 text-xs font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
      </PreviewButton>
      <PreviewButton label="Aumentar zoom" disabled={zoom >= 3} onClick={() => onChange(zoom + 0.25)}><Plus size={16} /></PreviewButton>
    </div>
  );
}

export function usePreviewArea(ref: RefObject<HTMLDivElement | null>) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      setArea({ width, height });
    });
    observer.observe(element, { box: 'border-box' });
    return () => observer.disconnect();
  }, [ref]);
  return area;
}
