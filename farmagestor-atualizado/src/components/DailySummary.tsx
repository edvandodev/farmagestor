import { paymentLabel } from '../lib/paymentLabel';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ReceiptText, X } from 'lucide-react';
import { closingDay, closingTimeZone, summarizeDay } from '../lib/dailyClosing';
import { cn, formatCurrency } from '../lib/utils';
import type { useSystem } from '../hooks/useSystem';
import type { useDailyClosing } from '../hooks/useDailyClosing';

type SummaryProps = {
  system: ReturnType<typeof useSystem>;
  automation: ReturnType<typeof useDailyClosing>;
  onNavigate: (page: 'caixa' | 'contas') => void;
};

export default function DailySummary({ onOpen, ...props }: SummaryProps & { onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const dismiss = () => {
    trigger.current?.focus();
    setOpen(false);
  };

  return (
    <div ref={anchor} className="relative flex items-center"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.stopPropagation();
          dismiss();
        }
      }}>
      <button ref={trigger} type="button" title="Resumo do dia" aria-label="Resumo do dia" aria-expanded={open}
        aria-controls={open ? 'daily-summary-panel' : undefined}
        className={cn('rounded-xl p-2.5 transition-colors', open ? 'bg-brand-50 text-brand-700' : 'text-gray-500 hover:bg-gray-100')}
        onClick={() => {
          if (open) dismiss();
          else { onOpen(); setOpen(true); }
        }}>
        <ReceiptText size={20} />
      </button>
      {open && (
        <section id="daily-summary-panel" aria-labelledby="daily-summary-title"
          className="absolute right-0 top-full z-[80] mt-2 max-h-[min(78dvh,650px)] w-[440px] max-w-[calc(100vw-3rem)] overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-xl shadow-gray-200/60 sm:-right-12">
          <SummaryPanel {...props} closeButton={closeButton} onClose={dismiss} />
        </section>
      )}
    </div>
  );
}

