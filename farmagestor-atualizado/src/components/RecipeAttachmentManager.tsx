import { createElement, useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FolderPlus, RefreshCw, ScanLine, Trash2, Upload } from 'lucide-react';
import { attachmentSizeLimit, imageFileTypes, makeAttachmentDraft, type AttachmentDraft } from '../lib/recipeAttachments';
import { scannerMessage, type WindowsScannerDevice } from '../lib/windowsScanner';
import { cn } from '../lib/utils';
import AttachmentDialog from './AttachmentDialog';
import { AttachmentPreview, AttachmentThumbnail } from './RecipeAttachmentPreview';

export default function RecipeAttachmentManager<Category extends string>({
  initialItems, recipeId, accountUid, onClose, onConfirm, defaultCategory, categories, recipeCategory,
  payableDescription, signedStatement = false,
}: {
  initialItems: AttachmentDraft<Category>[];
  recipeId: string;
  accountUid: string;
  onClose: () => void;
  onConfirm: (items: AttachmentDraft<Category>[]) => void | Promise<void>;
  defaultCategory: Category;
  categories?: readonly Category[];
  recipeCategory?: Category;
  payableDescription?: string;
  signedStatement?: boolean;
}) {
  const scanner = window.farmagestorDesktop?.scanner;
  const [items, setItems] = useState(initialItems);
  const [selectedId, setSelectedId] = useState(initialItems[0]?.id);
  const [scanners, setScanners] = useState<WindowsScannerDevice[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [listing, setListing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [scannerNote, setScannerNote] = useState('');
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const scannerPanelId = useId();
  const scanActive = useRef(false);
  const scanNumber = useRef(0);
  const selected = items.find(item => item.id === selectedId) ?? items[0];

  useEffect(() => () => {
    if (scanActive.current) void scanner?.cancel().catch(() => undefined);
  }, [scanner]);

  const addFiles = async (files: File[], scanned = false) => {
    if (!files.length) return;
    setReading(true);
    const accepted: AttachmentDraft<Category>[] = [];
    const errors: string[] = [];
    try {
      for (const file of files) {
        const category = recipeCategory && (scanned || ![...items, ...accepted].some(item => item.category === recipeCategory))
          ? recipeCategory : defaultCategory;
        try {
          accepted.push(await makeAttachmentDraft(file, category, scanned ? 'image' : undefined));
        } catch (error) {
          errors.push(`${file.name}: ${error instanceof Error ? error.message : 'Não foi possível ler o arquivo.'}`);
        }
      }
      if (accepted.length) {
        setItems(current => [...current, ...accepted]);
        setSelectedId(accepted[accepted.length - 1].id);
      }
      setFileErrors(errors);
    } finally {
      setReading(false);
    }
  };

  const listScanners = async (startCapture = false) => {
    setShowScanner(true);
    if (!scanner) {
      setScannerNote(scannerMessage.unavailable);
      return;
    }
    setListing(true);
    setScannerNote('');
    try {
      const result = await scanner.list();
      if (result.status !== 'ok') {
        setScanners([]);
        setScannerNote(scannerMessage[result.status]);
        return;
      }
      setScanners(result.scanners);
      setDeviceId(current => result.scanners.some(device => device.id === current) ? current : result.scanners[0]?.id || '');
      if (startCapture && result.scanners.length === 1) {
        void capturePage(result.scanners[0].id);
      }
    } catch {
      setScanners([]);
      setScannerNote(scannerMessage['driver-error']);
    } finally {
      setListing(false);
    }
  };

  const capturePage = async (scannerId = deviceId) => {
    if (!scanner || !scannerId || scanActive.current) return;
    scanActive.current = true;
    setCapturing(true);
    setScannerNote('');
    try {
      const result = await scanner.capture(scannerId);
      if (result.status !== 'ok') {
        setScannerNote(scannerMessage[result.status]);
        return;
      }
      const bytes = Uint8Array.from(atob(result.jpegBase64), char => char.charCodeAt(0));
      const name = `${signedStatement ? 'Extrato assinado' : 'Digitalização'} ${++scanNumber.current}.jpg`;
      await addFiles([new File([bytes], name, { type: 'image/jpeg' })], true);
    } catch {
      setScannerNote(scannerMessage['driver-error']);
    } finally {
      scanActive.current = false;
      setCapturing(false);
    }
  };

  const cancelScan = async () => {
    try {
      await scanner?.cancel();
    } catch {
      setScannerNote(scannerMessage['driver-error']);
    }
  };

  useEffect(() => {
    if (!signedStatement) return;
    const timer = window.setTimeout(() => { void listScanners(true); }, 0);
    return () => window.clearTimeout(timer);
  }, [signedStatement]);

  const busy = capturing || listing || reading || saving;
  const confirm = async () => {
    setSaveError('');
    setSaving(true);
    try {
      await onConfirm(items);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Não foi possível salvar os anexos.');
    } finally {
      setSaving(false);
    }
  };
  const requestClose = () => {
    if (capturing) void cancelScan();
    else if (!busy) onClose();
  };

  const removeItem = (id: string) => {
    const index = items.findIndex(item => item.id === id);
    const remaining = items.filter(item => item.id !== id);
    setItems(remaining);
    if (selected?.id === id) setSelectedId(remaining[Math.min(index, remaining.length - 1)]?.id);
  };

  return (
    <AttachmentDialog title={signedStatement ? 'Scanear extrato' : 'Gerenciar anexos'} wide onClose={requestClose}>
      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-4 sm:p-6 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
        <div className="h-[clamp(16rem,48dvh,30rem)] min-w-0 lg:h-full">
          {createElement(AttachmentPreview, { key: selected?.id ?? 'empty', item: selected, recipeId, accountUid, payableDescription })}
        </div>
        <section aria-label="Lista de documentos" className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto lg:px-1">
          <h3 className="flex min-h-8 items-center text-sm font-bold text-gray-900">Documentos</h3>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-secondary px-2 text-sm disabled:opacity-50" aria-expanded={showScanner} aria-controls={scannerPanelId} onClick={() => {
              if (showScanner) setShowScanner(false);
              else void listScanners();
            }} disabled={busy}><ScanLine size={17} className="shrink-0 text-brand-600" /> Digitalizar</button>
            <button type="button" className="btn-secondary px-2 text-sm disabled:opacity-50" onClick={() => fileInput.current?.click()} disabled={busy}><FolderPlus size={17} className="shrink-0 text-brand-600" /> Adicionar arquivos</button>
            <input ref={fileInput} aria-label="Adicionar imagens e PDFs" type="file" accept={`${imageFileTypes},application/pdf,.pdf`} multiple hidden onChange={(event: ChangeEvent<HTMLInputElement>) => {
              const files = Array.from<File>(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
              void addFiles(files);
            }} />
          </div>
          {showScanner && (
            <div id={scannerPanelId} className="rounded-2xl border border-brand-100 bg-brand-50/40 px-3 py-3">
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-36 flex-1 text-xs font-semibold text-gray-700">
                  Scanner
                  <select className="input-field mt-1" value={deviceId} disabled={busy || !scanners.length} onChange={event => setDeviceId(event.target.value)}>
                    {!scanners.length && <option value="">{listing ? 'Procurando scanners…' : 'Nenhum scanner disponível'}</option>}
                    {scanners.map(device => <option key={device.id} value={device.id}>{device.name}</option>)}
                  </select>
                </label>
                <button type="button" className="btn-secondary px-2.5 text-xs disabled:opacity-50" disabled={!scanner || busy} onClick={() => void listScanners()}><RefreshCw size={15} /> Atualizar</button>
                {capturing
                  ? <button type="button" className="btn-secondary" onClick={() => void cancelScan()}>Cancelar digitalização</button>
                  : <button type="button" className="btn-primary px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50" disabled={busy || !deviceId || !scanners.length} onClick={() => void capturePage()}>Capturar página</button>}
              </div>
              <p role="status" className="mt-2 text-xs font-medium text-gray-600">
                {scannerNote || (listing ? 'Procurando scanners…' : capturing ? 'Digitalizando página…' : 'Coloque uma página no scanner e use Capturar página.')}
              </p>
            </div>
          )}
            {fileErrors.length > 0 && <ul role="alert" className="space-y-1 rounded-xl bg-red-50 p-3 text-xs text-red-700">{fileErrors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
            <ul className="space-y-2">
              {items.map(item => (
                <li key={item.id} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(9.25rem,10rem)_auto]', selected?.id === item.id ? 'border-brand-200 bg-brand-50' : 'border-gray-200 bg-white')}>
                  <button type="button" aria-pressed={selected?.id === item.id} title={item.name} onClick={() => setSelectedId(item.id)} className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 rounded-lg text-left">
                    <AttachmentThumbnail item={item} />
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-gray-800">{item.name}</span><span className="text-xs text-gray-500">{item.size ? `${Math.ceil(item.size / 1024)} KB` : 'Anexo salvo'}</span></span>
                  </button>
                  {categories && <select aria-label={`Categoria de ${item.name}`} value={item.category} disabled={busy} onChange={event => {
                    const category = categories.find(option => option === event.target.value);
                    if (category !== undefined) setItems(current => current.map(candidate => candidate.id === item.id ? { ...candidate, category } : candidate));
                  }} className="input-field col-start-1 row-start-2 min-h-9 px-2 py-1.5 text-xs sm:col-start-2 sm:row-start-1">
                    {categories.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>}
                  <button type="button" disabled={busy} aria-label={`Remover ${item.name}`} title={`Remover ${item.name}`} onClick={() => removeItem(item.id)} className="col-start-2 row-start-1 shrink-0 rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600 sm:col-start-3"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          <div
            className={cn('flex shrink-0 flex-col items-center gap-1.5 rounded-xl border-2 border-dashed bg-gray-50/70 px-3 py-4 text-center', dragging ? 'border-brand-500 bg-brand-50' : 'border-gray-200')}
            onDragOver={event => { event.preventDefault(); setDragging(!busy); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); if (!busy) void addFiles(Array.from<File>(event.dataTransfer.files)); }}
          >
            <Upload aria-hidden="true" size={19} className="text-brand-600" />
            <p className="text-sm font-semibold text-gray-700">Arraste imagens ou PDFs</p>
            <p className="text-xs text-gray-600">Menos de {attachmentSizeLimit / (1024 * 1024)} MB por arquivo</p>
          </div>
        </section>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-white px-4 py-3 sm:gap-3 sm:px-6 sm:py-4">
        {saveError && <p role="alert" className="w-full text-sm font-medium text-red-700">{saveError}</p>}
        <span aria-live="polite" className="text-sm font-medium text-gray-600">{items.length} {items.length === 1 ? 'documento' : 'documentos'}</span>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn-secondary px-3 text-sm disabled:opacity-50" onClick={onClose} disabled={busy}>Voltar</button>
          <button type="button" className="btn-primary px-3 text-sm disabled:opacity-50" onClick={() => void confirm()} disabled={busy || (signedStatement && !items.length)}>
            {saving ? 'Salvando…' : signedStatement ? 'Salvar extrato' : 'Confirmar anexos'}
          </button>
        </div>
      </footer>
    </AttachmentDialog>
  );
}
