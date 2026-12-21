import type { Sale } from '../types';
import { money } from './stock';

export function pendingFiadoBalance(sale: Sale) {
  if (sale.paymentMethod !== 'Fiado' || sale.status === 'cancelado' || sale.status === 'pago') return 0;

  const remaining = sale.remainingAmount !== undefined
    ? Number(sale.remainingAmount)
    : Number(sale.total || 0) - Number(sale.paidAmount ?? sale.amountPaidNow ?? 0);
  return Math.max(0, Number.isFinite(remaining) ? remaining : 0);
}

export function pendingFiadoTotal(sales: Sale[]) {
  const total = sales.reduce((sum, sale) => sum + pendingFiadoBalance(sale), 0);
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

export function splitFiadoRefund(sale: Sale, amount: number) {
  const returnedCredit = money(Math.min(amount, pendingFiadoBalance(sale)));
  const paidBalance = Math.max(0, money(Number(sale.paidAmount ?? sale.amountPaidNow ?? 0)));
  const cashRefund = money(amount - returnedCredit);
  if (cashRefund > paidBalance) throw new Error('O valor devolvido supera o saldo pago nesta venda.');
  return { returnedCredit, cashRefund, paidBalance };
}
