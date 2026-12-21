import { money } from './stock';
import { pendingFiadoBalance } from './cashflow';
import type { CustomerPayment, Sale } from '../types';

type StatementEntry = { id: string; date: string; amount: number } & (
  | { type: 'sale'; sale: Sale }
  | { type: 'payment'; payment: CustomerPayment }
  | { type: 'refund' }
);

export function customerStatement(sales: Sale[], payments: CustomerPayment[], currentDebt: number) {
  const balance = money(Math.max(0, currentDebt));
  const entries: StatementEntry[] = [];
  if (!balance) return { balance, openingBalance: 0, entries };

  const appliedBySale = new Map<string, number>();
  for (const payment of payments) {
    for (const applied of payment.affectedSales ?? []) {
      appliedBySale.set(applied.saleId, (appliedBySale.get(applied.saleId) ?? 0) + applied.amountApplied);
    }
  }

  const movements: StatementEntry[] = [];
  for (const sale of sales) {
    if (sale.paymentMethod !== 'Fiado' || (sale.status === 'cancelado' && !sale.refunds?.length)) continue;

    const refunds = (sale.refunds ?? []).filter(refund => refund.returnedCredit > 0);
    const returnedCredit = refunds.reduce((sum, refund) => sum + refund.returnedCredit, 0);
    const originalCredit = money(sale.creditAmount ?? (sale.amountPaidNow !== undefined
      ? sale.total - sale.amountPaidNow
      : pendingFiadoBalance(sale) + (appliedBySale.get(sale.id) ?? 0) + returnedCredit));

    if (originalCredit > 0) movements.push({ type: 'sale', id: sale.id, date: sale.date, amount: originalCredit, sale });
    for (const refund of refunds) {
      movements.push({ type: 'refund', id: refund.id, date: refund.date, amount: -refund.returnedCredit });
    }
  }

  for (const payment of payments) {
    movements.push({ type: 'payment', id: payment.id, date: payment.date, amount: -payment.amount, payment });
  }
  movements.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  // Reconstrói o ciclo a partir do saldo cadastrado e para na última quitação.
  let openingBalance = balance;
  for (let index = movements.length - 1; index >= 0 && openingBalance > 0; index--) {
    const entry = movements[index];
    if (entry.type === 'payment' && entry.payment.remainingDebt === 0) break;
    const amount = Math.min(entry.amount, openingBalance);
    entries.push({ ...entry, amount });
    openingBalance = money(openingBalance - amount);
  }

  return { balance, openingBalance, entries: entries.reverse() };
}

export type CustomerStatement = ReturnType<typeof customerStatement>;
