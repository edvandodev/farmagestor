import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesSaleReference, saleReference } from './saleReference';

const sale = { id: 'venda_5fbeb0fe-0b7a-4523-872d-517ba40d1ef4' };

test('o código do comprovante e a referência antiga localizam a mesma venda', () => {
  assert.equal(saleReference(sale), 'A40D1EF4');
  assert.equal(matchesSaleReference(sale, ' Venda #a40d1ef4 '), true);
  assert.equal(matchesSaleReference(sale, `Ref. ${sale.id}`), true);
  assert.equal(matchesSaleReference(sale, 'A40D'), false);
  assert.equal(matchesSaleReference(sale, ''), false);
});
