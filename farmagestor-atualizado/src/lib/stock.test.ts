import test from 'node:test';
import assert from 'node:assert/strict';
import { availableStock, deductStock, isExpired, isOutOfStock, minimumStock, refreshProduct } from './stock';
import type { Product, ProductBatch, SaleItem } from '../types';

export const batch = (id: string, quantity: number, expirationDate = '', unitCost = 1): ProductBatch => ({
  id, productId: 'p', quantity, availableQuantity: quantity, expirationDate, unitCost, costPrice: unitCost,
  status: 'ativo', entryDate: '2026-01-01', purchasedQuantity: quantity, conversionFactor: 1,
  purchaseUnit: 'Unidade', saleUnit: 'Unidade', totalCost: quantity * unitCost,
});
export const product = (batches: ProductBatch[]): Product => ({ id: 'p', name: 'Teste', barcode: '7891234567895',
  salePrice: 10, minStock: 1, status: 'ativo', saleType: 'normal', saleUnit: 'Unidade', purchaseUnit: 'Unidade', conversionFactor: 1, batches });
const item = (quantity: number): SaleItem => ({ productId: 'p', productName: 'Teste', quantity, unitPrice: 10, totalPrice: quantity * 10 });

test('cadastros antigos usam mínimo de uma unidade e mantêm o alerta para saldo zerado', () => {
  const legacy = { ...product([batch('a', 2)]), minStock: 10 };
  assert.equal(minimumStock(legacy), 1);
  assert.equal(refreshProduct(legacy).status, 'ativo');

  const lastUnit = deductStock([legacy], [item(1)]).products[0];
  assert.equal(lastUnit.status, 'estoque_baixo');
  assert.equal(isOutOfStock(lastUnit), false);

  const soldOut = deductStock([lastUnit], [item(1)]).products[0];
  assert.equal(isOutOfStock(soldOut), true);
  assert.equal(isOutOfStock({ ...soldOut, active: false }), false);
  assert.equal(isOutOfStock({ ...soldOut, batches: [batch('restock', 1)] }), false);
});

test('mínimo salvo após a mudança afeta a indicação de estoque baixo', () => {
  const configured = { ...product([batch('a', 2)]), minStock: 10, minStockConfigured: true as const };
  assert.equal(minimumStock(configured), 10);
  assert.equal(refreshProduct(configured).status, 'estoque_baixo');
  assert.equal(isOutOfStock(configured), false);
});

test('validade inclui o dia inteiro e estoque ignora lotes vencidos/esgotados', () => {
  assert.equal(isExpired(batch('a', 2, '2026-10-01'), '2026-10-01'), false);
  assert.equal(availableStock(product([batch('a', 2, '2026-09-30'), batch('b', 3, '2026-10-01')]), '2026-10-01'), 3);
});
test('FEFO usa validade mais próxima e lotes sem validade por último; custo acompanha a baixa', () => {
  const original = product([batch('none', 8, '', 9), batch('late', 4, '2027-02-01', 4), batch('early', 2, '2026-12-01', 2), batch('expired', 9, '2026-01-01')]);
  const next = deductStock([original], [item(5)], '2026-10-01');
  assert.deepEqual(next.allocations.map(a => [a.batchId, a.quantity]), [['early', 2], ['late', 3]]);
  assert.equal(next.items[0].totalCost, 16);
  assert.equal(original.batches[2].quantity, 2);
  assert.equal(availableStock(next.products[0], '2026-10-01'), 9);
});
test('linhas repetidas não permitem vender mais que o saldo', () => {
  assert.throws(() => deductStock([product([batch('a', 3)])], [item(2), item(2)]), /insuficiente/);
});
test('rejeita quantidade inválida, fração e produto inativo', () => {
  for (const qty of [0, -1, NaN, Infinity, 1.5]) assert.throws(() => deductStock([product([batch('a', 3)])], [item(qty)]));
  assert.throws(() => deductStock([{ ...product([batch('a', 3)]), active: false }], [item(1)]), /indisponível/);
});
test('produto com um lote vencido e outro válido continua vendável', () => {
  const p = refreshProduct(product([batch('a', 3, '2026-01-01'), batch('b', 4, '2027-01-01')]), '2026-10-01');
  assert.equal(p.status, 'ativo');
  assert.equal(p.stock, 4);
});
