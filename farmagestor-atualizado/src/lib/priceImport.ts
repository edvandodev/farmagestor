import type { Customer, Product, Sale } from '../types';
import { pendingFiadoBalance } from './cashflow';
import { money } from './stock';

type Snapshot = { products: Product[]; customers: Customer[]; sales: Sale[] };
type Row = Record<string, unknown>;
type Mapping = Record<string, string>;
const key = (value: unknown) => String(value ?? '').trim().toLowerCase();

function price(value: unknown) {
  const text = String(value ?? '').trim().replace(/^R\$\s*/i, '');
  if (typeof value !== 'number' && !/^(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(text)) return NaN;
  const result = money(Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text));
  return Number.isSafeInteger(Math.round(result * 100)) && result > 0 ? result : NaN;
}

export function planPrices(source: Snapshot, rows: Row[], mapping: Mapping, includeCredit: boolean) {
  const { products, customers, sales } = source;
  function index(field: 'barcode' | 'externalCode' | 'name') {
    const lookup = new Map<string, Product | null>();
    for (const product of products) {
      const id = key(product[field]);
      if (id) lookup.set(id, lookup.has(id) ? null : product);
    }
    return lookup;
  }
  const barcode = index('barcode'), external = index('externalCode'), name = index('name');
  const seen = new Set<string>();
  const repeated = new Set<string>();
  const lines = rows.map(row => {
    const read = (field: string) => mapping[field] ? row[mapping[field]] : undefined;
    const bar = key(read('barcode')), code = key(read('externalCode'));
    const label = String(read('name') || bar || code || 'Sem identificação');
    const product = bar ? barcode.get(bar) : code ? external.get(code) : name.get(key(read('name')));
    const next = price(read('salePrice'));
    let issue = '';
    if (product === null) issue = 'Cadastro ambíguo';
    else if (!product) issue = 'Não encontrado';
    else if (code && bar && external.get(code) !== product && (external.has(code) || key(product.externalCode))) issue = 'Códigos divergentes';
    else {
      if (seen.has(product.id)) repeated.add(product.id);
      seen.add(product.id);
      if (!Number.isFinite(next)) issue = 'Preço inválido';
    }
    return { label, product, next, issue };
  });
  const prices = new Map<string, number>();
  for (const line of lines) {
    if (!line.product || line.issue) continue;
    if (repeated.has(line.product.id)) line.issue = 'Repetido na planilha';
    else prices.set(line.product.id, line.next);
  }
  let changed = 0;
  const updatedProducts = products.map(p => {
    const salePrice = prices.get(p.id);
    if (salePrice === undefined || salePrice === p.salePrice) return p;
    changed++;
    return { ...p, salePrice, price: salePrice };
  });

  const balances = new Map(customers.map(c => [c.id, c.pendingAmount]));
  const notes: { sale: Sale; before: number; after: number; issue: string }[] = [];
  const updatedSales = includeCredit ? sales.map(sale => {
    const before = pendingFiadoBalance(sale);
    if (!before) return sale;
    let delta = 0;
    const items = sale.items.map(item => {
      const unitPrice = prices.get(item.productId);
      if (unitPrice === undefined || unitPrice === item.unitPrice) return item;
      const totalPrice = money(item.quantity * unitPrice);
      delta = money(delta + totalPrice - item.totalPrice);
      return { ...item, unitPrice, totalPrice };
    });
    if (!items.some((item, i) => item !== sale.items[i])) return sale;
    const after = money(before + delta);
    const customerId = sale.customerId ?? '';
    const balance = money(Number(balances.get(customerId)) + delta);
    const subtotal = money(sale.subtotal + delta);
    const total = money(sale.total + delta);
    const issue = sale.refunds?.length || sale.status === 'estorno_parcial' ? 'Com estorno'
      : !Number.isFinite(balance) || balance < 0 ? 'Confira o saldo do cliente'
      : ![after, subtotal, total].every(Number.isFinite) || after < 0 || subtotal < (sale.discount || 0)
        || after > total ? 'Confira pagamentos e descontos' : '';
    notes.push({ sale, before, after, issue });
    if (issue) return sale;
    balances.set(customerId, balance);
    return {
      ...sale, items, subtotal, total, remainingAmount: after,
      ...(sale.creditAmount != null ? { creditAmount: money(sale.creditAmount + delta) } : {}),
      status: after === 0 ? 'pago' as const : sale.status,
    };
  }) : sales;
  const updatedCustomers = customers.map(c => {
    const pendingAmount = balances.get(c.id)!;
    return pendingAmount === c.pendingAmount ? c : { ...c, pendingAmount };
  });
  const applied = notes.filter(n => !n.issue);
  return {
    source, includeCredit, lines, changed, ignored: lines.length - prices.size, notes,
    noteCount: applied.length, difference: money(applied.reduce((sum, n) => sum + n.after - n.before, 0)),
    updatedProducts, updatedCustomers, updatedSales,
  };
}
export type PricePlan = ReturnType<typeof planPrices>;
