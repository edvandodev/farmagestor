import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getDocument, PDFWorker, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline';
import { PreviewButton, usePreviewArea, ZoomControls } from './AttachmentPreviewControls';

const resourceBase = import.meta.env.DEV ? './node_modules/pdfjs-dist/' : './pdfjs/';

export default function PdfAttachmentPreview({ url, name }: { url: string; name: string }) {
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = usePreviewArea(surface);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let port: Worker | undefined;
    let worker: PDFWorker | undefined;
    let loading: ReturnType<typeof getDocument> | undefined;

    async function open() {
      const response = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('PDF indisponível');
      const data = await response.arrayBuffer();
      if (controller.signal.aborted) return;
      port = new PdfWorker();
      worker = PDFWorker.create({ port });
      const assets = new URL(resourceBase, document.baseURI);
      loading = getDocument({
        data, worker, enableXfa: false, useWorkerFetch: false,
        cMapUrl: new URL('cmaps/', assets).href,
        standardFontDataUrl: new URL('standard_fonts/', assets).href,
        wasmUrl: new URL('wasm/', assets).href,
        iccUrl: new URL('iccs/', assets).href,
      });
      const documentPdf = await loading.promise;
      if (!controller.signal.aborted) setPdf(documentPdf);
    }

    void open().catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível abrir o PDF na prévia. Use Baixar arquivo para abrir o documento.');
    });
    return () => {
      controller.abort();
      const closeWorker = () => { worker?.destroy(); port?.terminate(); };
      if (loading) void loading.destroy().catch(() => {}).finally(closeWorker);
      else closeWorker();
    };
  }, [url]);

  useEffect(() => {
    if (!pdf || !canvas.current || width <= 48 || height <= 48) return;
    const element = canvas.current;
    let active = true;
    let rendering: RenderTask | undefined;
    setReady(false);
    setError('');

    async function render() {
      const page = await pdf.getPage(pageNumber);
      if (!active) return;
      const baseline = page.getViewport({ scale: 1 });
      const fit = Math.min((width - 48) / baseline.width, (height - 48) / baseline.height);
      const viewport = page.getViewport({ scale: fit * zoom });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(viewport.width, viewport.height));
      element.width = Math.max(1, Math.floor(viewport.width * pixelRatio));
      element.height = Math.max(1, Math.floor(viewport.height * pixelRatio));
      element.style.width = `${viewport.width}px`;
      element.style.height = `${viewport.height}px`;
      rendering = page.render({ canvas: element, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
      await rendering.promise;
      if (active) setReady(true);
    }

    void render().catch(() => {
      if (active) setError('Não foi possível visualizar esta página do PDF.');
    });
    return () => { active = false; rendering?.cancel(); };
  }, [pdf, pageNumber, zoom, width, height]);

  return (
    <>
      <div ref={surface} aria-busy={!ready && !error} className="relative min-h-0 flex-1 overflow-auto bg-gray-100">
        <div className="grid min-h-full w-max min-w-full place-items-center p-4">
          <canvas ref={canvas} role="img" aria-label={`${name}, página ${pageNumber} de ${pdf?.numPages || 1}`} className={`bg-white shadow-sm ${ready && !error ? '' : 'invisible'}`} />
        </div>
        {error
          ? <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-red-700">{error}</p>
          : !ready && <p role="status" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-gray-500">{pdf ? 'Carregando página…' : 'Carregando PDF…'}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-gray-200 bg-white px-2 py-2">
        <div role="group" aria-label="Páginas do PDF" className="flex items-center gap-1 border-r border-gray-200 pr-3">
          <PreviewButton label="Página anterior" disabled={pageNumber <= 1} onClick={() => setPageNumber(pageNumber - 1)}><ChevronLeft size={17} /></PreviewButton>
          <span aria-live="polite" className="min-w-12 text-center text-xs font-semibold tabular-nums text-gray-700">{pdf ? `${pageNumber} / ${pdf.numPages}` : '– / –'}</span>
          <PreviewButton label="Próxima página" disabled={!pdf || pageNumber >= pdf.numPages} onClick={() => setPageNumber(pageNumber + 1)}><ChevronRight size={17} /></PreviewButton>
        </div>
        <ZoomControls zoom={zoom} onChange={setZoom} />
      </div>
    </>
  );
}