function SummaryPanel({ system, automation, onNavigate, onClose, closeButton }: SummaryProps & {
  onClose: () => void;
  closeButton: RefObject<HTMLButtonElement | null>;
}) {
  const [now, setNow] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState('');
  const [view, setView] = useState<'movimento' | 'contas'>('movimento');
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = closingDay(now);
  const day = selectedDay || today;
  const closing = system.dailyClosings.find(item => item.id === day);
  const summary = closing?.summary ?? summarizeDay(day, now, system);
  const syncAt = closing ? closing.syncAt : system.dailySync.at;
  const pending = closing ? closing.pendingSync : system.dailySync.pending || !system.dailySync.ready;
  const attempt = automation.status?.attempts[day];
  let deliveryStatus: string | undefined;
  if (attempt?.status === 'accepted') deliveryStatus = 'WhatsApp aceito pela Meta';
  if (attempt?.status === 'failed') deliveryStatus = attempt.code ? 'WhatsApp recusado pela Meta' : 'WhatsApp sem conexão';
  if (attempt?.status === 'uncertain') deliveryStatus = 'WhatsApp sem confirmação';

  const movementRows = [
    ['Estornos', summary.refundsTotal], ['Saldo a prazo', summary.fiado],
    ['Repasse previsto', summary.fpExpected], ['Repasse recebido', summary.fpReceived],
  ] as const;
  const navigate = (page: 'caixa' | 'contas') => { onClose(); onNavigate(page); };

  return (
    <>
      <div className="flex items-start gap-3 border-b border-gray-100 p-4">
        <div className="rounded-xl bg-brand-50 p-2 text-brand-600"><ReceiptText size={18} /></div>
        <div className="min-w-0 flex-1">
          <h2 id="daily-summary-title" className="text-sm font-bold text-gray-900">Resumo do dia</h2>
          <p className="text-xs text-gray-500">{closing ? 'Fechamento das 19h' : day === today ? 'Movimento de hoje' : 'Movimento da data selecionada'}</p>
        </div>
        <button ref={closeButton} type="button" aria-label="Fechar resumo" onClick={onClose}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><X size={18} /></button>
      </div>
      <div className="space-y-3 px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-semibold" aria-label="Exibir no resumo">
            {(['movimento', 'contas'] as const).map(section => (
              <button key={section} type="button" aria-pressed={view === section} onClick={() => setView(section)}
                className={cn('rounded-lg px-2.5 py-1.5', view === section ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-600 hover:text-gray-900')}>
                {section === 'movimento' ? 'Movimento' : 'Contas a pagar'}
              </button>
            ))}
          </div>
          <input type="date" aria-label="Data do resumo" value={day} max={today}
            onChange={event => setSelectedDay(event.target.value <= today ? event.target.value : '')}
            className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 focus:border-brand-500 focus:outline-none" />
        </div>
        {view === 'movimento' ? (
          <>
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-brand-50 px-3 py-2.5 text-brand-800">
                <dt className="flex items-center gap-1.5 text-xs font-semibold"><ArrowUpRight size={14} /> Vendas</dt>
                <dd className="mt-0.5 break-words text-lg font-bold tabular-nums">{formatCurrency(summary.salesTotal)}</dd>
              </div>
              <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-gray-800">
                <dt className="flex items-center gap-1.5 text-xs font-semibold"><ArrowDownLeft size={14} /> Saídas do caixa</dt>
                <dd className="mt-0.5 break-words text-lg font-bold tabular-nums">{formatCurrency(summary.exits)}</dd>
              </div>
            </dl>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 py-1 text-xs">
              {movementRows.map(([label, value]) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-gray-600">{label}</dt><dd className="font-semibold tabular-nums">{formatCurrency(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-gray-100 pt-3">
              <h3 className="text-xs font-bold text-gray-800">Recebimentos por forma</h3>
              {summary.received.length ? (
                <dl className="mt-1.5 divide-y divide-gray-100 text-xs">
                  {summary.received.map(([method, value]) => (
                    <div key={method} className="flex justify-between gap-2 py-1.5"><dt className="text-gray-600">{paymentLabel(method)}</dt><dd className="font-semibold tabular-nums">{formatCurrency(value)}</dd></div>
                  ))}
                </dl>
              ) : <p className="mt-1.5 text-xs text-gray-500">Nenhum recebimento nesta data.</p>}
            </div>
          </>
        ) : (
          <div>
            <h3 className="text-xs font-bold text-gray-800">Vencidas e dos próximos 7 dias</h3>
            {summary.payablesDue.length ? (
              <ul className="mt-1.5 max-h-56 divide-y divide-gray-100 overflow-y-auto">
                {summary.payablesDue.map(account => (
                  <li className="flex items-center justify-between gap-3 py-2 text-xs" key={account.id}>
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-gray-800">{account.description}</p>
                      <p className={account.dueDate < day ? 'text-red-700' : 'text-gray-500'}>{account.dueDate.split('-').reverse().join('/')}</p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(account.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-xs text-gray-500">Nenhuma conta nesse período.</p>}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/70 px-4 py-3">
        <div className="text-[11px] leading-relaxed text-gray-600">
          <p>{syncAt ? `Sincronizado ${new Date(syncAt).toLocaleString('pt-BR', { timeZone: closingTimeZone, dateStyle: 'short', timeStyle: 'short' })}` : 'Sincronização sem confirmação'}</p>
          {pending && syncAt && <p className="text-amber-700">Há dados pendentes de sincronização</p>}
          {deliveryStatus && <p>{deliveryStatus}</p>}
        </div>
        <button type="button" onClick={() => navigate(view === 'movimento' ? 'caixa' : 'contas')}
          className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900">
          {view === 'movimento' ? 'Ir ao Caixa' : 'Ir a Contas'} <ArrowRight size={14} />
        </button>
      </div>
    </>
  );
}
