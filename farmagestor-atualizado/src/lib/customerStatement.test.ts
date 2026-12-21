import test from 'node:test';
import assert from 'node:assert/strict';
import { customerStatement } from './customerStatement';
import type { CustomerPayment, Sale } from '../types';

const date = (day: number) => new Date(Date.UTC(2026, 9, day, 12)).toISOString();

const sale = (id: string, day: number, total: number, changes: Partial<Sale> = {}): Sale => ({
  id, date: date(day), items: [], subtotal: total, discount: 0, total, paymentMethod: 'Fiado',
  status: 'pendente', responsible: 'Operador', ...changes,
});

const payment = (day: number, amount: number, remainingDebt: number, changes: Partial<CustomerPayment> = {}): CustomerPayment => ({
  id: `payment-${day}`, customerId: 'cliente', clientName: 'Cliente', date: date(day), amount,
  previousDebt: amount + remainingDebt, remainingDebt, paymentMethod: 'Pix', operator: 'Operador',
  status: remainingDebt ? 'parcial' : 'pago', ...changes,
});

test('inclui compras e abatimentos desde a última quitação', () => {
  const sales = [
    sale('anterior', 1, 80, { creditAmount: 80, status: 'pago' }),
    sale('primeira', 4, 100, { status: 'pago', paidAmount: 100, remainingAmount: 0 }),
    sale('segunda', 5, 200, { creditAmount: 100, amountPaidNow: 100 }),
    sale('outra-forma', 7, 99, { paymentMethod: 'Dinheiro' }),
    sale('terceira', 8, 50),
  ];
  const payments = [payment(2, 80, 0), payment(6, 100, 100, {
    affectedSales: [{ saleId: 'primeira', amountApplied: 100, previousStatus: 'pendente', newStatus: 'pago' }],
  })];

  const result = customerStatement(sales, payments, 150);
  assert.deepEqual(result.entries.map(({ id, amount }) => [id, amount]), [
    ['primeira', 100], ['segunda', 100], ['payment-6', -100], ['terceira', 50],
  ]);
  assert.equal(result.balance, 150);
  assert.equal(result.openingBalance, 0);
  assert.deepEqual(customerStatement(sales, payments, 0), { balance: 0, openingBalance: 0, entries: [] });
});

test('um estorno que zera a dívida encerra o ciclo anterior', () => {
  const refunded = sale('cancelada', 1, 50, { status: 'cancelado', creditAmount: 50, refunds: [
    { id: 'estorno', date: date(2), reason: '', items: [], amount: 50, returnedCredit: 50, cashImpact: 0 },
  ] });
  const result = customerStatement([refunded, sale('atual', 3, 25)], [], 25);
  assert.deepEqual(result.entries.map(({ id }) => id), ['atual']);
});

test('mantém o saldo cadastrado quando faltam compras antigas no histórico', () => {
  const result = customerStatement([sale('atual', 3, 20)], [payment(4, 5, 40)], 40);
  assert.equal(result.openingBalance, 25);
  assert.deepEqual(result.entries.map(({ amount }) => amount), [20, -5]);
});
