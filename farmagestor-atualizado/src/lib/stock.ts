import type { Product, ProductBatch, SaleItem } from '../types';

export const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export const quantity = (value: number) => Math.round(value * 1e6) / 1e6;
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && localDate(date) === value;
}
export function requireNumber(value: unknown, label: string, positive = false): number {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || (positive ? n <= 0 : n < 0)) {
    throw new Error(`${label}: informe um número ${positive ? 'maior que zero' : 'igual ou maior que zero'}.`);
  }
  return n;
}
export const batchQuantity = (batch: ProductBatch) => Math.max(0, Number(batch.availableQuantity ?? batch.quantity) || 0);
export const isExpired = (batch: Pick<ProductBatch, 'expirationDate' | 'status'>, today = localDate()) =>
  batch.status === 'vencido' || Boolean(batch.expirationDate && (!validDate(batch.expirationDate) || batch.expirationDate < today));
export const isSellableBatch = (batch: ProductBatch, today = localDate()) =>
  batchQuantity(batch) > 0 && batch.status !== 'esgotado' && !isExpired(batch, today);
export const availableStock = (product: Product, today = localDate()) =>
  quantity((product.batches || []).reduce((sum, b) => sum + (isSellableBatch(b, today) ? batchQuantity(b) : 0), 0));

export const DEFAULT_MIN_STOCK = 1;

export function minimumStock(product: Product): number {
  // Cadastros anteriores à mudança passam a usar o novo padrão.
  return product.minStockConfigured ? product.minStock : DEFAULT_MIN_STOCK;
}

export function isOutOfStock(product: Product, stock = availableStock(product)): boolean {
  return product.active !== false && product.status !== 'inativo' && stock === 0;
}

export function refreshProduct(product: Product, today = localDate()): Product {
  const batches = (product.batches || []).map(b => {
    const qty = batchQuantity(b);
    return { ...b, quantity: qty, availableQuantity: qty,
      status: (qty === 0 ? 'esgotado' : isExpired(b, today) ? 'vencido' : 'ativo') as ProductBatch['status'] };
  });
  const stock = availableStock({ ...product, batches }, today);
  const inactive = product.active === false || product.status === 'inativo';
  const status = inactive ? 'inativo' : stock === 0
    ? (batches.some(b => batchQuantity(b) > 0 && isExpired(b, today)) ? 'vencido' : 'atencao')
    : stock <= minimumStock(product) ? 'estoque_baixo' : 'ativo';
  const costTotal = batches.reduce((sum, b) => sum + (isSellableBatch(b, today) ? batchQuantity(b) * (b.unitCost ?? b.costPrice ?? 0) : 0), 0);
  const costPrice = stock > 0 ? costTotal / stock : product.costPrice ?? 0;
  return { ...product, batches, stock, status, costPrice, precoCusto: costPrice, cost: costPrice };
}

/** Plan the complete FEFO deduction before changing any application state. */
export function deductStock(products: Product[], items: SaleItem[], today = localDate()) {
  if (!items.length) throw new Error('Adicione um produto à venda.');
  const next = new Map(products.map(p => [p.id, p]));
  const allocations: Array<{ productId: string; batchId: string; quantity: number; unitCost: number }> = [];
  const pricedItems = items.map(item => {
    const qty = requireNumber(item.quantity, 'Quantidade', true);
    if (!Number.isInteger(qty)) throw new Error('Venda apenas unidades inteiras da unidade cadastrada.');
    const price = requireNumber(item.unitPrice, 'Preço de venda');
    const product = next.get(item.productId);
    if (!product || product.active === false || product.status === 'inativo') throw new Error(`Produto indisponível: ${item.productName}.`);
    if (availableStock(product, today) < qty) throw new Error(`Estoque disponível insuficiente para ${product.name}. Confira os lotes e a validade.`);
    let remaining = qty;
    let totalCost = 0;
    const batches = [...product.batches].sort((a, b) =>
      (a.expirationDate || '9999-12-31').localeCompare(b.expirationDate || '9999-12-31') || a.entryDate.localeCompare(b.entryDate));
    const changed = batches.map(b => {
      if (!remaining || !isSellableBatch(b, today)) return b;
      const used = Math.min(remaining, batchQuantity(b));
      remaining = quantity(remaining - used);
      const unitCost = b.unitCost ?? b.costPrice ?? 0;
      totalCost += used * unitCost;
      allocations.push({ productId: product.id, batchId: b.id, quantity: used, unitCost });
      const left = quantity(batchQuantity(b) - used);
      return { ...b, quantity: left, availableQuantity: left, status: left ? b.status : 'esgotado' as const };
    });
    next.set(product.id, refreshProduct({ ...product, batches: changed }, today));
    return { ...item, productName: product.name, quantity: qty, unitPrice: price, totalPrice: money(qty * price),
      costPrice: totalCost / qty, totalCost: money(totalCost),
      ...(item.totalGovernmentRepasse !== undefined ? { estimatedProfit: money(item.totalGovernmentRepasse - totalCost) } : {}) };
  });
  return { products: products.map(p => next.get(p.id)!), items: pricedItems, allocations };
}
