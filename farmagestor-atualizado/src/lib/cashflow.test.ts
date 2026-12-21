import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingFiadoTotal, splitFiadoRefund } from './cashflow';
import type { Sale } from '../types';

const sale = (overrides: Partial<Sale>): Sale => ({
  id: 'sale', date: '2026-10-01T12:00:00.000Z', items: [], subtotal: 100, discount: 0,
  total: 100, paymentMethod: 'Fiado', status: 'pendente', responsible: 'Operador', ...overrides,
});

test('saldo fiado inclui vendas abertas e desconta pagamento parcial atual', () => {
  assert.equal(pendingFiadoTotal([
    sale({ id: 'unpaid' }),
    sale({ id: 'partial', status: 'pago_parcial', paidAmount: 35, remainingAmount: 65 }),
  ]), 165);
});

test('saldo fiado não soma quitações, vendas canceladas ou repasses FP', () => {
  assert.equal(pendingFiadoTotal([
    sale({ id: 'paid', status: 'pago', paidAmount: 100, remainingAmount: 0 }),
    sale({ id: 'canceled', status: 'cancelado', remainingAmount: 100 }),
    sale({ id: 'fp', paymentMethod: 'Farmácia Popular', remainingAmount: 100 }),
  ]), 0);
});

test('registros antigos calculam o pendente pelo total menos o recebido', () => {
  assert.equal(pendingFiadoTotal([sale({ paidAmount: 25, remainingAmount: undefined })]), 75);
});

test('estornos sucessivos usam o saldo atual do fiado e o valor ainda pago', () => {
  assert.deepEqual(splitFiadoRefund(sale({ paidAmount: 40, remainingAmount: 60 }), 35), {
    returnedCredit: 35, cashRefund: 0, paidBalance: 40,
  });
  assert.deepEqual(splitFiadoRefund(sale({ status: 'estorno_parcial', paidAmount: 40, remainingAmount: 25 }), 65), {
    returnedCredit: 25, cashRefund: 40, paidBalance: 40,
  });
  assert.throws(() => splitFiadoRefund(sale({ paidAmount: 40, remainingAmount: 25 }), 66), /saldo pago/);
});
