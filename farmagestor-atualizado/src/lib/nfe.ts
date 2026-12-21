import { money, requireNumber, validDate } from './stock';
import type { InvoiceImportItem, Product } from '../types';
import { createId } from './id';

export type InvoiceDraft = {
  accessKey: string; number: string; series: string; issueDate: string;
  supplierName: string; supplierCNPJ: string; totalValue: number;
  items: InvoiceImportItem[]; warnings?: string[];
};
export function normalizeBarcode(value: unknown): string {
  const code = String(value ?? '').trim();
  return /^\d{8}$|^\d{12,14}$/.test(code) && !/^0+$/.test(code) ? code : '';
}
export function matchInvoiceProduct(item: InvoiceImportItem, products: Product[], supplierCNPJ: string): Product | undefined {
  const code = normalizeBarcode(item.barcode);
  const byBarcode = code ? products.filter(p => normalizeBarcode(p.barcode) === code) : [];
  if (byBarcode.length === 1) return byBarcode[0];
  if (byBarcode.length > 1) return undefined;
  const linked = supplierCNPJ && item.invoiceProductCode
    ? products.filter(p => p.supplierCodes?.some(s => s.cnpj === supplierCNPJ && s.code === item.invoiceProductCode)) : [];
  // Similar descriptions are suggestions only: different dosage/packaging must never be merged automatically.
  return linked.length === 1 ? linked[0] : undefined;
}

export function parseNFeXML(xmlString: string): InvoiceDraft {
  const document = new DOMParser().parseFromString(xmlString, 'application/xml');
  const all = (parent: Document | Element, name: string) => Array.from(parent.getElementsByTagNameNS('*', name));
  const one = (parent: Document | Element, name: string) => all(parent, name)[0];
  const value = (parent: Document | Element | undefined, name: string) => parent ? one(parent, name)?.textContent?.trim() || '' : '';
  if (all(document, 'parsererror').length) throw new Error('XML malformado. Solicite o XML original ao fornecedor.');
  const invoices = all(document, 'infNFe');
  if (invoices.length !== 1) throw new Error('Selecione um XML contendo exatamente uma NF-e completa.');
  const inf = invoices[0];
  const ide = one(inf, 'ide');
  const emit = one(inf, 'emit');
  const totals = one(inf, 'ICMSTot');
  const accessKey = inf.getAttribute('Id')?.replace(/^NFe/, '') || value(document, 'chNFe');
  if (!/^\d{44}$/.test(accessKey)) throw new Error('O XML não possui chave de acesso válida de 44 dígitos.');
  const protocol = one(document, 'protNFe');
  if (protocol && (value(protocol, 'chNFe') !== accessKey || !['100', '150'].includes(value(protocol, 'cStat')))) {
    throw new Error('O protocolo do XML não corresponde a uma NF-e autorizada.');
  }
  if (value(ide, 'mod') !== '55') throw new Error('Use o XML de NF-e modelo 55 do fornecedor.');
  if (['2', '3', '4'].includes(value(ide, 'finNFe'))) throw new Error('Nota complementar, de ajuste ou devolução: faça uma entrada manual conferida.');
  const warnings: string[] = [];
  if (!protocol) warnings.push('XML sem protocolo de autorização. Confira sua origem antes de confirmar a entrada.');
  const numeric = (p: Element | undefined, tag: string, fallback = 0) => {
    const text = value(p, tag);
    return text ? requireNumber(text, `Campo ${tag}`) : fallback;
  };
  const items: InvoiceImportItem[] = all(inf, 'det').map((detail, index) => {
    const prod = one(detail, 'prod');
    if (!prod) throw new Error(`Item ${index + 1} sem dados de produto.`);
    const qty = requireNumber(value(prod, 'qCom'), `Quantidade do item ${index + 1}`, true);
    const unitValue = requireNumber(value(prod, 'vUnCom'), 'Valor unitário');
    const gross = numeric(prod, 'vProd', money(qty * unitValue));
    const discount = numeric(prod, 'vDesc');
    const freight = numeric(prod, 'vFrete');
    const insurance = numeric(prod, 'vSeg');
    const other = numeric(prod, 'vOutro');
    const tax = one(detail, 'imposto');
    const ipi = numeric(tax, 'vIPI');
    const st = numeric(tax, 'vICMSST');
    const fcpST = numeric(tax, 'vFCPST');
    const totalValue = money(gross - discount + freight + insurance + other + ipi + st + fcpST);
    requireNumber(totalValue, 'Custo líquido do item');
    const batches = all(prod, 'rastro').map(r => ({
      batchNumber: value(r, 'nLote'), quantity: requireNumber(value(r, 'qLote'), 'Quantidade do lote', true),
      manufactureDate: value(r, 'dFab'), expirationDate: value(r, 'dVal'),
    }));
    for (const b of batches) {
      if ((b.expirationDate && !validDate(b.expirationDate)) || (b.manufactureDate && !validDate(b.manufactureDate))) throw new Error('O XML contém data de lote inválida.');
    }
    const first = batches[0];
    const description = value(prod, 'xProd');
    if (!description) throw new Error(`Item ${index + 1} sem descrição.`);
    if (!batches.length) warnings.push(`${description}: lote/validade ausentes no XML; confira a embalagem.`);
    if (batches.length && Math.abs(batches.reduce((s, b) => s + b.quantity, 0) - qty) > 0.000001) {
      warnings.push(`${description}: a soma dos lotes difere da quantidade comercial. Ajuste as quantidades dos lotes para a unidade comprada antes de confirmar.`);
    }
    const unit = value(prod, 'uCom');
    return {
      id: createId('item-nfe'), invoiceProductCode: value(prod, 'cProd'), barcode: normalizeBarcode(value(prod, 'cEAN')),
      description, ncm: value(prod, 'NCM'), cfop: value(prod, 'CFOP'), unit, originalUnit: unit,
      quantity: qty, unitValue, totalValue, grossValue: gross, discount, freight, insurance, other, ipi, st, fcpST,
      costPrice: totalValue / qty, salePrice: money(totalValue / qty * 1.35),
      entryType: 'normal', purchaseUnit: unit, saleUnit: unit, conversionFactor: 1, finalStockQuantity: qty,
      batchNumber: first?.batchNumber || '', expirationDate: first?.expirationDate || '', manufactureDate: first?.manufactureDate || '',
      batches, status: 'pendente',
    };
  });
  if (!items.length) throw new Error('NF-e sem itens.');
  const totalValue = requireNumber(value(totals, 'vNF'), 'Valor total da NF-e');
  const cost = money(items.reduce((s, item) => s + item.totalValue, 0));
  if (Math.abs(cost - totalValue) > 0.02) warnings.push('O custo calculado dos itens difere do total da nota. Confira tributos e despesas com o fornecedor; não foi feito rateio automático da diferença.');
  return { accessKey, number: value(ide, 'nNF'), series: value(ide, 'serie'), issueDate: value(ide, 'dhEmi') || value(ide, 'dEmi'),
    supplierName: value(emit, 'xNome'), supplierCNPJ: value(emit, 'CNPJ'), totalValue, items, warnings };
}
