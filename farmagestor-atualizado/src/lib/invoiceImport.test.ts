import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareInvoiceImport } from './invoiceImport';
import type { InvoiceDraft } from './nfe';

test('importação prepara produto, lotes, movimentos e nota para salvar', () => {
  const draft: InvoiceDraft = {
    accessKey: '12345678901234567890123456789012345678901234',
    number: '123',
    series: '1',
    issueDate: '2026-10-01',
    supplierName: 'Fornecedor',
    supplierCNPJ: '12345678000199',
    totalValue: 20,
    items: [{
      id: 'item-xml-1', invoiceProductCode: 'ABC', barcode: '', description: 'Produto de teste',
      unit: 'Unidade', quantity: 2, unitValue: 10, totalValue: 20, salePrice: 13.5,
      entryType: 'normal', purchaseUnit: 'Unidade', saleUnit: 'Unidade', conversionFactor: 1,
      finalStockQuantity: 2, batchNumber: 'LOTE-1', expirationDate: '2027-10-01', manufactureDate: '',
      batches: [{ batchNumber: 'LOTE-1', quantity: 2, expirationDate: '2027-10-01', manufactureDate: '' }],
      status: 'pendente',
    }],
  };

  const result = prepareInvoiceImport(draft, [], [], 'Operador', new Date('2026-10-01T12:00:00.000Z'));
  const product = result.products[0];

  assert.equal(result.products.length, 1);
  assert.equal(product.name, 'Produto de teste');
  assert.equal(product.batches.length, 1);
  assert.equal(product.batches[0].batchNumber, 'LOTE-1');
  assert.equal(product.batches[0].availableQuantity, 2);
  assert.equal(result.movements.length, 1);
  assert.equal(result.movements[0].type, 'Entrada');
  assert.equal(result.invoice.accessKey, draft.accessKey);
  assert.equal(result.invoice.items[0].linkedProductId, product.id);
  assert.equal(result.invoice.items[0].status, 'importado');
  assert.ok([product.id, product.batches[0].id, result.movements[0].id, result.invoice.id].every(Boolean));
});