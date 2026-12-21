import { createElement, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileImage, FileText } from 'lucide-react';
import { readLocalRecipeAttachment, readRecipeAttachment } from '../lib/fileStorage';
import { recipeAttachments, type AttachmentDraft } from '../lib/recipeAttachments';
import type { Recipe, RecipeAttachment } from '../types';
import AttachmentDialog from './AttachmentDialog';
import { usePreviewArea, ZoomControls } from './AttachmentPreviewControls';

const PdfAttachmentPreview = lazy(() => import('./PdfAttachmentPreview'));

function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function AttachmentThumbnail({ item }: { item: AttachmentDraft<string> }) {
  const image = item.contentType.startsWith('image/');
  return (
    <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${image ? 'bg-brand-100/65 text-brand-700' : 'bg-red-50 text-red-600'}`}>
      {image ? <FileImage size={17} /> : <FileText size={17} />}
    </span>
  );
}

function ImageAttachmentPreview({ url, name }: { url: string; name: string }) {
  const surface = useRef<HTMLDivElement>(null);
  const { width, height } = usePreviewArea(surface);
  const [zoom, setZoom] = useState(1);
  const [image, setImage] = useState({ width: 0, height: 0 });
  const [error, setError] = useState(false);
  const fit = image.width && width > 48 && height > 48
    ? Math.min(1, (width - 48) / image.width, (height - 48) / image.height)
    : 0;
  return (
    <>
      <div ref={surface} className="flex-1 overflow-auto bg-gray-100">
        {error
          ? <p role="alert" className="grid min-h-full place-items-center p-4 text-center text-sm text-red-700">Não foi possível visualizar esta imagem.</p>
          : <div className="grid min-h-full w-max min-w-full place-items-center p-4">
              <img src={url} alt={name} referrerPolicy="no-referrer" onError={() => setError(true)} onLoad={event => {
                setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight });
              }} style={{ width: image.width * fit * zoom, height: image.height * fit * zoom }} className="max-w-none object-contain shadow-sm" />
            </div>}
      </div>
      <div className="flex shrink-0 justify-center border-t border-gray-200 bg-white px-2 py-2">
        <ZoomControls zoom={zoom} onChange={setZoom} />
      </div>
    </>
  );
}

function safeLegacyUrl(value: string) {
  if (/^data:(?:application\/pdf|image\/(?:jpeg|png|webp|gif|bmp));base64,/i.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.href;
  } catch { /* Invalid legacy links are shown as unavailable. */ }
  return undefined;
}

export function AttachmentPreview({ item, recipeId, accountUid, clientId, clientName, payableDescription }: {
  item?: AttachmentDraft<string>;
  recipeId: string;
  accountUid: string;
  clientId?: string;
  clientName?: string;
  payableDescription?: string;
}) {
  const file = item && 'file' in item ? item.file : undefined;
  const storagePath = item && 'storagePath' in item ? item.storagePath : undefined;
  const localLocation = item && 'localLocation' in item ? item.localLocation : undefined;
  const attachmentId = item?.id;
  const legacyUrl = item && 'legacyUrl' in item ? safeLegacyUrl(item.legacyUrl) : undefined;
  const contentType = item?.contentType;
  const name = item?.name;
  const [remoteFile, setRemoteFile] = useState<Blob>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(storagePath || localLocation));
  const localFile = useMemo(() => file && file.type !== contentType ? file.slice(0, file.size, contentType) : file, [file, contentType]);

  useEffect(() => {
    if (!attachmentId || (!storagePath && !localLocation)) return;
    let active = true;
    const details = contentType && name ? { name, contentType } : undefined;
    const read = localLocation
      ? readLocalRecipeAttachment(localLocation, attachmentId, recipeId, accountUid, !details ? undefined
        : payableDescription !== undefined ? { ...details, kind: 'conta', payableId: recipeId, description: payableDescription }
        : clientId ? { ...details, clientId, clientName: clientName || 'Cliente' } : undefined)
      : readRecipeAttachment(storagePath, recipeId, accountUid);
    read.then(result => {
      if (active) setRemoteFile(result);
    }).catch(error => {
      if (active) setError(localLocation && error instanceof Error
        ? error.message
        : 'Não foi possível abrir este anexo. Confira a conexão e o acesso ao arquivo.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [storagePath, localLocation, attachmentId, recipeId, accountUid, clientId, clientName, contentType, name, payableDescription]);

  const url = useObjectUrl(localFile || remoteFile) || legacyUrl;
  const isPdf = (remoteFile?.type || contentType) === 'application/pdf';
  return (
    <section aria-label="Prévia do documento" className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex min-h-8 shrink-0 items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-gray-900">Prévia do documento</h3>
        {url && item && (
          <a href={url} download={item.name} target={legacyUrl?.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer" aria-label="Baixar arquivo" referrerPolicy="no-referrer" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700">
            <Download size={15} /> Baixar
          </a>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
        {url && item ? (
          isPdf
            ? <Suspense fallback={<p role="status" className="m-auto p-4 text-sm text-gray-500">Carregando PDF…</p>}><PdfAttachmentPreview url={url} name={item.name} /></Suspense>
            : <ImageAttachmentPreview url={url} name={item.name} />
        ) : !item ? (
          <div className="m-auto space-y-2 p-4 text-center">
            <FileText aria-hidden="true" size={28} className="mx-auto text-brand-500" />
            <p className="text-sm font-semibold text-gray-700">Nenhum documento selecionado</p>
            <p className="text-xs text-gray-600">Use Adicionar arquivos ou Digitalizar para começar.</p>
          </div>
        ) : error ? <p role="alert" className="m-auto p-4 text-center text-sm font-medium text-red-700">{error}</p>
          : <p role="status" className="m-auto p-4 text-center text-sm text-gray-500">{loading ? 'Carregando anexo…' : 'Prévia indisponível para este arquivo.'}</p>}
      </div>
    </section>
  );
}

export function RecipeAttachmentLinks({ recipe, accountUid }: { recipe: Recipe; accountUid: string }) {
  const [selected, setSelected] = useState<RecipeAttachment>();
  const attachments = recipeAttachments(recipe);
  if (attachments.length === 0) return <span className="text-xs text-gray-500">Sem documentos</span>;

  return (
    <div className="space-y-1">
      {attachments.map(item => (
        <button type="button" key={item.id} title={item.name} aria-label={`Abrir ${item.name}, categoria ${item.category}`} onClick={() => setSelected(item)} className="flex max-w-full items-center gap-1.5 rounded text-left text-xs font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
          <FileText size={14} className="shrink-0" />
          <span className="min-w-0 truncate">{item.category} · {item.name}</span>
        </button>
      ))}
      {selected && (
        <AttachmentDialog title={selected.name} onClose={() => setSelected(undefined)}>
          <div className="min-h-0 flex-1 p-4">
            {createElement(AttachmentPreview, { key: selected.id, item: selected, recipeId: recipe.id, accountUid, clientId: recipe.clientId || recipe.customerId, clientName: recipe.clientName })}
          </div>
        </AttachmentDialog>
      )}
    </div>
  );
}
