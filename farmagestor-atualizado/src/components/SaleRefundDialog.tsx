import { paymentLabel } from '../lib/paymentLabel';
import React, { useState } from 'react';
import { useEscapeKey, useFocusManagement } from '../hooks/useFocusManagement';
import { saleReference } from '../lib/saleReference';
import { money } from '../lib/stock';
import { formatCurrency } from '../lib/utils';
import type { PaymentMethod, Product, Sale } from '../types';

const refundMethods = ['Dinheiro', 'Pix', 'Débito', 'Crédito'] as const;
type RefundMethod = typeof refundMethods[number];
export type SaleRefundInput = {
  reason: string;
  items: Array<{ productId: string; quantity: number }>;
  batchSelections: Record<string, string>;
  refundAmount: number;
  paymentMethod: PaymentMethod;
};

export default function SaleRefundDialog({ sale, products, onRefund, onClose }: {
  sale: Sale;
  products: Product[];
  onRefund: (id: string, input: SaleRefundInput) => unknown;
  onClose: () => void;
}) {
  const items = sale.items.map(item => ({
    ...item,
    remaining: item.quantity - (sale.refunds ?? []).flatMap(refund => refund.items)
      .reduce((sum, returned) => sum + (returned.productId === item.productId ? returned.quantity : 0), 0),
  })).filter(item => item.remaining > 0);
  const [quantities, setQuantities] = useState(() => Object.fromEntries(items.map(item => [item.productId, item.remaining])));
  const [batches, setBatches] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [method, setMethod] = useState<RefundMethod>(() =>
    refundMethods.find(option => option === sale.paymentMethod) ?? 'Dinheiro');
  useFocusManagement(true);
  useEscapeKey(onClose, true);

  const remainingValue = Math.max(0, money(sale.total - (sale.refunds ?? []).reduce((sum, refund) => sum + refund.amount, 0)));
  const allRemainingSelected = items.every(item => quantities[item.productId] === item.remaining);
  const itemValue = items.reduce((sum, item) => sum + item.totalPrice / item.quantity * (quantities[item.productId] || 0), 0);
  const suggested = (allRemainingSelected ? remainingValue : Math.min(remainingValue, money(itemValue))).toFixed(2);

  return (
    <div className="modal-enter fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
      <form role="dialog" aria-modal="true" aria-label="Estornar venda" className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onSubmit={event => {
        event.preventDefault();
        setError('');
        try {
          onRefund(sale.id, {
            reason,
            items: items.map(item => ({ productId: item.productId, quantity: quantities[item.productId] || 0 })).filter(item => item.quantity > 0),
            batchSelections: batches,
            refundAmount: Number(amount || suggested),
            paymentMethod: method,
          });
          onClose();
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : 'Não foi possível estornar a venda.');
        }
      }}>
        <div>
          <h3 className="text-lg font-bold">Cancelar ou estornar venda</h3>
          <p className="text-sm text-gray-600">#{saleReference(sale)} · {formatCurrency(sale.total)} · {paymentLabel(sale.paymentMethod)}</p>
          <p className="text-xs text-gray-500">{new Date(sale.date).toLocaleString('pt-BR')}{sale.customerName ? ` · ${sale.customerName}` : ''}</p>
        </div>
        {items.map(item => (
          <div key={item.productId} className="rounded-xl border border-gray-100 p-3">
            <label className="flex items-center justify-between gap-3 text-sm font-semibold">
              <span>{item.productName}<span className="block text-xs font-normal text-gray-500">Disponível para devolver: {item.remaining}</span></span>
              <input type="number" className="input-field w-24" min={0} max={item.remaining} step={1} value={quantities[item.productId] || 0} onChange={event => setQuantities(previous => ({ ...previous, [item.productId]: Number(event.target.value) }))} />
            </label>
            {!sale.stockAllocations?.some(allocation => allocation.productId === item.productId) && quantities[item.productId] > 0 && (
              <label className="mt-2 block text-xs font-semibold text-amber-800">Lote de devolução da venda antiga
                <select required className="input-field mt-1" value={batches[item.productId] || ''} onChange={event => setBatches(previous => ({ ...previous, [item.productId]: event.target.value }))}>
                  <option value="">Selecione o lote original</option>
                  {products.find(product => product.id === item.productId)?.batches.map(batch => <option key={batch.id} value={batch.id}>{batch.batchNumber || 'Sem número'} · {batch.expirationDate || 'sem validade'}</option>)}
                </select>
              </label>
            )}
          </div>
        ))}
        <label className="block text-xs font-semibold">Motivo (opcional)<textarea className="input-field mt-1" value={reason} onChange={event => setReason(event.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold">Valor a devolver<input className="input-field mt-1" type="number" min="0" max={remainingValue} step="0.01" value={amount || suggested} onChange={event => setAmount(event.target.value)} /></label>
          <label className="text-xs font-semibold">Forma de devolução<select className="input-field mt-1" value={method} onChange={event => setMethod(event.target.value as RefundMethod)}>{refundMethods.map(option => <option key={option}>{option}</option>)}</select></label>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Voltar</button>
          <button type="submit" className="btn-primary" disabled={!items.length}>Confirmar estorno</button>
        </div>
      </form>
    </div>
  );
}
