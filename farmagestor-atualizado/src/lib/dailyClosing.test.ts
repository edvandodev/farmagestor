import test from 'node:test';
import assert from 'node:assert/strict';
import { closingCodec, closingTemplateParameters, dueClosingDay, summarizeDay } from './dailyClosing';
import type { CashMovement, CustomerPayment, PayableAccount, Sale } from '../types';

test('o fechamento usa 19h de Brasília e recupera o último horário perdido', () => {
  const enabled = '2026-11-24T21:00:00Z';
  assert.equal(dueClosingDay(new Date('2026-11-25T21:59:59Z'), enabled), '2026-11-24');
  assert.equal(dueClosingDay(new Date('2026-11-25T22:00:00Z'), enabled), '2026-11-25');
  assert.equal(dueClosingDay(new Date('2026-11-25T22:15:00Z'), '2026-11-25T22:01:00Z'), null);
});

test('resumo separa recebimento de repasse previsto, considera fiado e respeita o corte', () => {
  const date = '2026-11-25T18:00:00Z';
  const sale = (id: string, total: number, paymentMethod: Sale['paymentMethod'], extra: Partial<Sale> = {}): Sale =>
    ({ id, total, date, paymentMethod, items: [], responsible: 'Operador', subtotal: total, discount: 0, status: 'pendente', ...extra });
  const movement = (amount: number, paymentMethod: CashMovement['paymentMethod'], origin: CashMovement['origin'], extra: Partial<CashMovement> = {}): CashMovement =>
    ({ id: String(amount), date, amount, paymentMethod, origin, description: '', type: 'entrada', ...extra });
  const summary = summarizeDay('2026-11-25', new Date('2026-11-25T22:00:00Z'), {
    sales: [
      sale('pix', 30, 'Pix'),
      sale('fiado', 100, 'Fiado', { creditAmount: 80 }),
      sale('fp', 80, 'Farmácia Popular'),
      sale('ontem', 45, 'Pix', { date: '2026-11-25T01:00:00Z', refunds: [{
        id: 'devolucao', date, reason: '', items: [], returnedCredit: 0, amount: 15, cashImpact: -15,
      }] }),
    ],
    movements: [
      movement(30, 'Pix', 'venda'),
      movement(20, 'Débito', 'venda'),
      movement(10, 'Dinheiro', 'pagamento_cliente'),
      movement(80, 'Farmácia Popular', 'farmacia_popular'),
      movement(50, 'Pix', 'farmacia_popular'),
      movement(15, 'Pix', 'estorno', { type: 'saída' }),
      movement(99, 'Pix', 'venda', { date: '2026-11-25T22:00:01Z' }),
    ],
    customerPayments: [{ date, affectedSales: [{ saleId: 'fiado', amountApplied: 10 }] } as CustomerPayment],
    payables: [
      { id: 'agua', description: 'Água', dueDate: '2026-12-02', createdAt: date, status: 'pendente', amount: 48 } as PayableAccount,
      { id: 'luz', description: 'Luz', dueDate: '2026-12-03', createdAt: date, status: 'pendente', amount: 20 } as PayableAccount,
    ],
  });
  const original = [{ id: '2026-11-25', closedAt: date, pendingSync: true, syncAt: null, summary }];
  const encoded = closingCodec.encode(original);
  assert.deepEqual(encoded[0].summary.received[0], { method: 'Débito', value: 20 });
  assert.deepEqual(closingCodec.decode(JSON.parse(JSON.stringify(encoded))), original);
  assert.deepEqual(closingCodec.decode(original), original);
  assert.deepEqual(summary, {
    salesTotal: 210, refundsTotal: 15, exits: 15, fiado: 70, fpExpected: 80, fpReceived: 50,
    received: [['Débito', 20], ['Dinheiro', 10], ['Pix', 80]],
    payablesDue: [{ id: 'agua', description: 'Água', dueDate: '2026-12-02', amount: 48 }],
  });
  assert.equal(closingTemplateParameters({
    id: '2026-11-25', closedAt: date, pendingSync: true, syncAt: null, summary,
  }).length, 10);
});
