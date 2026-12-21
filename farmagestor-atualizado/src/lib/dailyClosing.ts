import { paymentLabel } from './paymentLabel';
import type { CashMovement, CustomerPayment, PayableAccount, Sale } from '../types';
import { money } from './stock';

export const closingTime = '19:00';
export const closingTimeZone = 'America/Sao_Paulo';
const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: closingTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const closingDay = (date: Date) => dayFormatter.format(date);
export const closingCutoff = (day: string) => new Date(day + 'T' + closingTime + ':00-03:00');

function shiftDay(day: string, days: number) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dueClosingDay(now: Date, enabledAt: string) {
  const today = closingDay(now);
  const due = now >= closingCutoff(today) ? today : shiftDay(today, -1);
  return Date.parse(enabledAt) <= closingCutoff(due).getTime() ? due : null;
}

type DailySources = { sales: Sale[]; movements: CashMovement[]; customerPayments: CustomerPayment[]; payables: PayableAccount[] };
export function summarizeDay(day: string, through: Date, { sales, movements, customerPayments, payables }: DailySources) {
  const from = Date.parse(day + 'T00:00:00-03:00');
  const until = Math.min(through.getTime(), Date.parse(shiftDay(day, 1) + 'T00:00:00-03:00') - 1);
  const inPeriod = (date: string) => Date.parse(date) >= from && Date.parse(date) <= until;
  const received = new Map<string, number>();
  let exits = 0;
  let fpReceived = 0;
  for (const movement of movements) {
    if (!inPeriod(movement.date)) continue;
    if (movement.origin === 'farmacia_popular') {
      // A dispensing record is informational. Only settlement and its reversal affect cash.
      const isSettlement = movement.type === 'saída' || movement.paymentMethod === 'Pix' || /recebido/i.test(movement.description);
      if (!isSettlement) continue;
      fpReceived += movement.type === 'entrada' ? movement.amount : -movement.amount;
    }
    if (movement.type === 'saída') {
      exits += movement.amount;
    } else if (movement.type === 'entrada') {
      const method = movement.paymentMethod === 'Fiado' ? 'Entrada de venda a prazo' : movement.paymentMethod || 'Sem forma registrada';
      received.set(method, money((received.get(method) ?? 0) + movement.amount));
    }
  }

  let salesTotal = 0;
  let refundsTotal = 0;
  let fpExpected = 0;
  let fiado = 0;
  const applied = new Map<string, number>();
  for (const payment of customerPayments) {
    if (!inPeriod(payment.date)) continue;
    for (const portion of payment.affectedSales ?? []) {
      applied.set(portion.saleId, (applied.get(portion.saleId) ?? 0) + portion.amountApplied);
    }
  }
  for (const sale of sales) {
    const todaySale = inPeriod(sale.date);
    const refunds = (sale.refunds ?? []).filter(refund => inPeriod(refund.date));
    for (const refund of refunds) refundsTotal += refund.amount;
    if (!todaySale || (sale.status === 'cancelado' && !sale.refunds?.length)) continue;
    salesTotal += sale.total + (sale.farmaciaPopular?.customerSupplement ?? 0);
    if (sale.paymentMethod === 'Farmácia Popular') fpExpected += sale.total;
    if (sale.paymentMethod === 'Fiado') {
      const initialDebt = sale.creditAmount ?? (sale.amountPaidNow !== undefined ? sale.total - sale.amountPaidNow : undefined);
      const creditRefund = refunds.reduce((total, refund) => total + refund.returnedCredit, 0);
      fiado += Math.max(0, initialDebt === undefined
        ? (sale.status === 'pago' || sale.status === 'cancelado' ? 0 : sale.remainingAmount ?? sale.total - (sale.paidAmount ?? 0))
        : initialDebt - (applied.get(sale.id) ?? 0) - creditRefund);
    }
  }

  const payablesDue = payables
    .filter(account => Date.parse(account.createdAt) <= until
      && (account.status !== 'pago' || (account.paymentDate ?? '') > day)
      && account.dueDate <= shiftDay(day, 7))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map(({ id, description, dueDate, amount }) => ({ id, description, dueDate, amount }));

  return {
    salesTotal: money(salesTotal), refundsTotal: money(refundsTotal), exits: money(exits),
    fiado: money(fiado), fpExpected: money(fpExpected), fpReceived: money(fpReceived),
    received: [...received].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')),
    payablesDue,
  };
}

export type DailyClosing = {
  id: string;
  closedAt: string;
  syncAt: string | null;
  pendingSync: boolean;
  summary: ReturnType<typeof summarizeDay>;
};

// Firestore cannot store arrays directly inside arrays. Keep local backups compatible.
export const closingCodec = {
  encode: (items: DailyClosing[]) => items.map(item => ({
    ...item, summary: { ...item.summary, received: item.summary.received.map(([method, value]) => ({ method, value })) },
  })),
  decode: (items: DailyClosing[]): DailyClosing[] => items.map(item => ({
    ...item, summary: { ...item.summary, received: item.summary.received.map(
      (entry: [string, number] | { method: string; value: number }): [string, number] =>
        Array.isArray(entry) ? entry : [entry.method, entry.value],
    ) },
  })),
};

export function closingTemplateParameters(closing: DailyClosing) {
  const { summary } = closing;
  const checked = closing.syncAt
    ? new Date(closing.syncAt).toLocaleString('pt-BR', { timeZone: closingTimeZone, dateStyle: 'short', timeStyle: 'short' })
    : 'sem confirmação';
  return [
    closing.id.split('-').reverse().join('/'),
    currency.format(summary.salesTotal),
    currency.format(summary.refundsTotal),
    (summary.received.map(([method, value]) => `${paymentLabel(method)} ${currency.format(value)}`).join(' · ') || 'Nenhuma entrada'),
    currency.format(summary.exits),
    currency.format(summary.fiado),
    `${summary.payablesDue.length} · ${currency.format(summary.payablesDue.reduce((sum, account) => sum + account.amount, 0))}`,
    currency.format(summary.fpExpected),
    currency.format(summary.fpReceived),
    closing.pendingSync ? `${checked} (há pendências)` : checked,
  ];
}
