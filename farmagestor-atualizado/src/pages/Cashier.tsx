import { paymentLabel } from '../lib/paymentLabel';
import { localDate } from '../lib/stock';
import React, { useMemo, useState } from 'react';
import { 
  Plus, 
  Minus, 
  ArrowUpRight, 
  ArrowDownRight, 
  Filter, 
  Download,
  Info,
  History,
  Banknote
} from 'lucide-react';
import { cn, formatCurrency } from '../lib/utils';
import { CashMovement, Sale } from '../types';
import SaleRefundDialog from '../components/SaleRefundDialog';
import { matchesSaleReference, saleReference } from '../lib/saleReference';
import MoneyInput from '../components/MoneyInput';
import { useFocusManagement, useEscapeKey } from '../hooks/useFocusManagement';
import { pendingFiadoTotal } from '../lib/cashflow';

const saleReferenceLabel = (sale: Sale) => `Venda #${saleReference(sale)}`;

export default function Cashier({ system }: { system: any }) {
  const { movements = [], sales = [], customers = [], customerPayments = [], cashRegister, addCashMovement, products, refundSale } = system;
  const [refundLookupOpen, setRefundLookupOpen] = useState(false);
  const [refundQuery, setRefundQuery] = useState('');
  const [refundSaleId, setRefundSaleId] = useState<string | null>(null);
  const refundDraft = sales.find((sale: Sale) => sale.id === refundSaleId);
  const refundMatches = refundLookupOpen ? sales.filter((sale: Sale) => matchesSaleReference(sale, refundQuery)) : [];
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'entrada' | 'saída'>('entrada');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filters, setFilters] = useState({ startDate: '', endDate: '', origin: '', paymentMethod: '', customer: '' });
  const [draftFilters, setDraftFilters] = useState(filters);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const historyRows = useMemo(() => {
    const linkedMovementIds = new Set<string>();
    const rows: any[] = [];
    const sortedMovements = [...movements].sort((a: CashMovement, b: CashMovement) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const technicalIds = [...sales, ...sortedMovements, ...customerPayments, ...customers].map((item: any) => item.id).filter(Boolean).sort((a: string, b: string) => b.length - a.length);
    const cleanDescription = (value: string) => technicalIds.reduce((text, id) => text.replaceAll(id, '').trim(), value)
      .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '').replace(/\s{2,}/g, ' ').replace(/\s([,.;])/g, '$1').trim();
    for (const sale of sales) {
      let backingMovement = sortedMovements.find((move: CashMovement) => move.origin === 'venda' && move.referenceId === sale.id
        && !(sale.paymentMethod === 'Farmácia Popular' && move.description.startsWith('Complemento do cliente')));
      if (!backingMovement && !sale.refunds?.length) {
        backingMovement = sortedMovements.find((move: CashMovement) => {
          if (move.origin !== 'venda' || move.referenceId || linkedMovementIds.has(move.id) || move.paymentMethod !== sale.paymentMethod) return false;
          const expectedAmount = sale.paymentMethod === 'Fiado' ? Number(sale.amountPaidNow ?? 0) : Number(sale.total) - Number(sale.change || 0);
          return Math.abs(Number(move.amount) - expectedAmount) < 0.02 && Math.abs(new Date(move.date).getTime() - new Date(sale.date).getTime()) < 60000;
        });
      }
      if (backingMovement && sale.paymentMethod !== 'Fiado') linkedMovementIds.add(backingMovement.id);
      const customer = customers.find((item: any) => item.id === sale.customerId);
      const isCredit = sale.paymentMethod === 'Fiado';
      const isFP = sale.paymentMethod === 'Farmácia Popular';
      const cashImpact = isFP || isCredit ? 0
        : backingMovement ? (backingMovement.type === 'entrada' ? Number(backingMovement.amount) : -Number(backingMovement.amount))
          : Number(sale.total);
      rows.push({ id: `sale-${sale.id}`, date: sale.date, description: sale.status === 'cancelado' ? 'Venda cancelada' : sale.status === 'estorno_parcial' ? 'Venda com estorno parcial' : isCredit ? 'Venda a prazo' : 'Venda à vista',
        origin: 'venda', paymentMethod: paymentLabel(sale.paymentMethod), operationValue: Number(sale.total || 0), cashImpact,
        customer: customer?.name || sale.customerName || sale.clientName || sale.farmaciaPopular?.clientName || 'Cliente não informado', detail: '', referenceLabel: saleReferenceLabel(sale), type: 'entrada',
        canceled: sale.status === 'cancelado' || sale.status === 'estorno_parcial', isSale: true,
        saleId: sale.id, canRefund: sale.status !== 'cancelado' && !isFP });
    }
    for (const move of sortedMovements) {
      if (linkedMovementIds.has(move.id)) continue;
      const payment = move.origin === 'pagamento_cliente' ? customerPayments.find((item: any) => item.id === move.referenceId) : undefined;
      const affectedIds = payment?.affectedSales?.map((item: any) => item.saleId).filter(Boolean)
        || (['farmacia_popular', 'venda'].includes(move.origin) && move.referenceId ? [move.referenceId] : []);
      const associatedSales = move.origin === 'estorno'
        ? sales.filter((sale: Sale) => sale.refunds?.some(refund => refund.id === move.referenceId))
        : affectedIds.map((id: string) => sales.find((sale: Sale) => sale.id === id)).filter(Boolean);
      const associatedSale = associatedSales[0];
      const describedCustomer = move.origin === 'pagamento_cliente' ? move.description.split(/[—:]/).pop()?.trim() : '';
      const customerName = payment?.clientName || customers.find((item: any) => item.id === associatedSale?.customerId)?.name || associatedSale?.customerName || associatedSale?.clientName || (describedCustomer && /\s/.test(describedCustomer) && !technicalIds.includes(describedCustomer) ? cleanDescription(describedCustomer) : '') || 'Cliente não informado';
      const friendlyReferences = associatedSales.map((sale: any) => saleReferenceLabel(sale));
      const referenceLabel = friendlyReferences.length ? friendlyReferences.join(', ') : 'Venda sem referência';
      const isDebtReceipt = move.origin === 'pagamento_cliente';
      const description = isDebtReceipt ? 'Recebimento de dívida' : move.origin === 'venda' && move.paymentMethod === 'Fiado' ? 'Entrada da venda a prazo' : cleanDescription(paymentLabel(move.description)) || 'Movimentação';
      rows.push({ id: move.id, date: move.date,
        description: move.origin === 'estorno' ? 'Estorno de venda' : description,
        origin: move.origin, paymentMethod: paymentLabel(move.paymentMethod), operationValue: Number(move.amount || 0),
        cashImpact: move.origin === 'farmacia_popular' && !move.description.toLowerCase().includes('recebido') ? 0 : (move.type === 'entrada' ? Number(move.amount) : -Number(move.amount)),
        customer: isDebtReceipt || associatedSale || move.origin === 'farmacia_popular' ? customerName : '',
        detail: isDebtReceipt || move.origin === 'estorno' || (move.origin === 'venda' && move.paymentMethod === 'Fiado') ? referenceLabel : '',
        referenceLabel, type: move.type,
        canceled: /estorno|cancelad/i.test(move.description), isSale: false });
    }
    return rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [movements, sales, customers, customerPayments]);

  const filteredRows = useMemo(() => historyRows.filter((row) => {
    const date = localDate(new Date(row.date));
    const customerMatches = !filters.customer || row.customer.toLocaleLowerCase('pt-BR').includes(filters.customer.toLocaleLowerCase('pt-BR'));
    return (!filters.startDate || date >= filters.startDate) && (!filters.endDate || date <= filters.endDate)
      && (!filters.origin || row.origin === filters.origin) && (!filters.paymentMethod || row.paymentMethod === filters.paymentMethod) && customerMatches;
  }), [historyRows, filters]);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const filteredOperationTotal = filteredRows.reduce((sum, row) => sum + row.operationValue, 0);
  const filteredCashImpact = filteredRows.reduce((sum, row) => sum + row.cashImpact, 0);

  const exportRows = () => {
    const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const headers = ['Data e hora', 'Descrição', 'Cliente', 'Refer—ncia', 'Origem', 'Forma de pagamento', 'Valor da operação (R$)', 'Impacto no caixa (R$)', 'Impactou o caixa?'];
    const lines = [headers, ...filteredRows.map((row) => [new Date(row.date).toLocaleString('pt-BR'), row.description, row.customer, row.detail || row.referenceLabel, row.origin.replaceAll('_', ' '), row.paymentMethod, row.operationValue.toFixed(2).replace('.', ','), row.cashImpact.toFixed(2).replace('.', ','), row.cashImpact === 0 ? 'Não' : 'Sim'])]
      .map((line) => line.map(escapeCsv).join(';')).join('\r\n');
    const blob = new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `fluxo-de-caixa-${today}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  // Focus management para modais
  useFocusManagement(isModalOpen);
  useEscapeKey(() => setIsModalOpen(false), isModalOpen);
  useFocusManagement(refundLookupOpen);
  useEscapeKey(() => setRefundLookupOpen(false), refundLookupOpen);

  const today = localDate();
  const movementsToday = movements.filter((m: CashMovement) => localDate(new Date(m.date)) === today);
  
  // Real entries are those that affected the cash register balance
  // farmacia_popular origin only affects balance when received
  const entriesToday = movementsToday
    .filter((m: any) => m.type === 'entrada' && (m.origin !== 'farmacia_popular' || m.description.includes('Recebido')))
    .reduce((acc: number, m: any) => acc + m.amount, 0);
  
  const exitsToday = movementsToday
    .filter((m: any) => m.type === 'saída' && (m.origin !== 'farmacia_popular' || m.description.toLowerCase().includes('estorno'))) 
    .reduce((acc: number, m: any) => acc + m.amount, 0);

  const pendingFiado = pendingFiadoTotal(sales);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = Number(formData.get('amount'));
    const description = formData.get('description') as string;
    const method = formData.get('method') as any;

    addCashMovement(modalType, description, amount, method);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Fluxo de Caixa</h2>
          <p className="text-sm text-gray-500">Controle financeiro e movimentações do dia</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => { setRefundQuery(''); setRefundLookupOpen(true); }}>Estornar venda</button>
          <button 
            onClick={() => { setModalType('entrada'); setIsModalOpen(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-green-50 text-green-700 rounded-lg font-bold hover:bg-green-100 transition-colors border border-green-200"
          >
            <Plus size={18} /> Entrada
          </button>
          <button 
            onClick={() => { setModalType('saída'); setIsModalOpen(true); }}
             className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 rounded-lg font-bold hover:bg-red-100 transition-colors border border-red-200"
          >
            <Minus size={18} /> Saída
          </button>
        </div>
      </div>

      {/* Financial Health Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="card p-6 bg-brand-600 text-white border-0 shadow-lg shadow-brand-500/30">
          <div className="flex items-center justify-between mb-2">
            <p className="text-white/80 font-medium">Saldo em Caixa</p>
            <div className="p-2 bg-white/20 rounded-lg">
              <Banknote size={20} />
            </div>
          </div>
          <h3 className="text-3xl font-bold">{formatCurrency(cashRegister.currentBalance || 0)}</h3>
        </div>

        <div className="card p-6 bg-amber-700 text-white border-0 shadow-lg shadow-amber-700/25">
          <div className="flex items-center justify-between mb-2">
            <p className="text-white/90 font-medium">Saldo a prazo</p>
            <div className="p-2 bg-white/20 rounded-lg">
              <History size={20} />
            </div>
          </div>
          <h3 className="text-3xl font-bold">{formatCurrency(pendingFiado)}</h3>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-gray-500 font-medium">Entradas Hoje</p>
              <h3 className="text-2xl font-bold text-green-600">{formatCurrency(entriesToday)}</h3>
            </div>
            <div className="p-3 bg-green-50 text-green-600 rounded-xl">
              <ArrowUpRight size={24} />
            </div>
          </div>
          <p className="text-[10px] text-gray-400 mt-2 uppercase font-black">Dinheiro + Pix + Cartão</p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-gray-500 font-medium">Saídas Hoje</p>
              <h3 className="text-2xl font-bold text-red-600">{formatCurrency(exitsToday)}</h3>
            </div>
            <div className="p-3 bg-red-50 text-red-600 rounded-xl">
              <ArrowDownRight size={24} />
            </div>
          </div>
           <p className="text-[10px] text-gray-400 mt-2 uppercase font-black">Sangrias + Pagamentos</p>
        </div>
      </div>

      {/* History Table */}
      <div className="card">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/30">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <History size={20} className="text-gray-400" />
            Histórico de Movimentações
          </h3>
          <div className="flex gap-2">
            <button onClick={() => { setDraftFilters(filters); setIsFilterOpen((open) => !open); }} className="btn-secondary text-sm">
              <Filter size={14} /> Filtrar
            </button>
            <button onClick={exportRows} className="btn-secondary text-sm">
              <Download size={14} /> Exportar
            </button>
          </div>
        </div>
        {isFilterOpen && <div className="grid grid-cols-1 gap-3 border-b border-gray-100 bg-gray-50/60 p-4 md:grid-cols-5">
          <label className="text-xs font-semibold text-gray-600">De<input type="date" value={draftFilters.startDate} onChange={(e) => setDraftFilters({ ...draftFilters, startDate: e.target.value })} className="input-field mt-1" /></label>
          <label className="text-xs font-semibold text-gray-600">At—<input type="date" value={draftFilters.endDate} onChange={(e) => setDraftFilters({ ...draftFilters, endDate: e.target.value })} className="input-field mt-1" /></label>
          <label className="text-xs font-semibold text-gray-600">Origem<select value={draftFilters.origin} onChange={(e) => setDraftFilters({ ...draftFilters, origin: e.target.value })} className="input-field mt-1"><option value="">Todas</option>{[...new Set(historyRows.map((row) => row.origin))].map((origin) => <option key={origin} value={origin}>{String(origin).replaceAll('_', ' ')}</option>)}</select></label>
          <label className="text-xs font-semibold text-gray-600">Pagamento<select value={draftFilters.paymentMethod} onChange={(e) => setDraftFilters({ ...draftFilters, paymentMethod: e.target.value })} className="input-field mt-1"><option value="">Todas</option>{[...new Set(historyRows.map((row) => row.paymentMethod).filter(Boolean))].map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
          <label className="text-xs font-semibold text-gray-600">Cliente<input value={draftFilters.customer} onChange={(e) => setDraftFilters({ ...draftFilters, customer: e.target.value })} className="input-field mt-1" placeholder="Nome do cliente" /></label>
          <div className="flex gap-2 md:col-span-5 md:justify-end"><button onClick={() => { const empty = { startDate: '', endDate: '', origin: '', paymentMethod: '', customer: '' }; setDraftFilters(empty); setFilters(empty); setPage(1); }} className="btn-secondary text-sm">Limpar filtros</button><button onClick={() => { setFilters(draftFilters); setPage(1); setIsFilterOpen(false); }} className="btn-primary text-sm">Aplicar filtros</button></div>
        </div>}
        <div className="flex flex-wrap justify-between gap-2 border-b border-gray-100 px-6 py-3 text-xs text-gray-600"><span>{filteredRows.length} movimentação(ões) — Valor das operações: <b>{formatCurrency(filteredOperationTotal)}</b></span><span>Impacto líquido no caixa: <b className={filteredCashImpact >= 0 ? 'text-green-700' : 'text-red-700'}>{formatCurrency(filteredCashImpact)}</b></span></div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Data e Hora</th>
                <th className="px-6 py-4">Descrição</th>
                <th className="px-6 py-4">Origem</th>
                <th className="px-6 py-4">Pagamento</th>
                <th className="px-6 py-4 text-right">Valor da operação</th>
                <th className="px-6 py-4 text-right">Impacto no caixa</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pageRows.map((move: any) => (
                <tr key={move.id} className="hover:bg-gray-50 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-gray-900">
                        {new Date(move.date).toLocaleDateString('pt-BR')}
                      </span>
                      <span className="text-xs text-gray-500">
                        {new Date(move.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "p-1.5 rounded-full",
                        move.cashImpact >= 0 ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                      )}>
                        {move.cashImpact >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      </div>
                      <div><span className="text-sm font-semibold">{move.description}</span>{move.customer && <p className="text-xs text-gray-500">{move.customer}</p>}{(move.isSale || move.detail) && <p className="text-xs text-gray-500">{move.detail || move.referenceLabel}</p>}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 capitalize">
                    <span className="text-xs px-2 py-0.5 bg-gray-100 rounded-full text-gray-600 font-medium">
                      {String(move.origin).replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{move.paymentMethod || '-'}</td>
                  <td className="px-6 py-4 text-right font-semibold text-sm text-gray-800">{formatCurrency(move.operationValue)}</td>
                  <td className={cn("px-6 py-4 text-right font-bold text-sm", move.cashImpact > 0 ? "text-green-600" : move.cashImpact < 0 ? "text-red-600" : "text-gray-400")}>{move.cashImpact === 0 ? 'R$ 0,00' : `${move.cashImpact > 0 ? '+' : '-'} ${formatCurrency(Math.abs(move.cashImpact))}`}</td>
                  <td className="px-6 py-4 text-right">
                    {move.canRefund && <button type="button" className="btn-secondary text-xs text-red-700" onClick={() => setRefundSaleId(move.saleId)}>Estornar</button>}
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && <tr><td colSpan={7} className="px-6 py-12 text-center text-sm text-gray-500">Nenhuma movimentação encontrada para os filtros aplicados.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-gray-100 px-6 py-4 text-sm text-gray-600"><span>Página {Math.min(page, totalPages)} de {totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="btn-secondary text-xs disabled:opacity-40">Anterior</button><button disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="btn-secondary text-xs disabled:opacity-40">Próxima</button></div></div>
      </div>

      {refundLookupOpen && (
        <div className="modal-enter fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-label="Buscar venda para estorno" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Estornar venda</h3>
            <label className="block text-sm font-semibold">Código da venda
              <input autoFocus className="input-field mt-1" value={refundQuery} onChange={event => setRefundQuery(event.target.value)} placeholder="Digite o código do comprovante" />
            </label>
            {refundQuery.trim() && !refundMatches.length && <p className="text-sm text-gray-500">Nenhuma venda encontrada.</p>}
            {refundMatches.length > 1 && <p className="text-sm text-amber-800">Mais de uma venda tem esse código. Confira a data, o total e os itens antes de escolher.</p>}
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {refundMatches.map((sale: Sale) => (
                <div key={sale.id} className="rounded-xl border p-3 text-sm">
                  <p className="font-semibold">{saleReferenceLabel(sale)} · {formatCurrency(sale.total)}</p>
                  <p className="text-xs text-gray-600">{new Date(sale.date).toLocaleString('pt-BR')} · {paymentLabel(sale.paymentMethod)}{sale.customerName ? ` · ${sale.customerName}` : ''}</p>
                  <p className="text-xs text-gray-500">{sale.items.map(item => item.productName).join(', ')}</p>
                  {sale.status === 'cancelado' ? <p className="mt-2 text-xs text-gray-500">Venda já cancelada.</p> :
                    sale.paymentMethod === 'Farmácia Popular' ? <p className="mt-2 text-xs text-gray-500">Consulte o cadastro do cliente para estornar esta retirada.</p> :
                    <button type="button" className="btn-secondary mt-2 text-xs" onClick={() => { setRefundLookupOpen(false); setRefundSaleId(sale.id); }}>Selecionar venda</button>}
                </div>
              ))}
            </div>
            <button type="button" className="btn-secondary" onClick={() => setRefundLookupOpen(false)}>Fechar</button>
          </div>
        </div>
      )}
      {refundDraft && <SaleRefundDialog sale={refundDraft} products={products} onRefund={refundSale} onClose={() => setRefundSaleId(null)} />}

      {/* Add Movement Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
             <div className={cn(
                "p-6 flex items-center justify-between",
                modalType === 'entrada' ? "bg-green-600 text-white" : "bg-red-600 text-white"
              )}>
                <h3 className="text-xl font-bold">Lançar {modalType === 'entrada' ? 'Entrada' : 'Saída'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-white hover:rotate-90 transition-transform">
                  &times;
                </button>
             </div>
             
             <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Valor</label>
                  <MoneyInput name="amount" required className="input-field text-2xl font-bold" autoFocus />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Descrição</label>
                  <input name="description" required className="input-field" placeholder="Ex: Pagamento fornecedor" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Forma de Movimentação</label>
                  <select name="method" className="input-field">
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Pix">Pix</option>
                    <option value="Débito">Cartão Débito</option>
                  </select>
                </div>
                
                <div className="p-4 bg-blue-50 rounded-lg flex gap-3 items-start border border-blue-100">
                  <Info size={18} className="text-blue-500 mt-1 shrink-0" />
                  <p className="text-xs text-blue-700">
                    Atenção: Movimentações manuais afetam o saldo do caixa atual imediatamente.
                  </p>
                </div>

                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 btn-secondary">Cancelar</button>
                  <button type="submit" className={cn(
                    "flex-1 btn-primary",
                    modalType === 'entrada' ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"
                  )}>
                    Confirmar {modalType}
                  </button>
                </div>
             </form>
          </div>
        </div>
      )}
    </div>
  );
}

