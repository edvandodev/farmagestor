import { paymentLabel } from './paymentLabel';
import { availableStock, minimumStock } from './stock';
import * as XLSX from 'xlsx';
import { Product, ProductBatch, Sale, SaleItem } from '../types';

function timestampForFileName() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function safeSheetName(name: string) {
  return name.replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31).trim() || 'Dados';
}

function normalizeValue(value: unknown) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return value as string | number | boolean;
}

function normalizeRows(rows: unknown): Record<string, unknown>[] {
  const source = Array.isArray(rows) ? rows : [rows];

  if (source.length === 0) {
    return [{ aviso: 'Sem registros' }];
  }

  return source.map((item) => {
    if (!item || typeof item !== 'object') {
      return { valor: normalizeValue(item) };
    }

    return Object.fromEntries(
      Object.entries(item as Record<string, unknown>).map(([key, value]) => [key, normalizeValue(
        typeof value === 'string' && (key === 'paymentMethod' || (key === 'description' && 'origin' in item))
          ? paymentLabel(value) : value,
      )]),
    );
  });
}

const totalProductStock = availableStock;

function buildProductRows(products: Product[]) {
  return products.map((product) => ({
    id: product.id,
    nome: product.name,
    codigo_barras: product.barcode,
    fabricante: product.manufacturer || '',
    fornecedor_padrao: product.defaultSupplier || '',
    preco_venda: product.salePrice,
    estoque_minimo: minimumStock(product),
    estoque_total: totalProductStock(product),
    status: product.status,
    tipo_venda: product.saleType,
    unidade_compra: product.purchaseUnit,
    unidade_venda: product.saleUnit,
    fator_conversao: product.conversionFactor,
    farmacia_popular: product.isFarmaciaPopular ? 'Sim' : 'Não',
    repasse_farmacia_popular: product.fpGovernmentRepasse || product.farmaciaPopularData?.governmentRepasseValue || '',
  }));
}

function buildBatchRows(products: Product[]) {
  return products.flatMap((product) =>
    (product.batches || []).map((batch: ProductBatch) => ({
      produto_id: product.id,
      produto_nome: product.name,
      lote_id: batch.id,
      lote: batch.batchNumber || '',
      quantidade_comprada: batch.purchasedQuantity ?? batch.quantity,
      quantidade_disponivel: batch.availableQuantity ?? batch.quantity,
      unidade_compra: batch.purchaseUnit || '',
      unidade_venda: batch.saleUnit || '',
      fator_conversao: batch.conversionFactor || '',
      entrada: batch.entryDate || '',
      validade: batch.expirationDate || '',
      custo_total: batch.totalCost || '',
      custo_unitario: batch.unitCost || batch.costPrice || '',
      fornecedor: batch.supplier || '',
      status: batch.status,
      observacoes: batch.notes || '',
    })),
  );
}

function buildSaleRows(sales: Sale[]) {
  return sales.map((sale) => ({
    id: sale.id,
    data: sale.date,
    cliente_id: sale.customerId || '',
    cliente_nome: sale.customerName || '',
    subtotal: sale.subtotal,
    desconto: sale.discount,
    taxa: sale.fee || 0,
    total: sale.total,
    forma_pagamento: paymentLabel(sale.paymentMethod),
    status: sale.status,
    responsavel: sale.responsible,
    valor_pago: sale.paidAmount ?? '',
    valor_restante: sale.remainingAmount ?? '',
    valor_pago_agora: sale.amountPaidNow ?? '',
    valor_a_prazo: sale.creditAmount ?? sale.remainingAmount ?? '',
    itens: JSON.stringify(sale.items || []),
    farmacia_popular: sale.farmaciaPopular ? JSON.stringify(sale.farmaciaPopular) : '',
  }));
}

function buildSaleItemRows(sales: Sale[]) {
  return sales.flatMap((sale) =>
    (sale.items || []).map((item: SaleItem) => ({
      venda_id: sale.id,
      data: sale.date,
      produto_id: item.productId,
      produto_nome: item.productName,
      quantidade: item.quantity,
      preco_unitario: item.unitPrice,
      total_item: item.totalPrice,
      custo_total: item.totalCost || '',
      lucro_estimado: item.estimatedProfit || '',
    })),
  );
}

function buildDatasets(system: any) {
  const products = (system.products || []) as Product[];
  const sales = (system.sales || []) as Sale[];

  return [
    { label: 'Produtos', rows: buildProductRows(products) },
    { label: 'Lotes', rows: buildBatchRows(products) },
    { label: 'Clientes', rows: system.customers || [] },
    { label: 'Vendas', rows: buildSaleRows(sales) },
    { label: 'Itens das vendas', rows: buildSaleItemRows(sales) },
    { label: 'Pagamentos clientes', rows: system.customerPayments || [] },
    { label: 'Movimentos caixa', rows: system.movements || [] },
    { label: 'Movimentos estoque', rows: system.inventoryMovements || [] },
    { label: 'Receitas', rows: system.recipes || [] },
    { label: 'Notas fiscais', rows: system.invoices || [] },
    { label: 'Caixa atual', rows: system.cashRegister || {} },
    { label: 'Configuracoes', rows: system.settings || {} },
  ];
}

export function exportAllDataAsXlsx(system: any) {
  const workbook = XLSX.utils.book_new();

  buildDatasets(system).forEach((dataset) => {
    const worksheet = XLSX.utils.json_to_sheet(normalizeRows(dataset.rows));
    XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName(dataset.label));
  });

  XLSX.writeFile(workbook, `farmagestor-backup-${timestampForFileName()}.xlsx`, { compression: true });
}

export function exportAllDataAsCsv(system: any) {
  const rows = buildDatasets(system).flatMap((dataset) =>
    normalizeRows(dataset.rows).map((row) => ({ tabela: dataset.label, ...row })),
  );

  const worksheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ tabela: 'backup', aviso: 'Sem dados' }]);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `farmagestor-backup-${timestampForFileName()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
