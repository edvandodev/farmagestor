import { localDate } from '../lib/stock';
import { useToast } from '../components/ToastProvider';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Filter,
  Paperclip,
  Plus,
  ReceiptText,
  Search,
  Trash2
} from 'lucide-react';
import PayableFormModal, { payableTypes } from '../components/PayableFormModal';
import AttachmentDialog from '../components/AttachmentDialog';
import { AttachmentPreview } from '../components/RecipeAttachmentPreview';
import type { useSystem } from '../hooks/useSystem';
import { payableAttachmentCategories, payableAttachments } from '../lib/payableAttachments';
import type { PayableAccount, PayableAttachment, PayableAttachmentCategory, PayableStatus, PayableType } from '../types';
import { cn, formatCurrency } from '../lib/utils';

const todayISO = localDate;

const normalizeStatus = (payable: PayableAccount): PayableStatus => {
  if (payable.status === 'pago') return 'pago';
  return new Date(`${payable.dueDate}T00:00:00`) < new Date(`${todayISO()}T00:00:00`) ? 'vencido' : 'pendente';
};

const statusConfig: Record<PayableStatus, { label: string; className: string; dot: string }> = {
  pendente: { label: 'Pendente', className: 'bg-amber-50 text-amber-700 border-amber-100', dot: 'bg-amber-500' },
  pago: { label: 'Pago', className: 'bg-emerald-50 text-emerald-700 border-emerald-100', dot: 'bg-emerald-500' },
  vencido: { label: 'Vencido', className: 'bg-red-50 text-red-700 border-red-100', dot: 'bg-red-500' }
};

function formatDate(date?: string) {
  if (!date) return '-';
  return new Date(`${date}T00:00:00`).toLocaleDateString('pt-BR');
}

