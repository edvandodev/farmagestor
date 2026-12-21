import type { Sale } from '../types';

export function saleReference(sale: Pick<Sale, 'id'>): string {
  return sale.id.replace(/^venda_/i, '').replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase();
}

export function matchesSaleReference(sale: Pick<Sale, 'id'>, input: string): boolean {
  const code = input.trim().replace(/^(?:ref\.?\s*|venda\s+#?\s*|#\s*)/i, '').toUpperCase();
  return Boolean(code) && (code === saleReference(sale) || code === sale.id.toUpperCase());
}
