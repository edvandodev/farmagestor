import React, { useState } from 'react';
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
import { CashMovement } from '../types';
import MoneyInput from '../components/MoneyInput';

export default function Cashier({ system }: { system: any }) {
  const { movements, cashRegister, addCashMovement } = system;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'entrada' | 'saída'>('entrada');

  const today = new Date().toISOString().split('T')[0];
  const movementsToday = movements.filter((m: CashMovement) => m.date.startsWith(today));
  
  // Real entries are those that affected the cash register balance
  // farmacia_popular origin only affects balance when received
  const entriesToday = movementsToday
    .filter((m: any) => m.type === 'entrada' && (m.origin !== 'farmacia_popular' || m.description.includes('Recebido')))
    .reduce((acc: number, m: any) => acc + m.amount, 0);
  
  const exitsToday = movementsToday
    .filter((m: any) => m.type === 'saída')
    .reduce((acc: number, m: any) => acc + m.amount, 0);

  const pendingFPRepasse = movements
    .filter((m: any) => m.origin === 'farmacia_popular' && !m.description.includes('Recebido'))
    .reduce((acc: number, m: any) => acc + m.amount, 0);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = Number(formData.get('amount'));
    const description = formData.get('description') as string;
    const method = formData.get('method') as any;

    addCashMovement(modalType, description, amount, method);
    setIsModalOpen(false);
  };

  /**
   * Helper function to clear IDs and improve descriptions
   */
  const formatMovementDescription = (move: CashMovement) => {
    // 1. Sale Format
    if (move.origin === 'venda') {
      if (move.paymentMethod && move.paymentMethod !== 'Diversos') {
        return `Venda no ${move.paymentMethod.toLowerCase()}`;
      }
      return "Venda realizada";
    }

    // 2. Client Payment Format
    if (move.origin === 'pagamento_cliente') {
      // Common current pattern: "Recebimento de dívida: Nome" or "Pagam. dívida cliente [ID]"
      const partAfterColon = move.description.includes(':') 
        ? move.description.split(':')[1].trim() 
        : move.description;

      // Check if it's just an ID (8-9 chars alphanumeric)
      const isJustId = /^[a-z0-9]{8,9}$/i.test(partAfterColon);
      
      if (isJustId || partAfterColon.toLowerCase().includes('cliente')) {
         return "Recebimento de dívida de cliente";
      }

      return `Recebimento de dívida — ${partAfterColon}`;
    }

    // 3. Manual Entry/Exit
    if (move.origin === 'manual') {
      const typeLabel = move.type === 'entrada' ? 'Entrada manual' : 'Saída manual';
      
      // Remove any internal codes from description if present
      const cleanDesc = move.description.replace(/\s[a-z0-9]{8,12}$/i, '').trim();
      
      if (cleanDesc === 'Entrada manual' || cleanDesc === 'Saída manual' || !cleanDesc) {
        return typeLabel;
      }
      
      return `${typeLabel} — ${cleanDesc}`;
    }

    // Fallback cleaning
    return move.description.replace(/\s[a-z0-9]{8,12}$/i, '').trim() || "Movimentação";
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Fluxo de Caixa</h2>
          <p className="text-sm text-gray-500">Controle financeiro e movimentações do dia</p>
        </div>
        
        <div className="flex items-center gap-3">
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

        <div className="card p-6 bg-red-600 text-white border-0 shadow-lg shadow-red-500/30">
          <div className="flex items-center justify-between mb-2">
            <p className="text-white/80 font-medium">A Receber Gov. (FP)</p>
            <div className="p-2 bg-white/20 rounded-lg">
              <History size={20} />
            </div>
          </div>
          <h3 className="text-3xl font-bold">{formatCurrency(pendingFPRepasse)}</h3>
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
            <button className="btn-secondary text-sm">
              <Filter size={14} /> Filtrar
            </button>
            <button className="btn-secondary text-sm">
              <Download size={14} /> Exportar
            </button>
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Data e Hora</th>
                <th className="px-6 py-4">Descrição</th>
                <th className="px-6 py-4">Origem</th>
                <th className="px-6 py-4">Pagamento</th>
                <th className="px-6 py-4">Valor</th>
                <th className="px-6 py-4 text-right">Saldo Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {movements.map((move: CashMovement, idx: number) => (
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
                        move.type === 'entrada' ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                      )}>
                        {move.type === 'entrada' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      </div>
                      <span className="text-sm font-semibold">{formatMovementDescription(move)}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 capitalize">
                    <span className="text-xs px-2 py-0.5 bg-gray-100 rounded-full text-gray-600 font-medium">
                      {move.origin.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{move.paymentMethod || '-'}</td>
                  <td className={cn(
                    "px-6 py-4 font-bold text-sm",
                    move.type === 'entrada' ? "text-green-600" : "text-red-600"
                  )}>
                    {move.type === 'entrada' ? '+' : '-'} {formatCurrency(move.amount)}
                  </td>
                  <td className="px-6 py-4 text-right font-mono text-xs text-gray-400">
                    {/* Simplified saldo final simulation */}
                    -
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