export default function Payables({ system }: { system: ReturnType<typeof useSystem> }) {
  const toast = useToast();
  const { payables, deletePayable } = system;
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [payingAccount, setPayingAccount] = useState<PayableAccount | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | PayableStatus>('todos');
  const [typeFilter, setTypeFilter] = useState<'todos' | PayableType>('todos');
  const [attachmentFilter, setAttachmentFilter] = useState<PayableAttachmentCategory | ''>('');
  const [preview, setPreview] = useState<{ account: PayableAccount; attachment: PayableAttachment }>();

  const normalizedPayables = useMemo(() => {
    return [...payables]
      .map((item: PayableAccount) => ({ ...item, status: normalizeStatus(item) }))
      .sort((a: PayableAccount, b: PayableAccount) => {
        if (a.status === 'pago' && b.status !== 'pago') return 1;
        if (a.status !== 'pago' && b.status === 'pago') return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      });
  }, [payables]);

  const filteredPayables = normalizedPayables
    .filter(item => {
      const text = `${item.description} ${item.supplier || ''} ${item.category || ''}`.toLowerCase();
      const matchesQuery = text.includes(query.trim().toLowerCase());
      const matchesStatus = statusFilter === 'todos' || item.status === statusFilter;
      const matchesType = typeFilter === 'todos' || item.type === typeFilter;
      return matchesQuery && matchesStatus && matchesType;
    })
    .map(item => ({
      item,
      attachments: payableAttachments(item).filter(attachment => !attachmentFilter || attachment.category === attachmentFilter),
    }))
    .filter(({ attachments }) => !attachmentFilter || attachments.length > 0);

  const totals = normalizedPayables.reduce(
    (acc: any, item: PayableAccount) => {
      acc.total += item.amount;
      if (item.status === 'pago') acc.paid += item.amount;
      if (item.status === 'pendente') acc.pending += item.amount;
      if (item.status === 'vencido') acc.overdue += item.amount;
      return acc;
    },
    { total: 0, paid: 0, pending: 0, overdue: 0 }
  );

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <ReceiptText className="text-brand-600" size={28} />
            Contas e Pagamentos
          </h1>
          <p className="text-sm text-gray-500 mt-1">Organize boletos, duplicatas, despesas e comprovantes pagos.</p>
        </div>
        <button
          onClick={() => setIsFormOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-brand-600/20 hover:bg-brand-700"
        >
          <Plus size={18} /> Nova conta
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <SummaryCard title="A pagar" value={formatCurrency(totals.pending)} icon={Calendar} className="text-amber-600 bg-amber-50" />
        <SummaryCard title="Vencidas" value={formatCurrency(totals.overdue)} icon={AlertTriangle} className="text-red-600 bg-red-50" />
        <SummaryCard title="Pagas" value={formatCurrency(totals.paid)} icon={CheckCircle2} className="text-emerald-600 bg-emerald-50" />
        <SummaryCard title="Total lançado" value={formatCurrency(totals.total)} icon={ReceiptText} className="text-brand-600 bg-brand-50" />
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_140px_140px_225px] gap-3">
          <div className="relative sm:col-span-3 lg:col-span-1">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por descrição, fornecedor ou categoria..."
              className="w-full rounded-2xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm font-semibold outline-none focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
            />
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as any)} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-bold outline-none focus:bg-white focus:border-brand-500">
            <option value="todos">Todos status</option>
            <option value="pendente">Pendentes</option>
            <option value="vencido">Vencidas</option>
            <option value="pago">Pagas</option>
          </select>
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as any)} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-bold outline-none focus:bg-white focus:border-brand-500">
            <option value="todos">Todos tipos</option>
            {payableTypes.map(type => <option key={type} value={type}>{type}</option>)}
          </select>
          <select aria-label="Categoria do anexo" value={attachmentFilter} onChange={event => {
            setAttachmentFilter(payableAttachmentCategories.find(category => category === event.target.value) ?? '');
          }} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-bold outline-none focus:bg-white focus:border-brand-500">
            <option value="">Todas categorias de anexo</option>
            {payableAttachmentCategories.map(category => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>

        {filteredPayables.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
              <Filter size={24} />
            </div>
            <h3 className="font-black text-gray-800">Nenhuma conta encontrada</h3>
            {payables.length === 0 && <p className="text-sm text-gray-500 mt-1">Cadastre a primeira conta, duplicata ou boleto para acompanhar os pagamentos.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-[11px] uppercase tracking-wider text-gray-400">
                <tr>
                  <th className="px-5 py-3">Conta</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Vencimento</th>
                  <th className="px-5 py-3">Valor</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPayables.map(({ item, attachments }) => {
                  const config = statusConfig[item.status];
                  return (
                    <tr key={item.id} className="hover:bg-gray-50/70">
                      <td className="px-5 py-4 min-w-[260px]">
                        <p className="font-black text-gray-900">{item.description}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          {item.supplier && <span>{item.supplier}</span>}
                          {item.category && <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold">{item.category}</span>}
                        </div>
                        {attachments.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {attachments.map(attachment => (
                              <li key={attachment.id}>
                                <button type="button" onClick={() => setPreview({ account: item, attachment })} title={attachment.name}
                                  className="flex max-w-[19rem] items-center gap-1.5 rounded text-left text-xs font-semibold text-brand-700 hover:underline">
                                  <Paperclip size={13} className="shrink-0" />
                                  <span className="truncate">{attachment.category} · {attachment.name}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="px-5 py-4 text-sm font-bold text-gray-600">{item.type}</td>
                      <td className="px-5 py-4 text-sm font-bold text-gray-700">
                        {formatDate(item.dueDate)}
                        {item.paymentDate && <p className="text-xs text-emerald-600 mt-1">Pago em {formatDate(item.paymentDate)}</p>}
                      </td>
                      <td className="px-5 py-4 text-sm font-black text-gray-900">{formatCurrency(item.amount)}</td>
                      <td className="px-5 py-4">
                        <span className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-black', config.className)}>
                          <span className={cn('h-2 w-2 rounded-full', config.dot)} /> {config.label}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {item.status !== 'pago' && (
                            <button onClick={() => setPayingAccount(item)} className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 hover:bg-emerald-100">
                              Marcar pago
                            </button>
                          )}
                          <button onClick={() => { try { deletePayable(item.id); } catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível excluir.'); } }} className="rounded-xl p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Excluir">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && <PayableFormModal system={system} onClose={() => setIsFormOpen(false)} />}
      {payingAccount && <PayableFormModal system={system} account={payingAccount} onClose={() => setPayingAccount(null)} />}
      {preview && (
        <AttachmentDialog title={preview.attachment.name} onClose={() => setPreview(undefined)}>
          <div className="min-h-0 flex-1 p-4">
            <AttachmentPreview
              item={preview.attachment}
              recipeId={preview.account.id}
              accountUid={system.accountUid}
              payableDescription={preview.account.description}
            />
          </div>
        </AttachmentDialog>
      )}
    </div>
  );
}

function SummaryCard({ title, value, icon: Icon, className }: any) {
  return (
    <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-gray-400">{title}</p>
          <p className="mt-2 text-xl font-black text-gray-900">{value}</p>
        </div>
        <div className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', className)}><Icon size={22} /></div>
      </div>
    </div>
  );
}
