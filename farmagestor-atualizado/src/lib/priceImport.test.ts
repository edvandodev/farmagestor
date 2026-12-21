import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product, Customer, Sale } from '../types';
import { planPrices } from './priceImport';

const product = { id: 'a', name: 'Produto', barcode: '001', externalCode: '123', salePrice: 10, stock: 4, batches: [] } as Product;
const customer = { id: 'c', pendingAmount: 33, totalPaid: 6 } as Customer;
const sale: Sale = {
  id: 'n', date: '2026-12-01', customerId: 'c', responsible: 'Teste',
  paymentMethod: 'Fiado', status: 'pago_parcial', subtotal: 20, discount: 2, fee: 1, total: 19,
  amountPaidNow: 4, paidAmount: 6, remainingAmount: 13, creditAmount: 15,
  items: [{ productId: 'a', productName: 'Produto', quantity: 2, unitPrice: 10, totalPrice: 20 }],
};
const source = { products: [product], customers: [customer], sales: [sale] };
const fields = { barcode: 'ean', name: 'nome', externalCode: 'codigo', salePrice: 'valor' };
const row = { ean: '001', valor: 'R$ 12,25', estoque: 500 };

test('reajuste mantém estoque, entrada, pagamentos, desconto, taxa e saldo anterior do cliente', () => {
  const plan = planPrices(source, [row], fields, true);
  assert.deepEqual(plan.updatedProducts, [{ ...product, salePrice: 12.25, price: 12.25 }]);
  assert.deepEqual(plan.updatedCustomers, [{ ...customer, pendingAmount: 37.5 }]);
  assert.deepEqual(plan.updatedSales, [{ ...sale, subtotal: 24.5, total: 23.5, creditAmount: 19.5, remainingAmount: 17.5,
    items: [{ ...sale.items[0], unitPrice: 12.25, totalPrice: 24.5 }] }]);
  const again = planPrices({ products: plan.updatedProducts, customers: plan.updatedCustomers, sales: plan.updatedSales }, [row], fields, true);
  assert.equal(again.changed + again.noteCount, 0);
  assert.equal(planPrices(source, [row], fields, false).updatedSales, source.sales);
});

test('ignora preço inválido, códigos conflitantes, linhas duplicadas e nomes ambíguos', () => {
  for (const rows of [[row, row], [{ ...row, codigo: '9' }], [{ ...row, ean: '2', nome: 'Produto' }],
    ...['', '0', '-1', '1.2,50', 'abc'].map(valor => [{ ...row, valor }])]) {
    assert.equal(planPrices(source, rows, fields, true).ignored, rows.length);
  }
  const named = [{ nome: 'produto', valor: 11 }];
  assert.equal(planPrices(source, named, fields, true).changed, 1);
  assert.equal(planPrices({ ...source, products: [product, { ...product, id: 'b' }] }, named, fields, true).ignored, 1);
  assert.equal(planPrices(source, [{ codigo: 123, valor: 11 }], fields, true).changed, 1);
});

test('protege notas pagas, canceladas, estornadas e reduções abaixo do já pago', () => {
  const sales = (['pago','cancelado','estorno_parcial'] as const).map(status => ({ ...sale, status }));

  assert.deepEqual(planPrices({ ...source, sales }, [row], fields, true).updatedSales, sales);
  const blocked = planPrices(source, [{ ...row, valor: 3 }], fields, true);
  assert.equal(blocked.noteCount, 0);
  assert.equal(blocked.updatedCustomers[0], customer);
  const paid = planPrices(source, [{ ...row, valor: 3.5 }], fields, true);
  assert.equal(paid.updatedSales[0].status, 'pago');
  assert.equal(paid.updatedCustomers[0].pendingAmount, 20);
});
