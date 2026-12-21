import type { InvoiceImport, InvoiceImportItem, InventoryMovement, Product, ProductBatch } from '../types';
import { type InvoiceDraft, matchInvoiceProduct, normalizeBarcode } from './nfe';
import { DEFAULT_MIN_STOCK, localDate, money, quantity, refreshProduct, requireNumber, validDate } from './stock';
import { createId } from './id';

export function validateInvoiceItem(item: InvoiceImportItem, product?: Product): void {
  if (!item.description?.trim()) throw new Error('Informe o nome de todos os produtos.');
  const qty = requireNumber(item.quantity, `${item.description}: quantidade`, true);
  const factor = requireNumber(item.conversionFactor, `${item.description}: fator de conversão`, true);
  if (!Number.isInteger(factor) || (item.entryType === 'normal' && factor !== 1)) throw new Error(`${item.description}: confira o fator de conversão.`);
  requireNumber(item.salePrice, `${item.description}: preço de venda`, true);
  requireNumber(item.totalValue, `${item.description}: custo total`);
  if (!Number.isInteger(quantity(qty * factor))) throw new Error(`${item.description}: a entrada deve resultar em unidades inteiras de venda.`);
  if (product && product.batches?.some(b => (b.availableQuantity ?? b.quantity) > 0)
      && (product.saleUnit || 'Unidade').toLowerCase() !== (item.saleUnit || item.unit || 'Unidade').toLowerCase()) {
    throw new Error(`${item.description}: não altere a unidade de venda de um produto com saldo. Vincule à apresentação correta ou crie outro cadastro.`);
  }
  const batches = item.batches?.length ? item.batches : [{ quantity: qty, expirationDate: item.expirationDate, manufactureDate: item.manufactureDate }];
  let sum = 0;
  for (const batch of batches) {
    sum += requireNumber(batch.quantity, `${item.description}: quantidade do lote`, true);
    if (!Number.isInteger(quantity(batch.quantity * factor))) throw new Error(`${item.description}: lote com fração de unidade de venda.`);
    if (batch.expirationDate && !validDate(batch.expirationDate)) throw new Error(`${item.description}: validade inválida.`);
    if (batch.manufactureDate && !validDate(batch.manufactureDate)) throw new Error(`${item.description}: fabricação inválida.`);
    if (batch.expirationDate && batch.manufactureDate && batch.expirationDate < batch.manufactureDate) throw new Error(`${item.description}: validade anterior à fabricação.`);
  }
  if (Math.abs(sum - qty) > 0.000001) throw new Error(`${item.description}: soma dos lotes (${quantity(sum)}) diferente da quantidade comprada (${qty}). Confira a unidade comercial da nota.`);
}

