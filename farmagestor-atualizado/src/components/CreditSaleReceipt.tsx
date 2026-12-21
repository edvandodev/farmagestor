import { paymentLabel } from '../lib/paymentLabel';
import React from 'react';
import { createPortal } from 'react-dom';
import receiptPharmacyLogo from '../assets/receipt-pharmacy-logo.svg';
import { formatCurrency } from '../lib/utils';
import { pendingFiadoBalance, pendingFiadoTotal } from '../lib/cashflow';
import type { CustomerStatement } from '../lib/customerStatement';
import type { Customer, Sale } from '../types';

function describeProducts(purchase: Sale) {
  const returnedQuantities = new Map<string, number>();
  for (const refund of purchase.refunds ?? []) {
    for (const item of refund.items) {
      returnedQuantities.set(item.productId, (returnedQuantities.get(item.productId) ?? 0) + item.quantity);
    }
  }

  return (purchase.items ?? []).flatMap(item => {
    const returned = returnedQuantities.get(item.productId) ?? 0;
    const quantity = item.quantity - Math.min(item.quantity, returned);
    returnedQuantities.set(item.productId, Math.max(0, returned - item.quantity));
    return quantity > 0 ? [`${quantity}× ${item.productName}`] : [];
  }).join(', ');
}

type CreditSaleReceiptProps = {
  customer?: Customer;
  pharmacy: { name: string; cnpj?: string; phone?: string; address?: string };
} & (
  | { sale: Sale; previousSales: Sale[]; statement?: never; issuedAt?: never }
  | { statement: CustomerStatement; issuedAt: string; sale?: never; previousSales?: never }
);

export default function CreditSaleReceipt({ sale, previousSales, customer, pharmacy, statement, issuedAt }: CreditSaleReceiptProps) {
  const openSales = sale ? [...previousSales, sale].filter(purchase => pendingFiadoBalance(purchase) > 0) : [];
  const totalBalance = statement?.balance ?? pendingFiadoTotal(openSales);
  const customerName = sale?.customerName || customer?.name;
  const rows = statement ? statement.entries.map(entry => ({
    id: entry.id,
    date: entry.date,
    description: entry.type === 'sale'
      ? describeProducts(entry.sale) || (entry.sale.status === 'cancelado' ? 'Compra estornada' : 'Compra sem itens detalhados')
      : entry.type === 'payment' ? `Abatimento · ${paymentLabel(entry.payment.paymentMethod)}` : 'Estorno de venda a prazo',
    amount: entry.amount,
  })) : openSales.map(purchase => ({
    id: purchase.id,
    date: purchase.date,
    description: describeProducts(purchase) || 'Compra sem itens detalhados',
    amount: pendingFiadoBalance(purchase),
  }));
  const documentContent = (
    <article className="credit-sale-document text-left text-xs leading-snug text-black">
      <header className="credit-sale-header grid grid-cols-1 gap-3 border-b border-gray-400 pb-3 sm:grid-cols-2">
        <div className="min-w-0">
          <img src={receiptPharmacyLogo} alt="" className="mb-2 h-auto w-44 max-w-full" />
          <p className="font-bold">{pharmacy.name}</p>
          <p>{[pharmacy.cnpj && `CNPJ ${pharmacy.cnpj}`, pharmacy.phone && `Tel. ${pharmacy.phone}`].filter(Boolean).join(' · ')}</p>
          {pharmacy.address && <p className="break-words">{pharmacy.address}</p>}
        </div>
        <div className="credit-sale-reference self-start sm:text-right">
          <h3 className="text-base font-bold">Extrato de débitos</h3>
          <p className="mt-1">{new Date(sale?.date ?? issuedAt).toLocaleString('pt-BR')}</p>
        </div>
      </header>

      <div className="credit-sale-customer space-y-1 py-3">
        <p className="break-words"><strong>Cliente:</strong> {customerName}</p>
        {(customer?.cpf || customer?.phone) && <p>{[customer.cpf && `CPF ${customer.cpf}`, customer.phone && `Tel. ${customer.phone}`].filter(Boolean).join(' · ')}</p>}
        {customer?.address && <p className="break-words">{customer.address}</p>}
      </div>

      {rows.length > 0 || Boolean(statement?.openingBalance) ? (
        <section
          className="credit-sale-history border-t border-gray-400 pt-2 text-[11px] leading-snug text-gray-700"
          data-density={rows.length >= 8 ? 'dense' : rows.length >= 4 ? 'compact' : 'normal'}
        >
          <table className="w-full border-collapse">
            <caption className="pb-1 text-left font-semibold">{statement ? 'Movimentações do saldo em aberto' : 'Compras em aberto'}</caption>
            <thead>
              <tr className="border-b border-gray-300">
                <th scope="col" className="w-px whitespace-nowrap text-left">Data</th>
                <th scope="col" className="text-left">{statement ? 'Produtos e movimentações' : 'Produtos'}</th>
                <th scope="col" className="w-px whitespace-nowrap pl-3 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {statement && statement.openingBalance > 0 && (
                <tr className="border-b border-gray-200">
                  <td />
                  <td className="py-1 pl-3">Saldo anterior</td>
                  <td className="whitespace-nowrap py-1 pl-3 text-right tabular-nums">{formatCurrency(statement.openingBalance)}</td>
                </tr>
              )}
              {rows.map(row => (
                <tr key={row.id} className="border-b border-gray-200 align-top">
                  <td className="whitespace-nowrap py-1 pr-3 tabular-nums">{new Date(row.date).toLocaleDateString('pt-BR')}</td>
                  <td className="break-words py-1 pl-3">{row.description}</td>
                  <td className="whitespace-nowrap py-1 pl-3 text-right tabular-nums">{formatCurrency(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : <p className="border-t border-gray-400 pt-2 text-gray-600">Nenhuma compra em aberto.</p>}

      <footer className="pt-3">
        <dl className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-md border border-gray-500 px-3 py-2">
          <dt className="font-bold">Total em aberto</dt>
          <dd className="text-base font-bold tabular-nums">{formatCurrency(totalBalance)}</dd>
        </dl>
        <div className="credit-sale-signature mt-8 grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 pt-3 text-center">
          <div>
            <div aria-hidden="true" className="h-5 border-b border-black" />
            <p className="pt-1">Assinatura do cliente</p>
          </div>
          <div>
            <div aria-hidden="true" className="flex h-5 items-end justify-center gap-1 leading-none">
              <span className="w-5 border-b border-black" /> /
              <span className="w-5 border-b border-black" /> /
              <span className="w-9 border-b border-black" />
            </div>
            <p className="pt-1">Data</p>
          </div>
        </div>
      </footer>
    </article>
  );

  return (
    <>
      <div className="card no-print w-full max-w-2xl p-5 sm:p-7">{documentContent}</div>
      {createPortal(
        <div className="credit-sale-print">
          <style>{'@media print { @page { size: A5 portrait; margin: 10mm; } }'}</style>
          {documentContent}
        </div>,
        document.body,
      )}
    </>
  );
}