/** Build one complete import. No side effects: a bad last row leaves every earlier row untouched. */
export function prepareInvoiceImport(draft: InvoiceDraft, products: Product[], invoices: InvoiceImport[], user: string, now = new Date()) {
  const key = draft.accessKey.trim();
  if (!key || (!key.startsWith('MANUAL-') && !/^\d{44}$/.test(key))) throw new Error('Chave da nota inválida.');
  if (invoices.some(i => i.accessKey === key)) throw new Error('Esta nota já foi registrada. Nenhum estoque foi alterado.');
  const active = draft.items.filter(i => i.status !== 'ignorado');
  if (!active.length) throw new Error('Selecione ao menos um item para importar.');
  let next = [...products];
  const movements: InventoryMovement[] = [];
  const importedItems: InvoiceImportItem[] = [];
  for (const item of draft.items) {
    if (item.status === 'ignorado') { importedItems.push(item); continue; }
    let product = item.linkedProductId ? next.find(p => p.id === item.linkedProductId) : matchInvoiceProduct(item, next, draft.supplierCNPJ);
    if (item.linkedProductId && !product) throw new Error(`Produto vinculado não encontrado: ${item.description}.`);
    validateInvoiceItem(item, product);
    const id = product?.id || createId('produto');
    const factor = item.conversionFactor;
    const saleUnit = item.saleUnit || item.unit || 'Unidade';
    if (!product) {
      product = { id, name: item.description.trim(), barcode: normalizeBarcode(item.barcode), manufacturer: item.manufacturer || '',
        defaultSupplier: draft.supplierName, salePrice: item.salePrice!, minStock: DEFAULT_MIN_STOCK, minStockConfigured: true, status: 'ativo', active: true,
        saleType: item.entryType, purchaseUnit: item.purchaseUnit || item.unit, saleUnit, conversionFactor: factor, batches: [] };
    }
    const sourceBatches = item.batches?.length ? item.batches : [{ quantity: item.quantity,
      batchNumber: item.batchNumber, expirationDate: item.expirationDate, manufactureDate: item.manufactureDate }];
    let allocatedCost = 0;
    const batches: ProductBatch[] = sourceBatches.map((b, index) => {
      const totalCost = index === sourceBatches.length - 1 ? money(item.totalValue - allocatedCost) : money(item.totalValue * b.quantity / item.quantity);
      allocatedCost = money(allocatedCost + totalCost);
      const availableQuantity = quantity(b.quantity * factor);
      const batchId = createId('lote');
      movements.push({ id: createId('mov'), date: now.toISOString(), productId: id, productName: product!.name, type: 'Entrada',
        quantity: availableQuantity, batchNumber: b.batchNumber, user, notes: `NF ${draft.number} | ${key} | ${b.quantity} ${item.purchaseUnit} × ${factor}` });
      return { id: batchId, productId: id, batchNumber: b.batchNumber || '', quantity: availableQuantity, availableQuantity,
        purchasedQuantity: b.quantity, purchaseQuantity: b.quantity, batchQuantity: b.quantity, conversionFactor: factor, unitsPerPackage: factor,
        purchaseUnit: item.purchaseUnit || item.unit, saleUnit, totalCost, unitCost: totalCost / availableQuantity, costPrice: totalCost / availableQuantity,
        entryDate: localDate(now), expirationDate: b.expirationDate || '', manufactureDate: b.manufactureDate || '',
        supplier: draft.supplierName, source: key, status: 'ativo', notes: `NF ${draft.number} | ${key}` };
    });
    const supplierCodes = [...(product.supplierCodes || [])];
    if (draft.supplierCNPJ && item.invoiceProductCode && !supplierCodes.some(s => s.cnpj === draft.supplierCNPJ && s.code === item.invoiceProductCode)) {
      supplierCodes.push({ cnpj: draft.supplierCNPJ, code: item.invoiceProductCode });
    }
    const updated = refreshProduct({ ...product, supplierCodes, salePrice: money(item.salePrice!), price: money(item.salePrice!),
      purchaseUnit: item.purchaseUnit, saleUnit, saleType: item.entryType, conversionFactor: factor, unitsPerPackage: factor,
      saleMode: item.entryType === 'fractioned' ? 'cartela' : 'normal', productType: item.entryType === 'fractioned' ? 'cartela' : 'normal',
      batches: [...product.batches, ...batches] }, localDate(now));
    next = next.some(p => p.id === id) ? next.map(p => p.id === id ? updated : p) : [...next, updated];
    importedItems.push({ ...item, linkedProductId: id, status: 'importado', finalStockQuantity: quantity(item.quantity * factor) });
  }
  const invoice: InvoiceImport = { id: createId('nfe'), accessKey: key, number: draft.number, series: draft.series,
    issueDate: draft.issueDate, supplierName: draft.supplierName, supplierCNPJ: draft.supplierCNPJ,
    totalValue: draft.totalValue, importedCost: money(active.reduce((sum, i) => sum + i.totalValue, 0)),
    importedAt: now.toISOString(), status: active.length < draft.items.length ? 'parcial' : 'importada', items: importedItems, responsible: user };
  return { products: next, invoice, movements };
}
