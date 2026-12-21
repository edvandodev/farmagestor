import { parseNFeXML, matchInvoiceProduct } from '../lib/nfe';
import { validateInvoiceItem } from '../lib/invoiceImport';
import { planPrices, type PricePlan } from '../lib/priceImport';
import { DEFAULT_MIN_STOCK, availableStock, batchQuantity, isExpired, isOutOfStock, isSellableBatch, minimumStock, money } from '../lib/stock';
import type { LocalStore } from '../lib/localStore';
import React, { useState } from 'react';
import TablePagination, { useTablePage } from '../components/TablePagination';
import { 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  AlertTriangle,
  FileText,
  BarChart2,
  ChevronDown,
  ExternalLink,
  X,
  Check,
  Package,
  Calendar,
  History,
  ArrowDownCircle,
  Hash,
  Truck,
  DollarSign,
  ChevronRight,
  CheckCircle2,
  Clock,
  TrendingDown,
  TrendingUp,
  Download,
  Upload,
  FileDown,
  AlertCircle,
  ClipboardList
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import { cn, formatCurrency, numberToBRLCashDigits } from '../lib/utils';
import { createId } from '../lib/id';
import { getUnitLabel, getUnitLabelPlural, normalizeUnit } from '../utils/unitLabels';
import { Product, ProductBatch, InvoiceImport, InvoiceImportItem } from '../types';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';
import { useToast } from '../components/ToastProvider';
import { useFocusManagement, useEscapeKey } from '../hooks/useFocusManagement';

const alertFilters = {
  vencido: 'Vencido',
  estoque_baixo: 'Baixo',
  sem_estoque: 'Sem Estoque',
  vencendo: 'Proximo',
  alertas: 'Alertas',
} as const;
type StockFilter = 'Todos' | typeof alertFilters[keyof typeof alertFilters];

export default function Inventory({ system, initialFilter, onFilterConsumed }: { system: any; initialFilter?: string | null; onFilterConsumed?: () => void }) {
  const { products, addProduct, updateProduct, deleteProduct, addBatch, updateBatch, deleteBatch, addStockEntry, currentUser, addInventoryMovement, invoices, addInvoice, deleteInvoice } = system;
  const toast = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const requestedFilter = alertFilters[initialFilter as keyof typeof alertFilters];
  const [filterStock, setFilterStock] = useState<StockFilter>(requestedFilter ?? 'Todos');

  React.useEffect(() => {
    if (initialFilter) {
      if (requestedFilter) setFilterStock(requestedFilter);
      onFilterConsumed?.();
    }
  }, [initialFilter, requestedFilter]);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isStockEntryModalOpen, setIsStockEntryModalOpen] = useState(false);
  const [stockProductSearch, setStockProductSearch] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isLossModalOpen, setIsLossModalOpen] = useState(false);
  const [lossDraft, setLossDraft] = useState({ productId: '', batchId: '', quantity: '1', reason: 'avaria', notes: '', date: new Date().toISOString().slice(0, 10) });
  const [lossBusy, setLossBusy] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'products' | 'invoices'>('products');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productModalTab, setProductModalTab] = useState<'data' | 'batches'>('data');
  const [editingBatch, setEditingBatch] = useState<ProductBatch | null>(null);
  const [showProductDetailsId, setShowProductDetailsId] = useState<string | null>(null);
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [modalSaleType, setModalSaleType] = useState<'normal' | 'fractioned'>('normal');
  const [modalPurchaseUnit, setModalPurchaseUnit] = useState('Caixa');
  const [modalSaleUnit, setModalSaleUnit] = useState('Cartela');
  const [modalConversionFactor, setModalConversionFactor] = useState(10);
  const [modalNormalUnit, setModalNormalUnit] = useState('Unidade');
  const [costPriceDigits, setCostPriceDigits] = useState('');
  const [salePriceDigits, setSalePriceDigits] = useState('');
  const [salePriceManuallyEdited, setSalePriceManuallyEdited] = useState(false);

  // Focus management para modais
  useFocusManagement(isModalOpen);
  useFocusManagement(isBatchModalOpen);
  useFocusManagement(isStockEntryModalOpen);
  useFocusManagement(isImportModalOpen);
  useFocusManagement(isInvoiceModalOpen);
  useFocusManagement(isLossModalOpen);
  useFocusManagement(confirmConfig !== null);
  useEscapeKey(() => setIsModalOpen(false), isModalOpen);
  useEscapeKey(() => setIsBatchModalOpen(false), isBatchModalOpen);
  useEscapeKey(() => setIsStockEntryModalOpen(false), isStockEntryModalOpen);
  useEscapeKey(() => setIsImportModalOpen(false), isImportModalOpen);
  useEscapeKey(() => setIsInvoiceModalOpen(false), isInvoiceModalOpen);
  useEscapeKey(() => setIsLossModalOpen(false), isLossModalOpen);
  useEscapeKey(() => setConfirmConfig(null), confirmConfig !== null);

  React.useEffect(() => {
    if (editingProduct) {
      const st = editingProduct.saleType || 'normal';
      setModalSaleType(st);
      if (st === 'fractioned') {
        setModalPurchaseUnit(editingProduct.purchaseUnit || 'Caixa');
        setModalSaleUnit(editingProduct.saleUnit || 'Cartela');
        setModalConversionFactor(editingProduct.conversionFactor || 10);
      } else {
        setModalNormalUnit(editingProduct.saleUnit || 'Unidade');
      }
    } else {
      setModalSaleType('normal');
      setModalPurchaseUnit('Caixa');
      setModalSaleUnit('Cartela');
      setModalConversionFactor(10);
      setModalNormalUnit('Unidade');
    }
  }, [editingProduct, isModalOpen]);

  React.useEffect(() => {
    if (!isModalOpen) return;

    const initialCost = editingProduct?.costPrice ?? 0;
    const initialSale = editingProduct?.salePrice ?? 0;
    const costDigits = numberToBRLCashDigits(initialCost);
    const saleDigits = numberToBRLCashDigits(initialSale);
    const autoSaleDigits = initialCost ? numberToBRLCashDigits(initialCost * 1.35) : '';
    const manualEdit = Boolean(initialSale && saleDigits !== autoSaleDigits);

    setCostPriceDigits(costDigits);
    setSalePriceDigits(saleDigits || autoSaleDigits);
    setSalePriceManuallyEdited(manualEdit);
  }, [editingProduct, isModalOpen]);

  const handleCostPriceChange = (_digits: string, numericValue: number) => {
    setCostPriceDigits(_digits);

    if (!salePriceManuallyEdited) {
      const computedSale = numericValue > 0 ? numberToBRLCashDigits(numericValue * 1.35) : '';
      setSalePriceDigits(computedSale);
    }
  };

  const handleSalePriceChange = (_digits: string, numericValue: number) => {
    setSalePriceDigits(_digits);
    setSalePriceManuallyEdited(true);
  };

  // Stock Entry Form State
  const [stockEntryData, setStockEntryData] = useState({
    productId: '',
    batchNumber: '',
    quantity: 1,
    unitPurchase: '',
    unitSale: '',
    conversionFactor: 1,
    expirationDate: '',
    entryDate: new Date().toISOString().split('T')[0],
    supplier: '',
    totalCost: 0,
    notes: ''
  });

  const selectedProductForEntry = products.find((p: any) => p.id === stockEntryData.productId);
  const stockProductQuery = stockProductSearch.trim().toLocaleLowerCase('pt-BR');
  const matchingStockProducts: Product[] = isStockEntryModalOpen ? products.filter((product: Product) =>
    product.name.toLocaleLowerCase('pt-BR').includes(stockProductQuery) ||
    [product.barcode, product.ean].some(code => String(code ?? '').includes(stockProductQuery)),
  ) : [];
  const stockProductOptions = selectedProductForEntry && !matchingStockProducts.some(product => product.id === selectedProductForEntry.id)
    ? [selectedProductForEntry, ...matchingStockProducts] : matchingStockProducts;

  React.useEffect(() => {
    if (selectedProductForEntry) {
      setStockEntryData(prev => ({
        ...prev,
        unitPurchase: selectedProductForEntry.purchaseUnit || 'Caixa',
        unitSale: selectedProductForEntry.saleUnit || 'Unidade',
        conversionFactor: selectedProductForEntry.conversionFactor || 1,
        supplier: selectedProductForEntry.defaultSupplier || prev.supplier
      }));
    }
  }, [selectedProductForEntry?.id]);

  const selectedProduct = products.find((p: any) => p.id === showProductDetailsId);

  const isBlisterProduct = (product?: Product | null) => {
    if (!product) return false;
    return product.saleMode === 'cartela' || product.saleMode === 'blister' || product.productType === 'cartela' || product.productType === 'blister' || product.saleType === 'fractioned' || (product.saleUnit || '').toLowerCase() === 'cartela';
  };

  const getSaleUnitLabel = (product?: Product | null) => {
    if (!product) return 'unidade';
    const unit = product.saleUnit || (isBlisterProduct(product) ? 'Cartela' : 'Unidade');
    return getUnitLabel(unit).toLowerCase();
  };

  const getSaleUnitPluralLabel = (product?: Product | null, quantity?: number) => {
    if (!product) return getUnitLabelPlural('Unidade', quantity);
    const unit = product.saleUnit || (isBlisterProduct(product) ? 'Cartela' : 'Unidade');
    return getUnitLabelPlural(unit, quantity);
  };

  const getUnitsPerPackage = (product?: Product | null) => {
    return product?.unitsPerPackage || product?.conversionFactor || 1;
  };

  const getEquivalentPackages = (product: Product, totalStock: number) => {
    const unitsPerPackage = getUnitsPerPackage(product);
    if (!isBlisterProduct(product) || unitsPerPackage <= 0) return null;
    return totalStock / unitsPerPackage;
  };

  const formatPackageEquivalent = (product: Product, totalStock: number) => {
    const equivalent = getEquivalentPackages(product, totalStock);
    if (equivalent === null) return null;
    const display = Number.isInteger(equivalent) ? equivalent.toString() : equivalent.toFixed(1).replace('.', ',');
    return `${display} caixas`;
  };

  const handleStockEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
    if (!stockEntryData.productId) return;
    const isBlister = isBlisterProduct(selectedProductForEntry);
    const unitsPerPackage = isBlister ? Number(stockEntryData.conversionFactor) : 1;
    if (stockEntryData.quantity <= 0 || unitsPerPackage <= 0) {
      toast.warning('Verifique quantidade e cartelas por caixa antes de confirmar.');
      return;
    }
    
    addStockEntry({
      ...stockEntryData,
      unitPurchase: isBlister ? 'Caixa' : (selectedProductForEntry?.saleUnit || stockEntryData.unitSale || 'Unidade'),
      unitSale: isBlister ? 'Cartela' : (selectedProductForEntry?.saleUnit || stockEntryData.unitSale || 'Unidade'),
      conversionFactor: unitsPerPackage,
      unitsPerPackage,
      saleType: isBlister ? 'fractioned' : 'normal',
      totalCost: Number(stockEntryData.totalCost)
    });
    
    setIsStockEntryModalOpen(false);
    setStockEntryData({
      productId: '',
      batchNumber: '',
      quantity: 1,
      unitPurchase: '',
      unitSale: '',
      conversionFactor: 1,
      expirationDate: '',
      entryDate: new Date().toISOString().split('T')[0],
      supplier: '',
      totalCost: 0,
      notes: ''
    });
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };

  const getProductById = (id: string) => products.find((p: Product) => p.id === id);

  const getTotalStock = availableStock;

  const getNearestExpiry = (p: Product) => {
    const activeBatches = (p.batches || []).filter(b => isSellableBatch(b) && b.expirationDate);
    if (activeBatches.length === 0) return null;
    return activeBatches.sort((a, b) => new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime())[0].expirationDate;
  };

  const getProductStatus = (p: Product) => {
    if (p.active === false || p.status === 'inativo') return { label: 'Inativo', color: 'bg-gray-100 text-gray-700', icon: <X size={12} /> };
    const total = getTotalStock(p);
    const nearest = getNearestExpiry(p);
    const hasExpired = (p.batches || []).some(b => batchQuantity(b) > 0 && isExpired(b));
    
    if (total === 0) return { label: 'Sem Estoque', color: 'bg-red-100 text-red-700', icon: <X size={12} /> };
    if (hasExpired) return { label: 'Vencido', color: 'bg-red-600 text-white', icon: <AlertTriangle size={12} /> };
    if (total <= minimumStock(p)) return { label: 'Estoque Baixo', color: 'bg-orange-100 text-orange-700', icon: <TrendingUp className="rotate-180" size={12} /> };
    
    if (nearest) {
      const daysToExpiry = Math.ceil((new Date(nearest).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      if (daysToExpiry <= 30) return { label: 'Vence em Breve', color: 'bg-yellow-100 text-yellow-700', icon: <Clock size={12} /> };
    }
    
    return { label: 'Normal', color: 'bg-green-100 text-green-700', icon: <CheckCircle2 size={12} /> };
  };

  const searchName = searchTerm.toLowerCase();
  const filteredProducts: Product[] = products.filter((p: Product) => {
    if (!p.name.toLowerCase().includes(searchName) && !p.barcode.includes(searchTerm)) return false;

    const hasExpired = () => (p.batches || []).some(b => batchQuantity(b) > 0 && isExpired(b));
    if (filterStock === 'Baixo') {
      const total = getTotalStock(p);
      return total > 0 && total <= minimumStock(p);
    }
    if (filterStock === 'Vencido') return hasExpired();
    if (filterStock === 'Proximo') {
      const nearest = getNearestExpiry(p);
      return Boolean(nearest && Math.ceil((new Date(nearest).getTime() - Date.now()) / 86400000) <= 90);
    }
    if (filterStock === 'Sem Estoque') return isOutOfStock(p);
    if (filterStock === 'Alertas') {
      return isOutOfStock(p) || hasExpired() || (p.batches || []).some(b => {
        if (!b.expirationDate || !isSellableBatch(b)) return false;
        const days = Math.ceil((new Date(b.expirationDate).getTime() - Date.now()) / 86400000);
        return days > 0 && days <= 30;
      });
    }

    return true;
  });
  const productPage = useTablePage(filteredProducts.length, JSON.stringify([searchTerm, filterStock]));

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
    const formData = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(formData.entries());
    
    const saleType = modalSaleType;
    const unitsPerPackage = saleType === 'normal' ? 1 : modalConversionFactor;
    const purchaseUnit = saleType === 'normal' ? modalNormalUnit : modalPurchaseUnit;
    const saleUnit = saleType === 'normal' ? modalNormalUnit : modalSaleUnit;

    const productData: any = {
      name: data.name,
      barcode: data.barcode || '',
      ean: data.barcode || '',
      manufacturer: data.manufacturer || '',
      defaultSupplier: data.defaultSupplier || '',
      costPrice: Number(data.costPrice) || 0,
      precoCusto: Number(data.costPrice) || 0,
      salePrice: Number(data.salePrice) || 0,
      price: Number(data.salePrice) || 0,
      cost: Number(data.costPrice) || 0,
      minStock: data.minStock === '' ? DEFAULT_MIN_STOCK : Number(data.minStock),
      minStockConfigured: true,
      active: !editingProduct || data.active === 'on',
      status: editingProduct && data.active !== 'on' ? 'inativo' : 'ativo',
      isFarmaciaPopular: data.isFarmaciaPopular === 'on',
      fpGovernmentRepasse: Number(data.fpGovernmentRepasse) || 0,
      fpReference: data.fpReference || '',
      saleType: saleType,
      productType: saleType === 'normal' ? 'normal' : 'cartela',
      saleMode: saleType === 'normal' ? 'normal' : 'cartela',
      purchaseUnit,
      saleUnit,
      conversionFactor: unitsPerPackage,
      unitsPerPackage,
      batches: editingProduct ? (editingProduct.batches || []) : []
    };

    if (editingProduct) {
      updateProduct({ ...editingProduct, ...productData, id: editingProduct.id });
      setIsModalOpen(false);
      setEditingProduct(null);
    } else {
      const newProduct = addProduct(productData);
      setCreatedProductId(newProduct.id);
      setIsModalOpen(false);
    }
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };

  const handleBatchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
    if (!selectedProductId) return;

    const formData = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(formData.entries());
    const product = getProductById(selectedProductId);
    const unitsPerPackage = getUnitsPerPackage(product);
    const quantity = Number(data.quantity);
    const availableQuantity = editingBatch ? quantity : quantity * unitsPerPackage;
    const totalCost = Number(data.costPrice) * availableQuantity;

    const batchData = {
      batchNumber: data.batchNumber,
      quantity: availableQuantity,
      availableQuantity,
      purchasedQuantity: quantity,
      purchaseQuantity: quantity,
      purchaseUnit: product?.purchaseUnit || 'Unidade',
      saleUnit: product?.saleUnit || 'Unidade',
      conversionFactor: unitsPerPackage,
      unitsPerPackage,
      entryDate: data.entryDate,
      expirationDate: data.expirationDate,
      costPrice: Number(data.costPrice),
      totalCost,
      unitCost: Number(data.costPrice),
      supplier: data.supplier,
      notes: data.notes
    };

    if (editingBatch) {
      updateBatch(selectedProductId, { ...editingBatch, ...batchData } as ProductBatch);
    } else {
      addBatch(selectedProductId, batchData);
    }

    setIsBatchModalOpen(false);
    setEditingBatch(null);
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setActiveTab('products')}
            className={cn(
              "px-4 py-2 rounded-xl font-black text-sm uppercase tracking-widest transition-all",
              activeTab === 'products' ? "bg-brand-600 text-white shadow-lg shadow-brand-100" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Produtos
          </button>
          <button 
            onClick={() => setActiveTab('invoices')}
            className={cn(
              "px-4 py-2 rounded-xl font-black text-sm uppercase tracking-widest transition-all",
              activeTab === 'invoices' ? "bg-brand-600 text-white shadow-lg shadow-brand-100" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Notas Fiscais
          </button>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => { 
                setIsInvoiceModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-white border-2 border-blue-200 text-blue-700 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-blue-50 transition-all shadow-sm"
          >
            <FileText size={18} /> Entrada de Produtos
          </button>
          <button 
            onClick={() => { 
                setIsImportModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-white border-2 border-orange-200 text-orange-700 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-orange-50 transition-all shadow-sm"
          >
            <Upload size={18} /> Importar Produtos
          </button>
          <button 
            type="button"
            onClick={() => { 
                setStockEntryData(prev => ({ ...prev, productId: '' }));
                setStockProductSearch('');
                setIsStockEntryModalOpen(true); 
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-100"
          >
            <ArrowDownCircle size={18} /> Adicionar estoque
          </button>
          <button onClick={() => { setLossDraft({ productId: '', batchId: '', quantity: '1', reason: 'avaria', notes: '', date: new Date().toISOString().slice(0, 10) }); setIsLossModalOpen(true); }} className="flex items-center gap-2 px-4 py-2 bg-red-50 border-2 border-red-200 text-red-700 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-red-100 transition-all">
            <TrendingDown size={18} /> Registrar Perda
          </button>
          <button 
            onClick={() => { setEditingProduct(null); setProductModalTab('data'); setIsModalOpen(true); }}
            className="btn-primary shadow-lg shadow-brand-200"
          >
            <Plus size={18} /> Novo Produto
          </button>
        </div>
      </div>

      {activeTab === 'products' ? (
      <>
      <AnimatePresence>
        {isLossModalOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"><motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl space-y-4" onSubmit={event => {
          event.preventDefault(); if (lossBusy) return; setLossBusy(true);
          try { system.registerLoss({ ...lossDraft, quantity: Number(lossDraft.quantity), reason: lossDraft.reason }); toast.success('Perda registrada e estoque atualizado.'); setIsLossModalOpen(false); }
          catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível registrar a perda.'); }
          finally { setLossBusy(false); }
        }}>
          <div><h3 className="text-lg font-black text-gray-900">Registrar perda ou avaria</h3><p className="text-xs text-gray-500">A quantidade será descontada do lote escolhido. Esta operação não altera o caixa.</p></div>
          <label className="block text-xs font-bold text-gray-600">Produto<select required className="input-field mt-1" value={lossDraft.productId} onChange={event => setLossDraft(prev => ({ ...prev, productId: event.target.value, batchId: '' }))}><option value="">Selecione</option>{products.map((p: Product) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="block text-xs font-bold text-gray-600">Lote<select required disabled={!lossDraft.productId} className="input-field mt-1" value={lossDraft.batchId} onChange={event => setLossDraft(prev => ({ ...prev, batchId: event.target.value }))}><option value="">Selecione o lote</option>{(products.find((p: Product) => p.id === lossDraft.productId)?.batches || []).filter((b: ProductBatch) => batchQuantity(b) > 0).map((b: ProductBatch) => <option key={b.id} value={b.id}>{b.batchNumber || 'Sem número'} · saldo {batchQuantity(b)} · validade {b.expirationDate || 'sem validade'}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3"><label className="text-xs font-bold text-gray-600">Quantidade<input required type="number" min="1" step="1" className="input-field mt-1" value={lossDraft.quantity} onChange={event => setLossDraft(prev => ({ ...prev, quantity: event.target.value }))} /></label><label className="text-xs font-bold text-gray-600">Motivo<select className="input-field mt-1" value={lossDraft.reason} onChange={event => setLossDraft(prev => ({ ...prev, reason: event.target.value }))}><option value="vencimento">Vencimento</option><option value="avaria">Quebra/avaria</option><option value="furto">Furto</option><option value="ajuste">Ajuste</option></select></label></div>
          {lossDraft.reason === 'vencimento' && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Confira a validade do lote selecionado antes de confirmar.</p>}
          <label className="block text-xs font-bold text-gray-600">Data<input required type="date" className="input-field mt-1" value={lossDraft.date} onChange={event => setLossDraft(prev => ({ ...prev, date: event.target.value }))} /></label>
          <label className="block text-xs font-bold text-gray-600">Observação<textarea className="input-field mt-1" value={lossDraft.notes} onChange={event => setLossDraft(prev => ({ ...prev, notes: event.target.value }))} /></label>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setIsLossModalOpen(false)}>Voltar</button><button disabled={lossBusy} className="btn-primary">{lossBusy ? 'Salvando…' : 'Confirmar perda'}</button></div>
        </motion.form></div>}
      </AnimatePresence>
      {/* Search and Filters */}
      <div className="card p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 group w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-brand-500 transition-colors" size={18} />
            <input 
              type="text" 
              placeholder="Nome ou código de barras..." 
              className="input-field pl-10"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="flex items-center gap-3 w-full md:w-auto">
            <select 
              className="input-field text-sm font-medium pr-8"
              value={filterStock}
              onChange={(e) => setFilterStock(e.target.value as any)}
            >
              <option value="Todos">Todos Status</option>
              <option value="Alertas">Todos os Alertas</option>
              <option value="Baixo">Estoque Baixo</option>
              <option value="Sem Estoque">Sem Estoque</option>
              <option value="Vencido">Lotes Vencidos</option>
              <option value="Proximo">Vence em 90 dias</option>
            </select>
          </div>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Package size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-semibold tracking-wide">Total Produtos</p>
            <h4 className="text-xl font-black">{products.length}</h4>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-semibold tracking-wide">Itens Críticos</p>
            <h4 className="text-xl font-black text-red-600">
              {products.filter((p: Product) => {
                return isOutOfStock(p) || (p.batches || []).some(b => batchQuantity(b) > 0 && isExpired(b));
              }).length}
            </h4>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-orange-50 text-orange-600 rounded-xl">
            <Calendar size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-semibold tracking-wide">Vencendo Logo</p>
            <h4 className="text-xl font-black text-orange-600">
              {products.filter((p: any) => {
                const nearest = getNearestExpiry(p);
                if (!nearest) return false;
                const days = Math.ceil((new Date(nearest).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                return days <= 30;
              }).length}
            </h4>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-xl">
            <DollarSign size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-semibold tracking-wide">Valor total</p>
            <h4 className="text-xl font-black text-green-600">
              {formatCurrency(products.reduce((acc: number, p: any) => acc + (getTotalStock(p) * p.salePrice), 0))}
            </h4>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <TablePagination {...productPage} />
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-gray-500 text-[10px] font-semibold tracking-wide">
                <th className="px-6 py-4">Produto & Info</th>
                <th className="px-6 py-4">Preço (Venda)</th>
                <th className="px-6 py-4">Estoque Total</th>
                <th className="px-6 py-4">Lotes</th>
                <th className="px-6 py-4">Validade Prevista</th>
                <th className="px-6 py-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredProducts.slice(productPage.start, productPage.end).map(product => {
                const totalStock = getTotalStock(product);
                const status = getProductStatus(product);
                const nearestExpiry = getNearestExpiry(product);
                const blister = isBlisterProduct(product);
                const equivalentPackages = formatPackageEquivalent(product, totalStock);
                
                return (
                  <tr key={product.id} className="hover:bg-gray-50/80 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-gray-900 leading-tight">{product.name}</span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] text-gray-400 font-mono tracking-tighter">{product.barcode}</span>
                          <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase", status.color)}>
                            {status.icon} {status.label}
                          </span>
                          {product.isFarmaciaPopular && (
                            <span className="bg-red-50 text-red-600 text-[9px] font-black uppercase px-2 py-0.5 rounded flex items-center gap-1">
                              <FarmaciaPopularIcon size={10} /> FP
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <h4 className="text-xl font-black text-gray-900 leading-none mb-1">{formatCurrency(product.salePrice)}</h4>
                      <span className="text-[10px] text-gray-400 font-semibold tracking-wide">{blister ? 'por cartela' : `por ${getSaleUnitLabel(product)}`}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className={cn(
                          "text-lg font-black",
                          totalStock === 0 ? "text-red-600" : totalStock <= minimumStock(product) ? "text-orange-600" : "text-gray-900"
                        )}>
                          {totalStock} <span className="text-xs font-normal text-gray-400 uppercase tracking-widest">{getSaleUnitPluralLabel(product, totalStock)}</span>
                        </span>
                        {blister && equivalentPackages && (
                          <span className="text-[10px] font-bold text-gray-500 mt-0.5">
                            Equivalente: {equivalentPackages}
                          </span>
                        )}
                        <div className="flex items-center gap-1 mt-1">
                          <span className={cn(
                            "px-2 py-0.5 rounded text-[8px] font-black uppercase",
                            blister ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                          )}>
                            {blister ? 'Venda por cartela' : 'Venda por unidade'}
                          </span>
                          {blister && (
                            <span className="text-[9px] text-purple-600 font-semibold tracking-wide">Caixa com {getUnitsPerPackage(product)} cartelas</span>
                          )}
                          {totalStock > 0 && totalStock <= minimumStock(product) && (
                            <span className="text-[9px] text-orange-600 font-semibold tracking-wide">Baixo</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       <span className="text-xs font-bold text-gray-600 flex items-center gap-1">
                         <History size={12} className="text-brand-500" /> {(product.batches || []).length} {(product.batches || []).length === 1 ? 'lote' : 'lotes'}
                       </span>
                    </td>
                    <td className="px-6 py-4">
                      {nearestExpiry ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-gray-700">{new Date(nearestExpiry).toLocaleDateString('pt-BR')}</span>
                          <span className="text-[9px] text-gray-400 uppercase font-black">Lote FEFO</span>
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          <span className="text-xs text-gray-400 italic">Sem validade informada</span>
                          {totalStock > 0 && <span className="text-[9px] text-orange-400 uppercase font-black">Lote Genérico</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex min-w-max flex-nowrap items-center gap-1.5 whitespace-nowrap">
                        <button 
                          onClick={() => {
                            setStockEntryData(prev => ({ ...prev, productId: product.id }));
                            setStockProductSearch('');
                            setIsStockEntryModalOpen(true); 
                          }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          title="Adicionar lote ou entrada de estoque"
                          aria-label={`Adicionar lote ou entrada de estoque para ${product.name}`}
                        >
                          <Plus size={16} /> <span>Entrada</span>
                        </button>
                        <button 
                          onClick={() => { setEditingProduct(product); setProductModalTab('data'); setIsModalOpen(true); }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          title="Editar produto"
                          aria-label={`Editar produto ${product.name}`}
                        >
                          <Edit2 size={15} /> <span>Editar</span>
                        </button>
                        <button 
                          onClick={() => { setEditingProduct(product); setProductModalTab('batches'); setIsModalOpen(true); }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          title="Ver lotes"
                          aria-label={`Ver lotes de ${product.name}`}
                        >
                          <BarChart2 size={16} /> <span>Lotes</span>
                        </button>
                        <button 
                          onClick={() => { 
                            setConfirmConfig({
                              title: 'Excluir Produto',
                              message: `Tem certeza que deseja excluir "${product.name}" e todos os seus lotes? Esta ação não pode ser desfeita.`,
                              onConfirm: () => {
                                deleteProduct(product.id);
                                setConfirmConfig(null);
                              }
                            });
                          }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          title="Excluir produto"
                          aria-label={`Excluir produto ${product.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Movements History */}
      <div className="card overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/30">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-brand-50 text-brand-600 rounded-xl">
                <History size={18} />
             </div>
             <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Histórico de Movimentações</h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-gray-400 text-[9px] font-semibold tracking-wide border-b border-gray-100">
                <th className="px-6 py-3">Data & Hora</th>
                <th className="px-6 py-3">Produto</th>
                <th className="px-6 py-3">Tipo</th>
                <th className="px-6 py-3 text-right">Qtd</th>
                <th className="px-6 py-3">Lote</th>
                <th className="px-6 py-3">Usuário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {system.inventoryMovements?.slice(0, 30).map((m: any) => (
                <tr key={m.id} className="hover:bg-gray-50 text-xs transition-colors">
                  <td className="px-6 py-4 text-gray-500 font-medium">
                    {new Date(m.date).toLocaleString('pt-BR')}
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-bold text-gray-900">{m.productName}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-0.5 rounded-full font-black uppercase text-[8px]",
                      m.type === 'Entrada' || m.type === 'Devolução' ? "bg-green-100 text-green-700" : 
                      m.type === 'Saída' ? "bg-blue-100 text-blue-700" : "bg-orange-100 text-orange-700"
                    )}>
                      {m.type}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-black">
                    <span className={m.type === 'Entrada' || m.type === 'Devolução' ? "text-green-600" : "text-gray-900"}>
                      {m.type === 'Entrada' || m.type === 'Devolução' ? '+' : '-'}{m.quantity}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-400 font-mono">
                    {m.batchNumber || '-'}{m.notes && <span className="ml-2 text-[10px] text-gray-400">{m.notes}</span>}
                  </td>
                  <td className="px-6 py-4 text-gray-500">
                    {m.user}
                  </td>
                </tr>
              ))}
              {(!system.inventoryMovements || system.inventoryMovements.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-300 italic">
                    Nenhuma movimentação registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      ) : (
        <InvoicesList 
          invoices={invoices} 
          onDelete={(id) => {
            const invoice = invoices.find(i => i.id === id);
            setConfirmConfig({
              title: 'Remover Nota Fiscal',
              message: `Deseja remover a Nota Fiscal ${invoice?.number} do histórico? (Isso não removerá o estoque já importado).`,
              onConfirm: () => {
                deleteInvoice(id);
                setConfirmConfig(null);
              }
            });
          }}
        />
      )}

      {/* Detail Modal (Batch Management) */}
      <AnimatePresence>
        {showProductDetailsId && selectedProduct && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowProductDetailsId(null);
            }}
          >
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-brand-600 text-white rounded-2xl shadow-lg shadow-brand-200">
                    <Package size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 tracking-tight">{selectedProduct.name}</h3>
                    <p className="text-xs text-gray-500">ID: {selectedProduct.id}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowProductDetailsId(null)}
                  className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-200/50 transition-all"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-6 max-h-[80vh] overflow-y-auto">
                {/* Product Summary */}
                <div className="md:col-span-1 space-y-4">
                  <div className="p-4 bg-gray-50 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Informações Gerais</p>
                      {selectedProduct.isFarmaciaPopular && (
                        <div className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded flex items-center gap-1 uppercase text-[8px] font-black">
                          <FarmaciaPopularIcon size={8} /> FP Active
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-gray-500">Preço Venda</span>
                         <span className="font-bold text-gray-900">{formatCurrency(selectedProduct.salePrice)}</span>
                       </div>
                       {selectedProduct.isFarmaciaPopular && (
                         <div className="flex justify-between items-center text-sm">
                           <span className="text-gray-500">Repasse Gov</span>
                           <span className="font-bold text-red-600">{formatCurrency(selectedProduct.fpGovernmentRepasse || 0)}</span>
                         </div>
                       )}
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-gray-500">Estoque Total</span>
                         <span className={cn("font-bold", getTotalStock(selectedProduct) === 0 ? "text-red-600" : getTotalStock(selectedProduct) <= minimumStock(selectedProduct) ? "text-orange-600" : "text-gray-900")}>
                           {getTotalStock(selectedProduct)} <span className="text-[10px] uppercase">{getSaleUnitPluralLabel(selectedProduct, getTotalStock(selectedProduct))}</span>
                         </span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-gray-500">Venda</span>
                         <span className="font-bold text-gray-700 uppercase text-[10px]">{isBlisterProduct(selectedProduct) ? 'por cartela' : `por ${getSaleUnitLabel(selectedProduct)}`}</span>
                       </div>
                       {isBlisterProduct(selectedProduct) && (
                         <>
                           <div className="flex justify-between items-center text-sm">
                             <span className="text-gray-500">Equivalente</span>
                             <span className="font-bold text-gray-700">{formatPackageEquivalent(selectedProduct, getTotalStock(selectedProduct))}</span>
                           </div>
                           <div className="flex justify-between items-center text-sm">
                             <span className="text-gray-500">Caixa com</span>
                             <span className="font-bold text-gray-700">{getUnitsPerPackage(selectedProduct)} cartelas</span>
                           </div>
                         </>
                       )}
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-gray-500">Fabricante</span>
                         <span className="font-bold text-gray-700">{selectedProduct.manufacturer || '-'}</span>
                       </div>
                    </div>
                  </div>
                  
                  {selectedProduct.isFarmaciaPopular && selectedProduct.farmaciaPopularData && (
                    <div className="p-4 bg-red-50/50 rounded-2xl border border-red-100 space-y-3">
                       <p className="text-[10px] font-black text-red-600 uppercase tracking-widest flex items-center gap-1">
                         <ClipboardList size={10} /> Regras do Programa
                       </p>
                       <div className="space-y-2 text-[11px]">
                         <div className="flex justify-between">
                           <span className="text-gray-500">Nome Oficial</span>
                           <span className="font-bold text-gray-900 text-right">{selectedProduct.farmaciaPopularData.officialName}</span>
                         </div>
                         <div className="flex justify-between">
                           <span className="text-gray-500">Periodicidade</span>
                           <span className="font-bold text-gray-900">{selectedProduct.farmaciaPopularData.periodicityDays} Dias</span>
                         </div>
                         <div className="flex justify-between">
                           <span className="text-gray-500">Qtd Máxima</span>
                           <span className="font-bold text-gray-900">{selectedProduct.farmaciaPopularData.maxQuantity} un</span>
                         </div>
                         <div className="flex justify-between">
                           <span className="text-gray-500">Margem Est.</span>
                           <span className="font-bold text-green-600">{formatCurrency(selectedProduct.farmaciaPopularData.estimatedMargin)}</span>
                         </div>
                       </div>
                    </div>
                  )}
                  
                  <button 
                    onClick={() => { setSelectedProductId(selectedProduct.id); setEditingBatch(null); setIsBatchModalOpen(true); }}
                    className="w-full btn-primary py-4 flex flex-col items-center gap-1"
                  >
                    <Plus size={20} />
                    <span className="text-xs font-semibold tracking-wide">Adicionar Novo Lote</span>
                  </button>
                </div>

                {/* Batches Table */}
                <div className="md:col-span-3 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-gray-900 uppercase tracking-widest text-xs">Lotes em Estoque (FIFO)</h4>
                    <span className="text-[10px] font-bold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">Ordem de Validade</span>
                  </div>
                  
                  <div className="card overflow-hidden border-gray-100">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-gray-50 text-[9px] font-semibold tracking-wide text-gray-400 border-b border-gray-100">
                          <th className="px-4 py-3">Lote</th>
                          <th className="px-4 py-3">Quantidade disponivel</th>
                          <th className="px-4 py-3">Validade</th>
                          <th className="px-4 py-3">Custo Unit.</th>
                          <th className="px-4 py-3">Origem</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm">
                        {[...(selectedProduct.batches || [])].sort((a, b) => new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime()).map((batch: ProductBatch) => {
                          const isExpired = new Date(batch.expirationDate) < new Date();
                          return (
                            <tr key={batch.id} className={cn("hover:bg-gray-50/50", isExpired && "bg-red-50/30")}>
                               <td className="px-4 py-4 font-bold text-gray-700">{batch.batchNumber || 'GENERICO'}</td>
                               <td className="px-4 py-4 font-black">
                                 {batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity} <span className="text-[10px] font-normal text-gray-400 uppercase">{getSaleUnitPluralLabel(selectedProduct, batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity)}</span>
                               </td>
                               <td className="px-4 py-4">
                                 <span className={cn(
                                   "font-bold",
                                   batch.expirationDate && new Date(batch.expirationDate) < new Date() ? "text-red-600" : "text-gray-700"
                                 )}>
                                   {batch.expirationDate ? new Date(batch.expirationDate).toLocaleDateString('pt-BR') : 'Sem validade'}
                                 </span>
                               </td>
                               <td className="px-4 py-4 text-gray-500">
                                 {formatCurrency(batch.unitCost || (batch.costPrice / (batch.quantity || 1)))}
                               </td>
                               <td className="px-4 py-4 text-gray-500">
                                 {isBlisterProduct(selectedProduct)
                                   ? `${batch.purchasedQuantity || batch.purchaseQuantity || 0} caixas x ${batch.unitsPerPackage || batch.conversionFactor || getUnitsPerPackage(selectedProduct)} cartelas`
                                   : `${batch.purchasedQuantity || batch.purchaseQuantity || batch.quantity} ${getSaleUnitPluralLabel(selectedProduct, batch.purchasedQuantity || batch.purchaseQuantity || batch.quantity)}`}
                               </td>
                               <td className="px-4 py-4">
                                  <span className={cn(
                                    "px-2 py-0.5 rounded-md text-[10px] font-black uppercase",
                                    (batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity) === 0 ? "bg-gray-100 text-gray-400" : 
                                    isExpired ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"
                                  )}>
                                    {(batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity) === 0 ? 'Esgotado' : isExpired ? 'Vencido' : 'Ativo'}
                                  </span>
                               </td>
                               <td className="px-4 py-4 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <button 
                                      onClick={() => { setSelectedProductId(selectedProduct.id); setEditingBatch(batch); setIsBatchModalOpen(true); }}
                                      className="p-1 hover:bg-gray-200/50 rounded transition-all text-gray-400 hover:text-gray-600"
                                    >
                                      <Edit2 size={14} />
                                    </button>
                                    <button 
                                      onClick={() => { 
                                        setConfirmConfig({
                                          title: 'Excluir Lote',
                                          message: `Deseja remover o lote "${batch.batchNumber || 'N/A'}" do produto "${selectedProduct.name}"?`,
                                          onConfirm: () => {
                                            deleteBatch(selectedProduct.id, batch.id);
                                            setConfirmConfig(null);
                                          }
                                        });
                                      }}
                                      className="p-1 hover:bg-red-50 rounded transition-all text-gray-400 hover:text-red-500"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                               </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  
                  <div className="p-4 bg-orange-50 rounded-2xl flex gap-3 border border-orange-100">
                    <AlertTriangle className="text-orange-500 shrink-0" size={20} />
                    <p className="text-xs text-orange-700 leading-relaxed">
                      <strong>Dica FEFO:</strong> Ao realizar uma venda, o sistema automaticamente debitará do lote com validade mais próxima ({
                        getNearestExpiry(selectedProduct) ? new Date(getNearestExpiry(selectedProduct)!).toLocaleDateString('pt-BR') : 'Sem lotes'
                      }).
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add/Edit Product Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-[960px] overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* ── Header ── */}
              <div className="px-7 py-5 border-b border-gray-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-50 flex items-center justify-center">
                    <Package size={18} className="text-brand-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900 leading-tight">
                      {editingProduct ? 'Editar produto' : 'Novo produto'}
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {editingProduct ? 'Atualize os dados do produto' : 'Preencha as informações para cadastrar'}
                    </p>
                  </div>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all">
                  <X size={20} />
                </button>
              </div>

              {/* ── Body ── */}
              {editingProduct && <div className="flex gap-2 border-b border-gray-100 px-6 pt-3" role="tablist" aria-label="Seções do produto">
                <button type="button" role="tab" aria-selected={productModalTab === 'data'} onClick={() => setProductModalTab('data')} className={cn('min-h-11 border-b-2 px-4 text-sm font-bold', productModalTab === 'data' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500')}>Dados do produto</button>
                <button type="button" role="tab" aria-selected={productModalTab === 'batches'} onClick={() => setProductModalTab('batches')} className={cn('min-h-11 border-b-2 px-4 text-sm font-bold', productModalTab === 'batches' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500')}>Lotes <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs">{editingProduct.batches?.length || 0}</span></button>
              </div>}
              <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto slim-scrollbar">
                {(!editingProduct || productModalTab === 'data') && <div className="px-7 py-6 space-y-6">

                  {/* Identificação */}
                  <section>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Identificação</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="col-span-2 space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">Nome do produto <span className="text-red-400">*</span></label>
                        <input name="name" defaultValue={editingProduct?.name} required className="input-field" placeholder="Ex: Amoxicilina 500mg cápsula" autoFocus />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">Código de barras</label>
                        <input name="barcode" defaultValue={editingProduct?.barcode} className="input-field font-mono" placeholder="EAN-13 (opcional)" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">Fabricante</label>
                        <input name="manufacturer" defaultValue={editingProduct?.manufacturer} className="input-field" placeholder="Ex: Medley" />
                      </div>
                    </div>
                  </section>

                  <div className="h-px bg-gray-100" />

                  {/* Preços */}
                  <section>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Preços</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">Preço de custo</label>
                        <MoneyInput name="costPrice" value={costPriceDigits} onValueChange={handleCostPriceChange} className="input-field pl-10" placeholder="0,00" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                          Preço de venda
                          {!salePriceManuallyEdited && costPriceDigits && (
                            <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold">+35% automático</span>
                          )}
                        </label>
                        <MoneyInput name="salePrice" value={salePriceDigits} onValueChange={handleSalePriceChange} className="input-field pl-10" placeholder="0,00" />
                      </div>
                    </div>
                    {/* Margem preview */}
                    {(() => {
                      const cost = Number(costPriceDigits.replace(/\D/g,'')) / 100 || 0;
                      const sale = Number(salePriceDigits.replace(/\D/g,'')) / 100 || 0;
                      if (!cost || !sale) return null;
                      const margin = ((sale - cost) / sale * 100);
                      const markup = ((sale - cost) / cost * 100);
                      return (
                        <div className="mt-2 flex items-center gap-3 text-xs">
                          <div className={cn('flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold', margin >= 20 ? 'bg-green-50 text-green-700' : margin >= 10 ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-600')}>
                            <TrendingUp size={11} />
                            Margem: {margin.toFixed(1)}%
                          </div>
                          <div className="text-gray-400">Markup: {markup.toFixed(1)}%</div>
                        </div>
                      );
                    })()}
                  </section>

                  <div className="h-px bg-gray-100" />

                  {/* Tipo de venda — NOVO: flexible units */}
                  <section>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Como este produto é vendido</p>

                    {/* Selector cards */}
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <button
                        type="button"
                        onClick={() => setModalSaleType('normal')}
                        className={cn(
                          'flex items-start gap-3 p-4 rounded-2xl border-2 text-left transition-all',
                          modalSaleType === 'normal'
                            ? 'border-brand-500 bg-brand-50'
                            : 'border-gray-100 bg-gray-50 hover:border-gray-300'
                        )}
                      >
                        <div className={cn('mt-0.5 w-8 h-8 rounded-xl flex items-center justify-center shrink-0', modalSaleType === 'normal' ? 'bg-brand-100 text-brand-600' : 'bg-gray-200 text-gray-400')}>
                          <Package size={16} />
                        </div>
                        <div>
                          <p className={cn('text-sm font-bold', modalSaleType === 'normal' ? 'text-brand-700' : 'text-gray-600')}>Venda normal</p>
                          <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">Compro e vendo na mesma unidade.<br/>Ex: compro frasco, vendo frasco.</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setModalSaleType('fractioned')}
                        className={cn(
                          'flex items-start gap-3 p-4 rounded-2xl border-2 text-left transition-all',
                          modalSaleType === 'fractioned'
                            ? 'border-purple-500 bg-purple-50'
                            : 'border-gray-100 bg-gray-50 hover:border-gray-300'
                        )}
                      >
                        <div className={cn('mt-0.5 w-8 h-8 rounded-xl flex items-center justify-center shrink-0', modalSaleType === 'fractioned' ? 'bg-purple-100 text-purple-600' : 'bg-gray-200 text-gray-400')}>
                          <TrendingUp size={16} />
                        </div>
                        <div>
                          <p className={cn('text-sm font-bold', modalSaleType === 'fractioned' ? 'text-purple-700' : 'text-gray-600')}>Venda fracionada</p>
                          <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">Compro em quantidade maior, vendo em menor.<br/>Ex: compro caixa, vendo cartela.</p>
                        </div>
                      </button>
                    </div>

                    <AnimatePresence mode="wait">
                      {modalSaleType === 'normal' ? (
                        <motion.div key="normal" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}>
                          <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600">Unidade de controle</label>
                                <select
                                  value={modalNormalUnit}
                                  onChange={e => setModalNormalUnit(e.target.value)}
                                  className="input-field"
                                >
                                  <option>Unidade</option>
                                  <option>Frasco</option>
                                  <option>Bisnaga</option>
                                  <option>Caixa</option>
                                  <option>Pacote</option>
                                  <option>Cartela</option>
                                  <option>Ampola</option>
                                  <option>Cápsula</option>
                                  <option>Comprimido</option>
                                  <option>Sachê</option>
                                  <option>Kit</option>
                                  <option>Outro</option>
                                </select>
                              </div>
                              <div className="flex items-end pb-1">
                                <p className="text-xs text-blue-600 font-medium leading-relaxed">
                                  Compra em <strong>{modalNormalUnit}</strong> → vende em <strong>{modalNormalUnit}</strong>. O estoque é controlado em {modalNormalUnit.toLowerCase()}s.
                                </p>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ) : (
                        <motion.div key="fractioned" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}>
                          <div className="bg-purple-50 border border-purple-100 rounded-2xl p-4 space-y-4">
                            <div className="grid grid-cols-3 gap-3 items-end">
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600">Compro em</label>
                                <select value={modalPurchaseUnit} onChange={e => setModalPurchaseUnit(e.target.value)} className="input-field">
                                  <option>Caixa</option>
                                  <option>Pacote</option>
                                  <option>Frasco</option>
                                  <option>Ampola</option>
                                  <option>Kit</option>
                                  <option>Fardo</option>
                                  <option>Outro</option>
                                </select>
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600">Vendo em</label>
                                <select value={modalSaleUnit} onChange={e => setModalSaleUnit(e.target.value)} className="input-field">
                                  <option>Cartela</option>
                                  <option>Cápsula</option>
                                  <option>Comprimido</option>
                                  <option>Dose</option>
                                  <option>Sachê</option>
                                  <option>Unidade</option>
                                  <option>Grama</option>
                                  <option>Mililitro</option>
                                  <option>Outro</option>
                                </select>
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600">
                                  {modalSaleUnit}s por {modalPurchaseUnit.toLowerCase()}
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  value={modalConversionFactor}
                                  onChange={e => setModalConversionFactor(Math.max(1, Number(e.target.value)))}
                                  className="input-field font-bold text-center text-base"
                                />
                              </div>
                            </div>

                            {/* Live preview */}
                            <div className="bg-white rounded-xl border border-purple-100 px-4 py-3 flex items-center gap-3">
                              <div className="w-7 h-7 rounded-lg bg-purple-100 flex items-center justify-center shrink-0">
                                <CheckCircle2 size={14} className="text-purple-600" />
                              </div>
                              <div className="text-sm">
                                <span className="text-gray-500">Ao registrar </span>
                                <span className="font-bold text-gray-900">1 {modalPurchaseUnit.toLowerCase()}</span>
                                <span className="text-gray-500">, o sistema adiciona </span>
                                <span className="font-bold text-purple-700">{modalConversionFactor} {modalSaleUnit.toLowerCase()}s</span>
                                <span className="text-gray-500"> no estoque.</span>
                              </div>
                            </div>
                            <p className="text-[11px] text-purple-500 font-medium">
                              O preço de venda e o estoque mínimo são sempre em <strong>{modalSaleUnit.toLowerCase()}</strong>.
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>

                  <div className="h-px bg-gray-100" />

                  {/* Controle */}
                  <section>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Controle</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">
                          Estoque mínimo
                          <span className="ml-1 text-[10px] text-gray-400 font-normal">
                            (em {modalSaleType === 'fractioned' ? modalSaleUnit.toLowerCase() + 's' : modalNormalUnit.toLowerCase() + 's'})
                          </span>
                        </label>
                        <input type="number" name="minStock" defaultValue={editingProduct ? minimumStock(editingProduct) : DEFAULT_MIN_STOCK} min={0} className="input-field" />
                        <p className="mt-1 text-[10px] text-gray-500">O alerta é gerado quando o estoque chega a zero.</p>
                      </div>
                    </div>
                  </section>

                  {/* Farmácia Popular */}
                  <section className="bg-red-50/60 border border-red-100 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <FarmaciaPopularIcon size={18} className="text-red-600" />
                        <div>
                          <p className="text-sm font-bold text-gray-800">Farmácia Popular</p>
                          <p className="text-[10px] text-gray-500">Programa do Governo Federal</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" name="isFarmaciaPopular" defaultChecked={editingProduct?.isFarmaciaPopular} className="sr-only peer" />
                        <div className="w-10 h-6 bg-gray-200 peer-focus:ring-4 peer-focus:ring-red-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-500" />
                      </label>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-gray-600">Valor de repasse do governo</label>
                      <MoneyInput name="fpGovernmentRepasse" defaultValue={editingProduct?.fpGovernmentRepasse} className="input-field pl-8 text-sm" symbolClassName="text-[10px] text-gray-400 font-bold" placeholder="0,00" />
                    </div>
                  </section>

                  {editingProduct && <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                    <input type="checkbox" name="active" defaultChecked={editingProduct.active !== false && editingProduct.status !== 'inativo'} />
                    Produto ativo para venda
                  </label>}
                </div>}

                {/* ── Footer ── */}
                {editingProduct && productModalTab === 'batches' && <div className="space-y-4 px-5 py-5 sm:px-7">
                  <div className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h4 className="font-bold text-gray-900">Lotes de {editingProduct.name}</h4><p className="mt-1 text-xs text-gray-600">Consulte quantidade, validade e custo. A edição usa o formulário padrão de lote.</p></div><button type="button" onClick={() => { setSelectedProductId(editingProduct.id); setEditingBatch(null); setIsModalOpen(false); setIsBatchModalOpen(true); }} className="btn-primary min-h-11 shrink-0 px-4"><span className="inline-flex items-center gap-2"><Plus size={16} /> Adicionar lote</span></button></div>
                  {(editingProduct.batches || []).length === 0 ? <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-5 py-10 text-center"><Package size={28} className="mx-auto mb-3 text-gray-400" /><p className="font-semibold text-gray-700">Este produto ainda não tem lotes</p><p className="mt-1 text-sm text-gray-500">Adicione um lote para registrar quantidade, custo e validade.</p></div> : <div className="space-y-3">{[...(editingProduct.batches || [])].sort((a, b) => (a.expirationDate || '9999-12-31').localeCompare(b.expirationDate || '9999-12-31')).map(batch => {
                    const qty = batchQuantity(batch); const expired = isExpired(batch); const daysToExpiry = batch.expirationDate ? Math.ceil((new Date(`${batch.expirationDate}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000) : null; const nearExpiry = !expired && daysToExpiry !== null && daysToExpiry <= 30; const expiryState = !batch.expirationDate ? 'Sem validade' : expired ? 'Vencido' : nearExpiry ? 'Próximo do vencimento' : 'Dentro da validade';
                    return <article key={batch.id} className={cn('rounded-2xl border p-4', expired ? 'border-red-200 bg-red-50/50' : nearExpiry ? 'border-amber-200 bg-amber-50/50' : 'border-gray-200 bg-white')}>
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2"><h5 className="font-bold text-gray-900">Lote {batch.batchNumber || 'Sem identificação'}</h5><span className={cn('whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold', expired ? 'bg-red-100 text-red-700' : nearExpiry ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-700')}>{expiryState}</span></div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 xl:grid-cols-4">
                            <div><dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Disponível</dt><dd className="mt-0.5 whitespace-nowrap font-bold text-gray-900">{qty} {getSaleUnitPluralLabel(editingProduct, qty)}</dd></div>
                            <div><dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Validade</dt><dd className="mt-0.5 whitespace-nowrap font-semibold text-gray-800">{batch.expirationDate ? new Date(`${batch.expirationDate}T00:00:00`).toLocaleDateString('pt-BR') : 'Sem validade'}</dd></div>
                            <div><dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Custo unitário</dt><dd className="mt-0.5 whitespace-nowrap font-semibold text-gray-800">{formatCurrency(batch.unitCost || (batch.costPrice / (batch.quantity || 1)))}</dd></div>
                            <div className="min-w-0"><dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Fornecedor</dt><dd className="mt-0.5 break-words font-semibold text-gray-800">{batch.supplier || 'Não informado'}</dd></div>
                          </dl>
                        </div>
                        <div className="flex shrink-0 gap-2 lg:pl-4">
                          <button type="button" onClick={() => { setSelectedProductId(editingProduct.id); setEditingBatch(batch); setIsModalOpen(false); setIsBatchModalOpen(true); }} className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50" aria-label={`Editar lote ${batch.batchNumber || ''}`}><Edit2 size={15} /> Editar</button>
                          <button type="button" onClick={() => setConfirmConfig({ title: 'Excluir Lote', message: `Deseja remover o lote "${batch.batchNumber || 'N/A'}" do produto "${editingProduct.name}"?`, onConfirm: () => { deleteBatch(editingProduct.id, batch.id); setConfirmConfig(null); } })} className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-red-100 bg-white px-3 text-sm font-semibold text-red-600 hover:bg-red-50" aria-label={`Excluir lote ${batch.batchNumber || ''}`}><Trash2 size={15} /> Excluir</button>
                        </div>
                      </div>
                    </article>;
                  })}</div>}
                </div>}
                <div className="px-7 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between shrink-0">
                  <p className="text-[10px] text-gray-400">Campos com <span className="text-red-400">*</span> são obrigatórios</p>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary">{productModalTab === 'batches' ? 'Fechar' : 'Cancelar'}</button>
                    {productModalTab === 'data' && <button type="submit" className="btn-primary min-w-36 shadow-lg shadow-brand-200">
                      {editingProduct ? 'Salvar alterações' : 'Cadastrar produto'}
                    </button>}
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add/Edit Batch Modal */}
      <AnimatePresence>
        {isBatchModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsBatchModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <h3 className="text-lg font-bold text-gray-900 tracking-tight uppercase tracking-widest">{editingBatch ? 'Editar Lote' : 'Novo Lote'}</h3>
                <button onClick={() => setIsBatchModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleBatchSubmit} className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Lote (opcional)</label>
                    <input name="batchNumber" defaultValue={editingBatch?.batchNumber} className="input-field" placeholder="Lote opcional" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{editingBatch ? 'Saldo atual (unidades de venda)' : 'Quantidade comprada'}</label>
                    <input type="number" name="quantity" min="0" step="1" defaultValue={editingBatch?.availableQuantity ?? editingBatch?.quantity} required className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Preço de Custo</label>
                    <MoneyInput name="costPrice" defaultValue={editingBatch?.costPrice} required className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Entrada</label>
                    <input type="date" name="entryDate" defaultValue={editingBatch?.entryDate || new Date().toISOString().split('T')[0]} required className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Validade (opcional)</label>
                    <input type="date" name="expirationDate" defaultValue={editingBatch?.expirationDate} className="input-field text-red-600 font-bold" />
                  </div>
                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Fornecedor</label>
                    <div className="relative">
                      <Truck className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input name="supplier" defaultValue={editingBatch?.supplier} required className="input-field pl-10" />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 justify-end pt-4 border-t border-gray-50">
                  <button type="button" onClick={() => setIsBatchModalOpen(false)} className="btn-secondary">Cancelar</button>
                  <button type="submit" className="btn-primary min-w-32 shadow-lg shadow-brand-200">
                    {editingBatch ? 'Salvar Lote' : 'Confirmar Entrada'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Stock Entry / New Batch Modal */}
      <AnimatePresence>
        {isStockEntryModalOpen && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setIsStockEntryModalOpen(false); }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Header */}
              <div className="px-7 py-5 border-b border-gray-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
                    <ArrowDownCircle size={18} className="text-green-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Entrada de estoque</h3>
                    <p className="text-xs text-gray-400 mt-0.5">Registre a chegada de um novo lote</p>
                  </div>
                </div>
                <button onClick={() => setIsStockEntryModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleStockEntrySubmit} className="flex-1 overflow-y-auto slim-scrollbar">
                <div className="px-7 py-6 space-y-6">

                  {/* Step 1 — produto */}
                  <section className="space-y-2">
                    <label htmlFor="stock-product-search" className="text-xs font-bold text-gray-600">Buscar produto</label>
                    <div className="relative">
                      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        id="stock-product-search"
                        type="search"
                        autoFocus={!selectedProductForEntry}
                        autoComplete="off"
                        className="input-field pl-9"
                        placeholder="Nome ou código de barras"
                        value={stockProductSearch}
                        onChange={(event) => setStockProductSearch(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return;
                          event.preventDefault();
                          if (stockProductQuery && matchingStockProducts.length === 1) {
                            const [product] = matchingStockProducts;
                            setStockEntryData(prev => ({ ...prev, productId: product.id }));
                            setStockProductSearch('');
                            document.getElementById('stock-product-select')?.focus();
                          }
                        }}
                      />
                    </div>
                    <select
                      id="stock-product-select"
                      aria-label="Produto para entrada de estoque"
                      required
                      className="input-field py-3 font-medium"
                      value={stockEntryData.productId}
                      onChange={(event) => {
                        const productId = event.target.value;
                        setStockEntryData(prev => ({ ...prev, productId }));
                        setStockProductSearch('');
                      }}
                    >
                      <option value="">Selecione o produto...</option>
                      {stockProductOptions.map((p: Product) => (
                        <option key={p.id} value={p.id}>{p.name}{(p.barcode || p.ean) && ` - ${p.barcode || p.ean}`}</option>
                      ))}
                    </select>
                    {stockProductQuery && matchingStockProducts.length === 0 && (
                      <p role="status" className="text-xs text-gray-600">Nenhum produto encontrado.</p>
                    )}
                  </section>

                  {selectedProductForEntry && (
                    <motion.div
                      key={selectedProductForEntry.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-6"
                    >
                      {/* Product chip */}
                      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center shrink-0">
                          <Package size={14} className="text-brand-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-gray-800 truncate">{selectedProductForEntry.name}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            {isBlisterProduct(selectedProductForEntry)
                              ? `Produto fracionado — compra em ${selectedProductForEntry.purchaseUnit || 'caixa'}, vende em ${selectedProductForEntry.saleUnit || 'cartela'}`
                              : `Produto normal — vende em ${selectedProductForEntry.saleUnit || 'unidade'}`
                            }
                          </p>
                        </div>
                        <span className={cn('px-2.5 py-1 rounded-full text-[10px] font-bold', isBlisterProduct(selectedProductForEntry) ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700')}>
                          {isBlisterProduct(selectedProductForEntry) ? 'Fracionado' : 'Normal'}
                        </span>
                      </div>

                      <div className="h-px bg-gray-100" />

                      {/* Step 2 — lote info */}
                      <section>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Informações do lote</p>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-600">Número do lote</label>
                            <input
                              className="input-field font-mono"
                              placeholder="Ex: LOT-2024-001 (opcional)"
                              value={stockEntryData.batchNumber}
                              onChange={(e) => setStockEntryData(prev => ({ ...prev, batchNumber: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-600">Fornecedor <span className="text-gray-400">(opcional)</span></label>
                            <input
                              className="input-field"
                              placeholder="Nome do fornecedor (opcional)"
                              value={stockEntryData.supplier}
                              onChange={(e) => setStockEntryData(prev => ({ ...prev, supplier: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-600">Data de entrada</label>
                            <input
                              type="date"
                              className="input-field"
                              value={stockEntryData.entryDate}
                              onChange={(e) => setStockEntryData(prev => ({ ...prev, entryDate: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                              <Calendar size={11} className="text-red-400" />
                              Validade do lote
                            </label>
                            <input
                              type="date"
                              className="input-field text-red-600 font-semibold"
                              value={stockEntryData.expirationDate}
                              onChange={(e) => setStockEntryData(prev => ({ ...prev, expirationDate: e.target.value }))}
                            />
                          </div>
                        </div>
                      </section>

                      <div className="h-px bg-gray-100" />

                      {/* Step 3 — quantidade */}
                      <section>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Quantidade recebida</p>

                        {isBlisterProduct(selectedProductForEntry) ? (
                          <div className="space-y-4">
                            {/* Fracionado: 2 inputs + preview */}
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600">
                                  Quantidade em {(selectedProductForEntry.purchaseUnit || 'caixas').toLowerCase()} <span className="text-red-400">*</span>
                                </label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    required
                                    min="1"
                                    className="input-field text-lg font-bold pr-20"
                                    value={stockEntryData.quantity}
                                    onChange={(e) => setStockEntryData(prev => ({ ...prev, quantity: Number(e.target.value) }))}
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                                    {(selectedProductForEntry.purchaseUnit || 'caixas').toLowerCase()}
                                  </span>
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                                  {(selectedProductForEntry.saleUnit || 'Cartelas').toLowerCase()} por {(selectedProductForEntry.purchaseUnit || 'caixa').toLowerCase()}
                                  {stockEntryData.conversionFactor === (selectedProductForEntry.conversionFactor || 1) && (
                                    <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">padrão do produto</span>
                                  )}
                                </label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    required
                                    min="1"
                                    className={cn('input-field text-lg font-bold pr-20', stockEntryData.conversionFactor !== (selectedProductForEntry.conversionFactor || 1) && 'border-orange-300 bg-orange-50 focus:border-orange-400')}
                                    value={stockEntryData.conversionFactor}
                                    onChange={(e) => setStockEntryData(prev => ({ ...prev, conversionFactor: Number(e.target.value) }))}
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                                    {(selectedProductForEntry.saleUnit || 'cartelas').toLowerCase()}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Resultado da conversão */}
                            <div className="bg-green-50 border border-green-100 rounded-2xl p-4 flex items-center gap-4">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
                                  <span className="font-bold text-gray-700">{stockEntryData.quantity} {(selectedProductForEntry.purchaseUnit || 'caixas').toLowerCase()}</span>
                                  <span className="text-gray-300">×</span>
                                  <span className="font-bold text-gray-700">{stockEntryData.conversionFactor} {(selectedProductForEntry.saleUnit || 'cartelas').toLowerCase()}</span>
                                </div>
                                <p className="text-[10px] text-green-600 font-semibold uppercase tracking-wider">Total a ser adicionado</p>
                              </div>
                              <div className="text-right">
                                <p className="text-3xl font-black text-green-700 tabular-nums">
                                  {stockEntryData.quantity * stockEntryData.conversionFactor}
                                </p>
                                <p className="text-xs text-green-600 font-semibold">{(selectedProductForEntry.saleUnit || 'cartelas').toLowerCase()}</p>
                              </div>
                            </div>
                            {stockEntryData.conversionFactor !== (selectedProductForEntry.conversionFactor || 1) && (
                              <div className="flex items-center gap-2 bg-orange-50 border border-orange-100 rounded-xl px-3 py-2 text-xs text-orange-700 font-semibold">
                                <AlertTriangle size={13} />
                                Fator diferente do padrão ({selectedProductForEntry.conversionFactor || 1} {(selectedProductForEntry.saleUnit || 'cartelas').toLowerCase()}/{(selectedProductForEntry.purchaseUnit || 'caixa').toLowerCase()}). Isso afeta apenas este lote.
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Produto normal */
                          <div className="flex gap-4 items-end">
                            <div className="flex-1 space-y-1.5">
                              <label className="text-xs font-semibold text-gray-600">Quantidade <span className="text-red-400">*</span></label>
                              <div className="relative">
                                <input
                                  type="number"
                                  required
                                  min="1"
                                  className="input-field text-2xl font-black pr-24 py-3"
                                  value={stockEntryData.quantity}
                                  onChange={(e) => setStockEntryData(prev => ({ ...prev, quantity: Number(e.target.value) }))}
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-400">
                                  {getSaleUnitPluralLabel(selectedProductForEntry, stockEntryData.quantity)}
                                </span>
                              </div>
                            </div>
                            <div className="pb-1 text-sm text-gray-400">
                              = <span className="font-bold text-green-600">{stockEntryData.quantity}</span> {getSaleUnitPluralLabel(selectedProductForEntry, stockEntryData.quantity)} no estoque
                            </div>
                          </div>
                        )}
                      </section>

                      <div className="h-px bg-gray-100" />

                      {/* Step 4 — custo */}
                      <section>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Custo da compra</p>
                        <div className="grid grid-cols-2 gap-4 items-start">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-600">Custo total do lote <span className="text-red-400">*</span></label>
                            <MoneyInput
                              required
                              defaultValue={stockEntryData.totalCost}
                              className="input-field pl-10 text-xl font-bold"
                              onValueChange={(_, value) => setStockEntryData(prev => ({ ...prev, totalCost: value }))}
                            />
                          </div>
                          {/* Custo unitário calculado */}
                          <div className="bg-gray-50 rounded-xl border border-gray-100 p-3 space-y-1">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Custo por {getSaleUnitLabel(selectedProductForEntry)}</p>
                            <p className="text-xl font-black text-gray-800 tabular-nums">
                              {formatCurrency(stockEntryData.totalCost / Math.max(1, stockEntryData.quantity * (isBlisterProduct(selectedProductForEntry) ? stockEntryData.conversionFactor : 1)))}
                            </p>
                            {selectedProductForEntry.salePrice > 0 && (() => {
                              const unitCost = stockEntryData.totalCost / Math.max(1, stockEntryData.quantity * (isBlisterProduct(selectedProductForEntry) ? stockEntryData.conversionFactor : 1));
                              const margin = ((selectedProductForEntry.salePrice - unitCost) / selectedProductForEntry.salePrice * 100);
                              return (
                                <p className={cn('text-[10px] font-semibold', margin >= 20 ? 'text-green-600' : margin >= 10 ? 'text-yellow-600' : 'text-red-500')}>
                                  Margem: {margin.toFixed(1)}% sobre o preço de venda ({formatCurrency(selectedProductForEntry.salePrice)})
                                </p>
                              );
                            })()}
                          </div>
                        </div>
                      </section>

                      {/* Observações */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-600">Observações do lote</label>
                        <textarea
                          className="input-field min-h-[72px] resize-none"
                          placeholder="Informações adicionais sobre este lote (opcional)..."
                          value={stockEntryData.notes}
                          onChange={(e) => setStockEntryData(prev => ({ ...prev, notes: e.target.value }))}
                        />
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* Footer */}
                <div className="px-7 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between shrink-0">
                  <p className="text-[10px] text-gray-400">
                    {selectedProductForEntry
                      ? `Estoque atual: ${getTotalStock(selectedProductForEntry)} ${getSaleUnitPluralLabel(selectedProductForEntry)}`
                      : 'Selecione um produto para continuar'
                    }
                  </p>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setIsStockEntryModalOpen(false)} className="btn-secondary">Cancelar</button>
                    <button
                      type="submit"
                      disabled={!selectedProductForEntry}
                      className={cn('btn-primary min-w-40 shadow-lg shadow-green-200', !selectedProductForEntry && 'opacity-40 cursor-not-allowed shadow-none')}
                    >
                      <CheckCircle2 size={16} /> Confirmar entrada
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Product Created Success Feedback */}
      <AnimatePresence>
        {createdProductId && (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setCreatedProductId(null);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden p-8 text-center"
            >
              <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check size={40} className="stroke-[3]" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 tracking-tight mb-2 uppercase tracking-widest">Produto Criado!</h3>
              <p className="text-sm text-gray-500 font-semibold tracking-wide leading-relaxed mb-8">
                O produto foi cadastrado com sucesso. <br/>Deseja adicionar o estoque inicial agora?
              </p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => {
                    setStockEntryData(prev => ({ ...prev, productId: createdProductId || '' }));
                      setStockProductSearch('');
                    setCreatedProductId(null);
                    setIsStockEntryModalOpen(true);
                  }}
                  className="w-full py-4 bg-brand-600 text-white rounded-2xl font-semibold tracking-wide shadow-lg shadow-brand-200 hover:bg-brand-700 transition-all flex items-center justify-center gap-2"
                >
                  <Plus size={20} /> Adicionar Estoque Agora
                </button>
                <button 
                  onClick={() => setCreatedProductId(null)}
                  className="w-full py-4 bg-gray-100 text-gray-400 rounded-2xl font-semibold tracking-wide hover:bg-gray-200 hover:text-gray-600 transition-all"
                >
                  Continuar sem estoque
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Products Modal */}
      <AnimatePresence>
        {isImportModalOpen && (
          <ImportProductsModal 
            onClose={() => setIsImportModalOpen(false)}
            system={system}
          />
        )}
      </AnimatePresence>

      {/* Import Invoice Modal */}
      <AnimatePresence>
        {isInvoiceModalOpen && (
          <ProductEntryFlowModal 
            onClose={() => setIsInvoiceModalOpen(false)}
            system={system}
          />
        )}
      </AnimatePresence>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmConfig && (
          <ConfirmDialog 
            title={confirmConfig.title}
            message={confirmConfig.message}
            onConfirm={() => { try { confirmConfig.onConfirm(); } catch (err) { toast.error(err instanceof Error ? err.message : 'Operação não concluída.'); setConfirmConfig(null); } }}
            onCancel={() => setConfirmConfig(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ConfirmDialog({ title, message, onConfirm, onCancel }: { title: string, message: string, onConfirm: () => void, onCancel: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="p-8 text-center">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertCircle size={32} />
          </div>
          <h3 className="text-xl font-black text-gray-900 mb-2 uppercase tracking-tight">{title}</h3>
          <p className="text-sm text-gray-500 font-semibold tracking-wide leading-relaxed">
            {message}
          </p>
        </div>
        <div className="flex border-t border-gray-100">
          <button 
            onClick={onCancel}
            className="flex-1 px-6 py-4 text-xs font-semibold tracking-wide text-gray-400 hover:bg-gray-50 transition-colors border-r border-gray-100"
          >
            Cancelar
          </button>
          <button 
            onClick={onConfirm}
            className="flex-1 px-6 py-4 text-xs font-semibold tracking-wide text-red-600 hover:bg-red-50 transition-colors"
          >
            Sim, Excluir
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function ProductEntryFlowModal({ onClose, system }: { onClose: () => void, system: any }) {
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [openNotesItemId, setOpenNotesItemId] = useState<string | null>(null);
  const [entryNotes, setEntryNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCartela = (item: any) => item.entryType === 'fractioned';
  const unitsPerPackage = (item: any) => isCartela(item) ? Number(item.conversionFactor || 0) : 1;
  const saleUnit = (item: any) => isCartela(item) ? 'Cartela' : getUnitLabel(item.saleUnit || item.unit || 'Unidade');
  const saleUnitPlural = (item: any, quantity?: number) => getUnitLabelPlural(saleUnit(item), quantity);
  const itemBatches = (item: any) => Array.isArray(item.batches) ? item.batches : [];
  const getBatchAvailableQuantity = (batch: any) => Number(batch.availableQuantity ?? batch.quantity ?? 0);
  const hasImportedBatches = (item: any) => itemBatches(item).length > 0;
  const totalPurchaseQuantity = (item: any) => Number(item.quantity || 0);
  const finalStock = (item: any) => totalPurchaseQuantity(item) * unitsPerPackage(item);
  const batchFinalStock = (item: any, batch: any) => getBatchAvailableQuantity(batch) * unitsPerPackage(item);
  const stockControlOptions = ['Unidade', 'Caixa', 'Fardo', 'Pacote', 'Frasco', 'Cartela'];
  const originalUnitCode = (item: any) => normalizeUnit(item.unit || '');
  const shouldShowOriginalUnit = (item: any) => {
    const original = originalUnitCode(item);
    return original && original !== normalizeUnit(getUnitLabel(original));
  };

  const findMatch = (item: any, cnpj = invoiceData?.supplierCNPJ || '') => matchInvoiceProduct(item, system.products, cnpj);

  const findSimilar = (item: any) => {
    const text = (item.description || '').toLowerCase().trim();
    if (text.length < 4) return null;
    return system.products.find((product: Product) => {
      const name = product.name.toLowerCase();
      return name.includes(text.slice(0, 8)) || text.includes(name.slice(0, 8));
    });
  };

  const statusForItem = (item: any) => {
    if (item.status === 'ignorado') return { label: 'Ignorado', color: 'bg-gray-100 text-gray-500' };
    if (item.linkedProductId) return { label: 'Produto ja cadastrado', color: 'bg-green-100 text-green-700' };
    if (findSimilar(item)) return { label: 'Produto parecido encontrado', color: 'bg-yellow-100 text-yellow-700' };
    return { label: 'Produto novo', color: 'bg-blue-100 text-blue-700' };
  };

  const normalizeItems = (items: any[], cnpj = '') => items.map((item) => {
    const existing = findMatch(item, cnpj);
    const existingIsCartela = existing?.saleType === 'fractioned' || existing?.saleMode === 'cartela';
    const entryType = existing ? (existingIsCartela ? 'fractioned' : 'normal') : (item.entryType || 'normal');
    const normalUnit = getUnitLabel(existing?.saleUnit || item.saleUnit || item.unit || 'Unidade');
    const factor = entryType === 'fractioned' ? (existing?.unitsPerPackage || existing?.conversionFactor || item.conversionFactor || 1) : 1;
    return {
      ...item,
      linkedProductId: existing?.id,
      status: existing ? 'vinculado' : 'pendente',
      entryType,
      purchaseUnit: entryType === 'fractioned' ? 'Caixa' : normalUnit,
      saleUnit: entryType === 'fractioned' ? 'Cartela' : normalUnit,
      conversionFactor: factor,
      finalStockQuantity: Number(item.quantity || 0) * factor,
      salePrice: existing?.salePrice ?? money(Number(item.totalValue || 0) / Number(item.quantity || 1) / factor * 1.35),
      batchNumber: item.batchNumber || '',
      expirationDate: item.expirationDate || '',
      manufactureDate: item.manufactureDate || '',
      batchQuantity: item.batchQuantity,
      batches: Array.isArray(item.batches) ? item.batches : [],
      manufacturer: item.manufacturer || ''
    };
  });

  const createBlankItem = () => ({
    id: createId('item-nfe'),
    invoiceProductCode: 'MANUAL',
    barcode: '',
    description: '',
    manufacturer: '',
    unit: 'Unidade',
    quantity: 1,
    unitValue: 0,
    totalValue: 0,
    entryType: 'normal' as const,
    purchaseUnit: 'Unidade',
    saleUnit: 'Unidade',
    conversionFactor: 1,
    finalStockQuantity: 1,
    salePrice: 0,
    batchNumber: '',
    expirationDate: '',
    manufactureDate: '',
    batches: [],
    status: 'pendente' as const
  });

  const startManualEntry = () => {
    const item = createBlankItem();
    setInvoiceData({
      accessKey: `MANUAL-${Date.now()}`,
      number: 'Entrada manual',
      series: '',
      issueDate: new Date().toISOString(),
      supplierName: '',
      supplierCNPJ: '',
      totalValue: 0,
      items: [item]
    });
    setExpandedItemId(item.id);
    setStep(2);
  };

  const addManualItem = () => {
    const item = createBlankItem();
    setInvoiceData((prev: any) => ({ ...prev, items: [...prev.items, item] }));
    setExpandedItemId(item.id);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;
    setLoading(true);
    setError(null);

    if (!selectedFile.name.toLowerCase().endsWith('.xml')) {
      setError('PDF/DANFE recebido. A leitura automatica fica preparada para uma proxima etapa; confira os itens manualmente agora.');
      setLoading(false);
      startManualEntry();
      return;
    }

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = parseNFeXML(evt.target?.result as string);
        if (system.invoices.some((invoice: InvoiceImport) => invoice.accessKey === parsed.accessKey)) {
          setError('Esta nota fiscal ja foi importada anteriormente.');
          setLoading(false);
          return;
        }

        const items = normalizeItems(parsed.items, parsed.supplierCNPJ);
        setError(parsed.warnings?.join("\n") || null);
        setInvoiceData({ ...parsed, items });
        setExpandedItemId(items[0]?.id || null);
        setStep(2);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : 'Erro ao ler o XML.');
      } finally {
        setLoading(false);
      }
    };
    reader.onerror = () => { setLoading(false); setError('Não foi possível ler o arquivo.'); };
    reader.readAsText(selectedFile);
  };

  const updateItem = (itemId: string, updates: any) => {
    setInvoiceData((prev: any) => ({
      ...prev,
      items: prev.items.map((item: any) => {
        if (item.id !== itemId) return item;
        const linked = updates.linkedProductId
          ? system.products.find((product: Product) => product.id === updates.linkedProductId)
          : undefined;
        const updated = {
          ...item,
          ...updates,
          ...(linked ? {
            barcode: item.barcode || linked.barcode,
            entryType: linked.saleType === 'fractioned' || linked.saleMode === 'cartela' ? 'fractioned' : 'normal',
            conversionFactor: linked.unitsPerPackage || linked.conversionFactor || 1,
            saleUnit: linked.saleUnit || 'Unidade',
            purchaseUnit: linked.purchaseUnit || 'Unidade',
            salePrice: linked.salePrice
          } : {})
        };

        if (updated.entryType === 'normal') {
          const friendlyUnit = getUnitLabel(updated.saleUnit || updated.unit || 'Unidade');
          updated.purchaseUnit = friendlyUnit;
          updated.saleUnit = friendlyUnit;
          updated.conversionFactor = 1;
        } else {
          updated.purchaseUnit = 'Caixa';
          updated.saleUnit = 'Cartela';
        }

        updated.finalStockQuantity = finalStock(updated);
        if (updates.costPrice !== undefined) {
          updated.totalValue = money(Number(updates.costPrice) * finalStock(updated));
        } else if (updates.quantity !== undefined && !prev.accessKey?.startsWith('MANUAL-')) {
          // Invoice line cost is preserved; commercial quantity and batch allocation need review.
        } else if (updates.quantity !== undefined) {
          updated.totalValue = money(Number(item.costPrice || 0) * finalStock(updated));
        }
        updated.costPrice = finalStock(updated) > 0 ? updated.totalValue / finalStock(updated) : 0;
        if (!updated.linkedProductId && (updates.conversionFactor !== undefined || updates.entryType !== undefined)) updated.salePrice = money(updated.costPrice * 1.35);
        return updated;
      })
    }));
  };

  const updateImportedBatch = (itemId: string, batchIndex: number, updates: any) => {
    setInvoiceData((prev: any) => ({
      ...prev,
      items: prev.items.map((item: any) => {
        if (item.id !== itemId) return item;
        const batches = itemBatches(item).map((batch: any, index: number) => (
          index === batchIndex ? { ...batch, ...updates } : batch
        ));
        const firstBatch = batches[0];
        const nextItem = {
          ...item,
          batches,
          batchNumber: firstBatch?.batchNumber || '',
          batchQuantity: firstBatch?.quantity,
          manufactureDate: firstBatch?.manufactureDate || '',
          expirationDate: firstBatch?.expirationDate || ''
        };
        nextItem.finalStockQuantity = finalStock(nextItem);
        return nextItem;
      })
    }));
  };

  const activeItems = (invoiceData?.items || []).filter((item: any) => item.status !== 'ignorado');
  const validationErrors = activeItems.flatMap((item: any) => {
    try { validateInvoiceItem(item, system.products.find((p: Product) => p.id === item.linkedProductId)); return []; }
    catch (err) { return [err instanceof Error ? err.message : 'Item inválido.']; }
  });
  const isValid = activeItems.length > 0 && validationErrors.length === 0;
  const importingRef = React.useRef(false);
  const executeImport = () => {
    if (importingRef.current) return;
    if (!isValid) { toast.warning(validationErrors[0] || 'Selecione um item para importar.'); return; }
    importingRef.current = true;
    setLoading(true);
    try {
      const draft = { ...invoiceData, totalValue: invoiceData.accessKey.startsWith('MANUAL-')
        ? activeItems.reduce((sum: number, item: any) => sum + item.totalValue, 0) : invoiceData.totalValue };
      system.importInvoice(draft);
      toast.success('Entrada confirmada no estoque.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível confirmar a entrada.');
    } finally { setLoading(false); importingRef.current = false; }
  };

  const createdCount = activeItems.filter((item: any) => !item.linkedProductId).length;
  const updatedCount = activeItems.filter((item: any) => item.linkedProductId).length;
  const totalAdded = activeItems.reduce((sum: number, item: any) => sum + finalStock(item), 0);
  const stockEntriesCount = activeItems.reduce((sum: number, item: any) => sum + (hasImportedBatches(item) ? itemBatches(item).length : 1), 0);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-[2rem] shadow-2xl w-full max-w-7xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-blue-50/40">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
              <FileText size={20} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900 tracking-tight">Entrada de produtos</h3>
              <p className="text-xs text-blue-600 font-bold">Caixas compradas viram cartelas no estoque quando o produto for vendido em cartela.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="px-8 pt-6">
          <div className="grid grid-cols-3 gap-3">
            {['Importar nota fiscal', 'Conferir produtos', 'Confirmar entrada'].map((label, index) => (
              <div key={label} className={cn('p-3 rounded-2xl border text-center text-xs font-black', step === index + 1 ? 'bg-brand-600 border-brand-600 text-white' : 'bg-gray-50 border-gray-100 text-gray-400')}>
                Etapa {index + 1}: {label}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-8 slim-scrollbar">
          {error && (
            <div className="mb-6 p-4 bg-yellow-50 border border-yellow-100 rounded-2xl flex items-center gap-3 text-yellow-800">
              <AlertCircle size={20} />
              <p className="text-sm font-bold whitespace-pre-line">{error}</p>
            </div>
          )}

          {step > 1 && validationErrors.length > 0 && (
            <div role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">
              <strong>Antes de confirmar:</strong><ul className="list-disc pl-5">{validationErrors.map((message: string, index: number) => <li key={index}>{message}</li>)}</ul>
            </div>
          )}
          {step === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col items-center justify-center py-14 border-2 border-dashed border-blue-200 rounded-[2rem] bg-blue-50/40">
                <FileText size={48} className="text-blue-500 mb-4" />
                <h4 className="text-lg font-black text-gray-900 mb-2">Importar nota fiscal</h4>
                <p className="text-sm text-gray-500 mb-6 text-center max-w-sm">Envie o XML da NF-e para preencher produtos, custos e lotes. Para DANFE/PDF, use a entrada manual.</p>
                <input type="file" accept=".xml" onChange={handleFileSelect} className="hidden" id="entry-upload" />
                <label htmlFor="entry-upload" className="btn-primary px-8 cursor-pointer">
                  {loading ? 'Lendo arquivo...' : <><Upload size={18} /> Escolher arquivo</>}
                </label>
              </div>
              <div className="flex flex-col items-center justify-center py-14 border border-gray-100 rounded-[2rem] bg-white">
                <Package size={48} className="text-brand-500 mb-4" />
                <h4 className="text-lg font-black text-gray-900 mb-2">Entrada manual</h4>
                <p className="text-sm text-gray-500 mb-6 text-center max-w-sm">Use quando a nota ainda nao foi importada ou para cadastrar um produto direto no estoque.</p>
                <button onClick={startManualEntry} className="btn-secondary px-8">
                  <Plus size={18} /> Comecar manualmente
                </button>
              </div>
            </div>
          )}

          {step === 2 && invoiceData && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4">
                <input
                  className="input-field"
                  placeholder="Fornecedor"
                  value={invoiceData.supplierName}
                  onChange={(event) => setInvoiceData((prev: any) => ({ ...prev, supplierName: event.target.value }))}
                />
                <input
                  className="input-field"
                  placeholder="Numero da nota"
                  value={invoiceData.number}
                  onChange={(event) => setInvoiceData((prev: any) => ({ ...prev, number: event.target.value }))}
                />
                <button onClick={addManualItem} className="btn-secondary">
                  <Plus size={18} /> Adicionar produto
                </button>
              </div>

              {(() => {
                const selectedItem = invoiceData.items.find((item: any) => item.id === expandedItemId) || invoiceData.items[0];
                if (!selectedItem) {
                  return (
                    <div className="rounded-3xl border border-dashed border-gray-200 bg-gray-50 p-10 text-center">
                      <p className="text-sm font-bold text-gray-500">Nenhum produto encontrado na nota fiscal.</p>
                    </div>
                  );
                }

                const selectedStatus = statusForItem(selectedItem);
                const selectedSimilar = findSimilar(selectedItem);
                const selectedStatusLabel = selectedItem.status === 'ignorado'
                  ? 'Ignorado'
                  : selectedItem.linkedProductId
                    ? 'Cadastrado'
                    : 'Novo';

                return (
                  <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
                    <aside className="rounded-3xl border border-gray-100 bg-gray-50/60 p-4">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-black text-gray-900">Produtos da nota fiscal</h4>
                          <p className="text-[11px] font-bold text-gray-400">{invoiceData.items.length} item(ns)</p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase text-gray-500 border border-gray-100">
                          {activeItems.length} ativos
                        </span>
                      </div>

                      <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
                        {invoiceData.items.map((item: any) => {
                          const isSelected = selectedItem.id === item.id;
                          const compactStatus = item.status === 'ignorado'
                            ? { label: 'Ignorado', className: 'bg-gray-100 text-gray-500' }
                            : item.linkedProductId
                              ? { label: 'Cadastrado', className: 'bg-green-100 text-green-700' }
                              : { label: 'Novo', className: 'bg-blue-100 text-blue-700' };

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setExpandedItemId(item.id)}
                              className={cn(
                                'w-full rounded-2xl border p-3 text-left transition-all',
                                isSelected ? 'border-brand-400 bg-brand-50 shadow-sm' : 'border-gray-100 bg-white hover:border-brand-200 hover:bg-blue-50/30',
                                item.status === 'ignorado' && 'opacity-60'
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h5 className="line-clamp-2 text-xs font-black leading-snug text-gray-900">
                                  {item.description || 'Produto sem nome'}
                                </h5>
                                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wide', compactStatus.className)}>
                                  {compactStatus.label}
                                </span>
                              </div>
                              <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-bold text-gray-500">
                                <span className="truncate">Cód. barras: {item.barcode || '-'}</span>
                                <span className="shrink-0">Qtd: {item.quantity || 0}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </aside>

                    <section className="rounded-3xl border border-gray-100 bg-white shadow-sm overflow-hidden">
                      <div className="border-b border-gray-100 bg-white p-5">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0">
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide', selectedStatus.color)}>
                                {selectedStatusLabel}
                              </span>
                              {selectedSimilar && !selectedItem.linkedProductId && (
                                <span className="rounded-full bg-yellow-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-yellow-700">
                                  Similar encontrado
                                </span>
                              )}
                            </div>
                            <h4 className="text-xl font-black leading-tight text-gray-900">
                              {selectedItem.description || 'Produto sem nome'}
                            </h4>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-gray-500">
                              <span>Cód. de barras: {selectedItem.barcode || '-'}</span>
                              <span>Quantidade da nota: {selectedItem.quantity || 0} {getUnitLabelPlural(selectedItem.unit || saleUnit(selectedItem), selectedItem.quantity)}</span>
                              <span>Unidade original: {originalUnitCode(selectedItem) || getUnitLabel(selectedItem.unit || selectedItem.saleUnit || 'Unidade')}</span>
                            </div>
                            {selectedSimilar && !selectedItem.linkedProductId && (
                              <p className="mt-2 text-xs font-bold text-yellow-700">Parecido: {selectedSimilar.name}</p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => updateItem(selectedItem.id, { status: selectedItem.status === 'ignorado' ? 'pendente' : 'ignorado' })}
                            className={cn('btn-secondary shrink-0', selectedItem.status !== 'ignorado' && 'text-red-600')}
                          >
                            {selectedItem.status === 'ignorado' ? 'Reativar produto' : 'Ignorar produto'}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-5 p-5">
                        <div className="rounded-2xl border border-gray-100 bg-gray-50/40 p-4">
                          <h5 className="mb-3 text-xs font-semibold tracking-wide text-gray-500">Dados básicos</h5>
                          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                            <div className="space-y-1 lg:col-span-2">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Nome do produto</label>
                              <input className="input-field" value={selectedItem.description} onChange={(event) => updateItem(selectedItem.id, { description: event.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Fabricante</label>
                              <input className="input-field" value={selectedItem.manufacturer || ''} onChange={(event) => updateItem(selectedItem.id, { manufacturer: event.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cód. de barras</label>
                              <input className="input-field" value={selectedItem.barcode} onChange={(event) => updateItem(selectedItem.id, { barcode: event.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Unidade original da nota</label>
                              <input className="input-field bg-white/70" value={originalUnitCode(selectedItem) || selectedItem.unit || ''} readOnly />
                            </div>
                            <div className="space-y-1 lg:col-span-3">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Vincular produto</label>
                              <select
                                className="input-field"
                                value={selectedItem.linkedProductId || 'new'}
                                onChange={(event) => updateItem(selectedItem.id, { linkedProductId: event.target.value === 'new' ? undefined : event.target.value, status: event.target.value === 'new' ? 'pendente' : 'vinculado' })}
                              >
                                <option value="new">Cadastrar como produto novo</option>
                                {system.products.map((product: Product) => (
                                  <option key={product.id} value={product.id}>{product.name}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-gray-100 bg-white p-4">
                          <h5 className="mb-3 text-xs font-semibold tracking-wide text-gray-500">Tipo de venda</h5>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => updateItem(selectedItem.id, { entryType: 'normal', conversionFactor: 1, saleUnit: getUnitLabel(selectedItem.unit || 'Unidade') })}
                              className={cn('rounded-2xl border p-3 text-left transition-all', !isCartela(selectedItem) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-100 bg-gray-50/60 text-gray-600 hover:border-brand-200')}
                            >
                              <span className="flex items-center gap-2 text-sm font-black">
                                <span className={cn('h-3 w-3 rounded-full border-2', !isCartela(selectedItem) ? 'border-brand-600 bg-brand-600' : 'border-gray-300 bg-white')} />
                                Produto normal
                              </span>
                              <span className="mt-1 block text-xs font-bold opacity-80">Vendido por unidade</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateItem(selectedItem.id, { entryType: 'fractioned', purchaseUnit: 'Caixa', saleUnit: 'Cartela', conversionFactor: selectedItem.conversionFactor > 1 ? selectedItem.conversionFactor : 1 })}
                              className={cn('rounded-2xl border p-3 text-left transition-all', isCartela(selectedItem) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-100 bg-gray-50/60 text-gray-600 hover:border-brand-200')}
                            >
                              <span className="flex items-center gap-2 text-sm font-black">
                                <span className={cn('h-3 w-3 rounded-full border-2', isCartela(selectedItem) ? 'border-brand-600 bg-brand-600' : 'border-gray-300 bg-white')} />
                                Produto vendido em cartela
                              </span>
                              <span className="mt-1 block text-xs font-bold opacity-80">Comprado em caixa e vendido por cartela</span>
                            </button>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-gray-100 bg-white p-4">
                          <h5 className="mb-3 text-xs font-semibold tracking-wide text-gray-500">Estoque e preço</h5>
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Quantidade comprada</label>
                              <input type="number" min="1" className="input-field" value={selectedItem.quantity} onChange={(event) => updateItem(selectedItem.id, { quantity: Number(event.target.value) })} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Controle de estoque</label>
                              {isCartela(selectedItem) ? (
                                <input type="number" min="1" className="input-field" value={selectedItem.conversionFactor} onChange={(event) => updateItem(selectedItem.id, { conversionFactor: Number(event.target.value) })} />
                              ) : (
                                <select className="input-field" value={saleUnit(selectedItem)} onChange={(event) => updateItem(selectedItem.id, { saleUnit: event.target.value })}>
                                  {stockControlOptions.map((unit) => (
                                    <option key={unit} value={unit}>{unit}</option>
                                  ))}
                                </select>
                              )}
                              <p className="text-[10px] font-bold text-gray-400">{isCartela(selectedItem) ? 'Cartelas por caixa' : 'Unidade controlada'}</p>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Custo por unid.</label>
                              <MoneyInput value={numberToBRLCashDigits(finalStock(selectedItem) > 0 ? selectedItem.totalValue / finalStock(selectedItem) : 0)} className="input-field" onValueChange={(_, value) => updateItem(selectedItem.id, { costPrice: value })} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isCartela(selectedItem) ? 'Preço por cartela' : 'Preço de venda'}</label>
                              <MoneyInput value={numberToBRLCashDigits(selectedItem.salePrice || 0)} className="input-field" onValueChange={(_, value) => updateItem(selectedItem.id, { salePrice: value })} />
                            </div>
                          </div>

                          <div className="mt-4 rounded-2xl bg-green-50 border border-green-100 p-4">
                            <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-1">Resumo do estoque</p>
                            {isCartela(selectedItem) ? (
                              <p className="text-sm font-black text-green-800">{totalPurchaseQuantity(selectedItem)} {getUnitLabelPlural('Caixa', totalPurchaseQuantity(selectedItem))} x {selectedItem.conversionFactor} cartelas por caixa = {finalStock(selectedItem)} {getUnitLabelPlural('Cartela', finalStock(selectedItem))} no estoque</p>
                            ) : (
                              <p className="text-sm font-black text-green-800">{totalPurchaseQuantity(selectedItem)} {saleUnitPlural(selectedItem, totalPurchaseQuantity(selectedItem))} no estoque</p>
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <h5 className="text-xs font-semibold tracking-wide text-gray-500">Lote e validade</h5>
                            {hasImportedBatches(selectedItem) && (
                              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-black text-blue-600">
                                {itemBatches(selectedItem).length} lote(s)
                              </span>
                            )}
                          </div>
                          {hasImportedBatches(selectedItem) ? (
                            <div className="space-y-3">
                              {itemBatches(selectedItem).map((batch: any, batchIndex: number) => (
                                <div key={batchIndex} className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-2xl bg-white p-3 border border-gray-100">
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Lote</label>
                                    <input className="input-field" placeholder="Lote opcional" value={batch.batchNumber || ''} onChange={(event) => updateImportedBatch(selectedItem.id, batchIndex, { batchNumber: event.target.value })} />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Quantidade do lote</label>
                                    <input type="number" min="0" className="input-field" value={batch.quantity || 0} onChange={(event) => updateImportedBatch(selectedItem.id, batchIndex, { quantity: Number(event.target.value) })} />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Data de fabricação</label>
                                    <input type="date" className="input-field" value={batch.manufactureDate || ''} onChange={(event) => updateImportedBatch(selectedItem.id, batchIndex, { manufactureDate: event.target.value })} />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Validade</label>
                                    <input type="date" className="input-field" value={batch.expirationDate || ''} onChange={(event) => updateImportedBatch(selectedItem.id, batchIndex, { expirationDate: event.target.value })} />
                                  </div>
                                  <div className="md:col-span-4 text-[11px] font-bold text-blue-700">
                                    Este lote adicionará {batchFinalStock(selectedItem, batch)} {saleUnitPlural(selectedItem, batchFinalStock(selectedItem, batch))} ao estoque.
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="space-y-1">
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Lote</label>
                                <input className="input-field" placeholder="Lote opcional" value={selectedItem.batchNumber} onChange={(event) => updateItem(selectedItem.id, { batchNumber: event.target.value })} />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Data de fabricação</label>
                                <input type="date" className="input-field" value={selectedItem.manufactureDate || ''} onChange={(event) => updateItem(selectedItem.id, { manufactureDate: event.target.value })} />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Validade</label>
                                <input type="date" className="input-field" value={selectedItem.expirationDate} onChange={(event) => updateItem(selectedItem.id, { expirationDate: event.target.value })} />
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl border border-gray-100 bg-white">
                          <button
                            type="button"
                            onClick={() => setOpenNotesItemId(openNotesItemId === selectedItem.id ? null : selectedItem.id)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                          >
                            <span className="text-xs font-semibold tracking-wide text-gray-500">Observações (opcional)</span>
                            <ChevronRight className={cn('text-gray-400 transition-transform', openNotesItemId === selectedItem.id && 'rotate-90')} size={18} />
                          </button>
                          {openNotesItemId === selectedItem.id && (
                            <div className="border-t border-gray-100 p-4">
                              <textarea
                                className="input-field min-h-24 resize-none"
                                placeholder="Anotações internas sobre esta entrada..."
                                value={entryNotes[selectedItem.id] || ''}
                                onChange={(event) => setEntryNotes((current) => ({ ...current, [selectedItem.id]: event.target.value }))}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  </div>
                );
              })()}


              <div className="flex justify-between pt-4">
                <button onClick={() => setStep(1)} className="btn-secondary">Voltar</button>
                <button onClick={() => setStep(3)} disabled={!isValid} className="btn-primary px-8 disabled:opacity-50 disabled:cursor-not-allowed">Conferir resumo da entrada</button>
              </div>
            </div>
          )}

          {step === 3 && invoiceData && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-5 bg-blue-50 rounded-2xl border border-blue-100">
                  <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Produtos cadastrados</p>
                  <p className="text-3xl font-black text-blue-700">{createdCount}</p>
                </div>
                <div className="p-5 bg-green-50 rounded-2xl border border-green-100">
                  <p className="text-[10px] font-black text-green-500 uppercase tracking-widest">Produtos atualizados</p>
                  <p className="text-3xl font-black text-green-700">{updatedCount}</p>
                </div>
                <div className="p-5 bg-purple-50 rounded-2xl border border-purple-100">
                  <p className="text-[10px] font-black text-purple-500 uppercase tracking-widest">Entradas criadas</p>
                  <p className="text-3xl font-black text-purple-700">{stockEntriesCount}</p>
                </div>
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Estoque adicionado</p>
                  <p className="text-3xl font-black text-gray-800">{totalAdded}</p>
                </div>
              </div>

              <div className="card overflow-hidden">
                <table>
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th>Lote</th>
                      <th>Validade</th>
                      <th>Entrada</th>
                      <th>Estoque</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeItems.map((item: any) => (
                      <tr key={item.id}>
                        <td className="font-bold">{item.description}</td>
                        <td>{hasImportedBatches(item) ? `${itemBatches(item).length} lote(s)` : (item.batchNumber || 'Sem lote informado')}</td>
                        <td>{hasImportedBatches(item) ? 'Conforme lotes importados' : (item.expirationDate ? new Date(item.expirationDate).toLocaleDateString('pt-BR') : 'Sem validade')}</td>
                        <td>{isCartela(item) ? `${totalPurchaseQuantity(item)} ${getUnitLabelPlural('Caixa', totalPurchaseQuantity(item))} x ${item.conversionFactor} cartelas` : `${totalPurchaseQuantity(item)} ${saleUnitPlural(item, totalPurchaseQuantity(item))}`}</td>
                        <td className="font-black text-green-700">{finalStock(item)} {saleUnitPlural(item, finalStock(item))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between pt-4">
                <button onClick={() => setStep(2)} className="btn-secondary">Voltar</button>
                <button onClick={executeImport} disabled={loading} className="btn-primary px-8">
                  {loading ? 'Confirmando...' : 'Confirmar entrada no estoque'}
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function InvoicesList({ invoices, onDelete }: { invoices: InvoiceImport[], onDelete: (id: string) => void }) {
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceImport | null>(null);

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-[10px] font-semibold tracking-wide text-gray-400">
              <tr>
                <th className="px-6 py-4">Nota / Série</th>
                <th className="px-6 py-4">Fornecedor</th>
                <th className="px-6 py-4">Emissão / Importação</th>
                <th className="px-6 py-4">Valor Total</th>
                <th className="px-6 py-4">Itens</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Responsável</th>
                <th className="px-6 py-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50 transition-colors text-xs">
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-bold text-gray-900">{inv.number}</span>
                      <span className="text-[10px] text-gray-400 uppercase">Série {inv.series}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-bold text-gray-900">{inv.supplierName}</span>
                      <span className="text-[10px] text-gray-400">{inv.supplierCNPJ}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-gray-900 font-medium">Emit: {new Date(inv.issueDate).toLocaleDateString()}</span>
                      <span className="text-[10px] text-gray-400">Imp: {new Date(inv.importedAt).toLocaleDateString()}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-black">
                    {formatCurrency(inv.totalValue)}
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 bg-blue-50 text-blue-600 rounded-lg font-black text-[10px]">
                      {inv.items.length} ITENS
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-[9px] font-black uppercase">
                      <CheckCircle2 size={10} /> {inv.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-500 uppercase text-[10px] font-bold">
                    {inv.responsible}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => setSelectedInvoice(inv)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                        title="Ver Detalhes"
                      >
                        <ChevronRight size={20} />
                      </button>
                      
                    </div>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-300 italic">
                    Nenhuma nota fiscal registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Details Modal */}
      <AnimatePresence>
        {selectedInvoice && (
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedInvoice(null);
            }}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 tracking-tight uppercase tracking-widest leading-none">Detalhes da Nota Fiscal</h3>
                    <p className="text-xs text-gray-500 mt-1 uppercase tracking-widest">NF: {selectedInvoice.number} | Chave: {selectedInvoice.accessKey}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedInvoice(null)}
                  className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 slim-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                   <div className="space-y-4">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b pb-2">Informações do Fornecedor</h4>
                      <div className="space-y-1">
                         <p className="text-lg font-black text-gray-900 leading-tight">{selectedInvoice.supplierName}</p>
                         <p className="text-sm font-bold text-gray-500">{selectedInvoice.supplierCNPJ}</p>
                      </div>
                   </div>
                   <div className="space-y-4">
                      <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b pb-2">Resumo da Nota</h4>
                      <div className="grid grid-cols-2 gap-4">
                         <div>
                            <span className="text-[10px] text-gray-400 font-semibold tracking-wide">Data Emissão</span>
                            <p className="font-bold text-gray-700">{new Date(selectedInvoice.issueDate).toLocaleDateString()}</p>
                         </div>
                         <div>
                            <span className="text-[10px] text-gray-400 font-semibold tracking-wide">Valor Total</span>
                            <p className="font-black text-blue-600 italic tracking-tighter text-lg">{formatCurrency(selectedInvoice.totalValue)}</p>
                         </div>
                      </div>
                   </div>
                </div>

                <div className="space-y-4">
                   <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b pb-2">Itens Importados</h4>
                   <div className="card overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-gray-50 text-[10px] font-semibold tracking-wide text-gray-400">
                          <tr>
                            <th className="px-4 py-3">Produto</th>
                            <th className="px-4 py-3">Qtd</th>
                            <th className="px-4 py-3">Custo Unit.</th>
                            <th className="px-4 py-3">Lote / Validade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {selectedInvoice.items.map((item) => (
                            <tr key={item.id} className="text-xs hover:bg-gray-50 transition-colors">
                              <td className="px-4 py-3">
                                <div className="flex flex-col">
                                  <span className="font-bold text-gray-900 uppercase leading-tight">{item.description}</span>
                                  <span className="text-[10px] text-gray-400 font-mono mt-0.5">Cód: {item.invoiceProductCode}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-black text-gray-700">{item.quantity} {getUnitLabelPlural(item.unit, item.quantity)}</span>
                                {item.entryType === 'fractioned' && (
                                  <p className="text-[9px] text-blue-500 font-black uppercase mt-0.5">Final: {item.finalStockQuantity} {getUnitLabelPlural(item.saleUnit, item.finalStockQuantity)}</p>
                                )}
                                {normalizeUnit(item.unit) && normalizeUnit(item.unit) !== normalizeUnit(getUnitLabel(item.unit)) && (
                                  <p className="text-[9px] text-gray-400 font-bold mt-0.5">Original: {normalizeUnit(item.unit)}</p>
                                )}
                              </td>
                              <td className="px-4 py-3 text-gray-600 font-bold">
                                {formatCurrency(item.unitValue)}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-col">
                                  <span className="font-bold text-gray-700">{item.batchNumber || '-'}</span>
                                  <span className="text-[10px] text-red-500 font-bold">
                                    {item.expirationDate ? new Date(item.expirationDate).toLocaleDateString() : 'Sem validade'}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                   </div>
                </div>
              </div>
              
              <div className="p-6 border-t border-gray-100 flex justify-end">
                <button onClick={() => setSelectedInvoice(null)} className="btn-secondary px-8">Fechar Detalhes</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ImportProductsModal({ onClose, system }: { onClose: () => void, system: any }) {
  const toast = useToast();
  const [pricesOnly, setPricesOnly] = useState(false);
  const [includeCredit, setIncludeCredit] = useState(false);
  const [plan, setPlan] = useState<PricePlan | null>(null);
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<any[]>([]);
  const [mapping, setMapping] = useState<any>({});
  const [preview, setPreview] = useState<any[]>([]);
  const [duplicateAction, setDuplicateAction] = useState<'update' | 'ignore' | 'import'>('update');
  const [loading, setLoading] = useState(false);

  const columns = [
    { key: 'name', label: 'Produto', required: true, synonyms: ['Produto', 'Nome', 'Nome do Produto', 'Descrição'] },
    { key: 'barcode', label: 'Código de Barras', synonyms: ['Código de Barras', 'Codigo de Barras', 'EAN', 'EAN-13', 'Barcode'] },
    { key: 'costPrice', label: 'Preço de Custo', synonyms: ['Preço de Custo', 'Preço de Custo (un.)', 'Custo', 'Custo Unitário'] },
    { key: 'salePrice', label: 'Preço de Venda', synonyms: ['Preço de Venda', 'Preço de Venda (un.)', 'Venda', 'Valor de Venda'] },
    { key: 'quantity', label: 'Quantidade', synonyms: ['Quantidade - Atual', 'Quantidade', 'Estoque', 'Estoque Atual'] },
    { key: 'unit', label: 'Unidade', synonyms: ['Unidade de Medida', 'Unidade', 'UN'] },
    { key: 'active', label: 'Ativo', synonyms: ['Ativo', 'Status'] },
    { key: 'externalCode', label: 'Código Sistema', synonyms: ['Código Sistema Produto', 'Código Sistema', 'External Code'] },
  ];

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFile(file);
    setLoading(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result, { type: 'array', raw: true });
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        if (!data.length) throw new Error();
        const keys = Object.keys(data[0]);
        const autoMapping: Record<string, string> = {};
        for (const col of columns) {
          const match = keys.find(k => [col.key, ...col.synonyms].some(s => s.toLowerCase() === k.trim().toLowerCase()));
          if (match) autoMapping[col.key] = match;
        }
        setImportData(data);
        setMapping(autoMapping);
        setStep(2);
      } catch {
        toast.error('Não foi possível ler os produtos. Confira a primeira aba e os cabeçalhos.');
      }
      setLoading(false);
    };
    reader.onerror = () => { setLoading(false); toast.error('Erro de leitura do arquivo.'); };
    reader.readAsArrayBuffer(file);
  };

  const generatePreview = () => {
    if (pricesOnly) {
      const { products, customers, sales } = system;
      setPlan(planPrices({ products, customers, sales }, importData, mapping, includeCredit));
      setStep(3);
      return;
    }
    const parseNumber = (value: unknown) => {
      if (typeof value === 'number') return value;
      const text = String(value ?? '').replace(/R\$|\s/g, '');
      return Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text);
    };
    const products = importData.map((row: any) => {
      const p: any = {
        name: String(row[mapping.name] || '').trim(),
        barcode: String(row[mapping.barcode] || '').trim(),
        costPrice: parseNumber(row[mapping.costPrice]),
        salePrice: parseNumber(row[mapping.salePrice]),
        quantity: parseNumber(row[mapping.quantity]),
        unit: row[mapping.unit] || 'Unidade',
        active: row[mapping.active]?.toString().toLowerCase() !== 'false',
        externalCode: row[mapping.externalCode] || '',
      };

      // Status calc
      let status = 'Pronto para importar';
      let statusColor = 'text-green-600';

      if (!p.name || [p.costPrice, p.salePrice, p.quantity].some(n => !Number.isFinite(n) || n < 0)) {
        status = 'Dados inválidos';
        statusColor = 'text-red-600';
      } else {
        const duplicate = system.products.find((existing: any) => 
          (p.barcode && existing.barcode === p.barcode) || 
          existing.name.toLowerCase() === p.name.toLowerCase()
        );
        if (duplicate) {
          status = 'Duplicado';
          statusColor = 'text-orange-600';
        }
      }

      return { ...p, importStatus: status, importStatusColor: statusColor };
    });

    setPreview(products);
    setStep(3);
  };

  const executeImport = () => {
    if (pricesOnly && plan) {
      try {
        system.applyPrices(plan);
        toast.success(`Reajuste concluído. Produtos alterados: ${plan.changed}. Notas recalculadas: ${plan.noteCount}.`);
        onClose();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Erro ao aplicar reajuste.');
      }
      return;
    }
    const localStore: LocalStore = system.localStore;
    setLoading(true);
    let imported = 0;
    let ignored = 0;
    let updated = 0;

    try {
    localStore.transaction(() => {
    preview.forEach(p => {
      if (p.importStatus === 'Dados inválidos') {
        throw new Error('Há linhas inválidas na planilha. Corrija antes de importar.');
      }
      if (!p.name) {
        ignored++;
        return;
      }

      const existing = localStore.get<Product[]>('farmagestor_products', system.products).find((existing: any) => 
        (p.barcode && existing.barcode === p.barcode) || 
        existing.name.toLowerCase() === p.name.toLowerCase()
      );

      if (existing) {
        if (duplicateAction === 'ignore') {
          ignored++;
          return;
        } else if (duplicateAction === 'update') {
          system.updateProduct({
            ...existing,
            salePrice: p.salePrice || existing.salePrice,
            costPrice: p.costPrice || existing.costPrice,
            unit: p.unit || existing.unit,
            externalCode: p.externalCode || existing.externalCode,
          });
          
          if (p.quantity > 0) {
            system.addStockEntry({
              productId: existing.id,
              batchNumber: 'IMPORTACAO',
              quantity: p.quantity,
              unitPurchase: p.unit,
              unitSale: p.unit,
              conversionFactor: 1,
              expirationDate: '',
              entryDate: new Date().toISOString().split('T')[0],
              supplier: '',
              costPrice: p.costPrice * p.quantity,
              notes: 'Importação de produtos'
            });
          }
          updated++;
          return;
        }
      }

      // Create new product
      const newProduct = {
        name: p.name,
        category: 'Medicamento' as any,
        barcode: p.barcode,
        manufacturer: '',
        defaultSupplier: '',
        salePrice: p.salePrice,
        minStock: DEFAULT_MIN_STOCK,
        status: 'ativo' as const,
        batches: [],
        externalCode: p.externalCode,
        unit: p.unit,
        active: p.active
      };

      // Add product first to get the ID (system.addProduct usually returns or generates ID)
      // Since system.addProduct is Omit<Product, 'id'>, we can't easily get the ID back synchronously 
      // unless we change how addProduct works or use the random generator here too.
      // In useSystem.ts, addProduct generates a random ID.
      
      const productId = createId('produto');
      system.addProduct({ ...newProduct, id: productId });

      if (p.quantity > 0) {
        system.addStockEntry({
          productId: productId,
          batchNumber: 'IMPORTACAO',
          quantity: p.quantity,
          unitPurchase: p.unit,
          unitSale: p.unit,
          conversionFactor: 1,
          expirationDate: '',
          entryDate: new Date().toISOString().split('T')[0],
          supplier: '',
          costPrice: p.costPrice * p.quantity,
          notes: 'Entrada Inicial (Importação)'
        });
      }
      imported++;
    });

    });
    toast.success(`Importação concluída!\n${imported} produtos novos, ${updated} atualizados, ${ignored} ignorados.`);
    setLoading(false);
    onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Erro ao importar planilha.'); }
    finally { setLoading(false); }
  };

  const counts = {
    total: preview.length,
    ready: preview.filter(p => p.importStatus === 'Pronto para importar').length,
    duplicate: preview.filter(p => p.importStatus === 'Duplicado').length,
    error: preview.filter(p => p.importStatus === 'Dados inválidos').length,
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-orange-100 text-orange-600 rounded-xl">
                <Upload size={20} />
             </div>
             <h3 className="text-xl font-bold text-gray-900 tracking-tight uppercase tracking-widest">Importar Produtos</h3>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 slim-scrollbar">
          {step === 1 && (
            <>
            <div className="grid grid-cols-2 gap-3 mb-5">
              {[false, true].map(mode => (
                <button key={String(mode)} aria-pressed={pricesOnly === mode} onClick={() => setPricesOnly(mode)}
                  className={cn('rounded-2xl border-2 p-4 text-left text-sm', pricesOnly === mode ? 'border-brand-500 bg-brand-50' : 'border-gray-200')}>
                  <strong>{mode ? 'Reajustar preços' : 'Importar produtos e estoque'}</strong>
                  <span className="block mt-1 text-gray-600">{mode ? 'Atualiza preços de venda e permite recalcular vendas a prazo. Mantém estoque e custos.' : 'Cadastra produtos e soma as quantidades informadas ao estoque.'}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col items-center justify-center py-12 border-2 border-dashed border-gray-200 rounded-[2rem] bg-gray-50/50">
              <div className="p-6 bg-white rounded-full shadow-sm mb-4">
                <FileDown size={48} className="text-brand-500" />
              </div>
              <h4 className="text-lg font-black text-gray-900 mb-2">Selecione o arquivo</h4>
              <p className="text-sm text-gray-500 mb-6 text-center max-w-sm">
                Envie sua planilha de produtos no formato <strong>.xlsx</strong> ou <strong>.csv</strong>.
              </p>
              <input 
                type="file" 
                accept=".xlsx, .csv" 
                onChange={handleFileSelect}
                className="hidden" 
                id="file-upload" 
                disabled={loading}
              />
              <label 
                htmlFor="file-upload" 
                className="btn-primary px-8 py-3 cursor-pointer flex items-center gap-2"
              >
                {loading ? 'Processando...' : <><Upload size={18} /> Escolher Arquivo</>}
              </label>
            </div>
            </>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-gray-900 uppercase tracking-widest text-xs">Mapeamento de Colunas</h4>
                <p className="text-xs text-gray-500 italic">Verifique se as colunas da planilha correspondem aos campos do sistema.</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {columns.filter(col => !pricesOnly || ['name','barcode','externalCode','salePrice'].includes(col.key)).map(col => (
                  <div key={col.key} className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between group hover:border-brand-200 transition-all">
                    <div>
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">
                        {col.label} {(pricesOnly ? col.key === 'salePrice' : col.required) && <span className="text-red-500">*</span>}
                      </span>
                      <span className="text-sm font-bold text-gray-700">{mapping[col.key] || 'Não mapeado'}</span>
                    </div>
                    <select 
                      className="input-field text-xs w-48"
                      value={mapping[col.key] || ''}
                      onChange={(e) => setMapping({ ...mapping, [col.key]: e.target.value })}
                    >
                      <option value="">Ignorar</option>
                      {Object.keys(importData[0] || {}).map(k => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {pricesOnly && <div className="space-y-3 text-sm bg-brand-50 rounded-2xl p-4">
                <p>Informe o preço por unidade de venda. A busca usa o código de barras, depois o código do sistema e, apenas na ausência de ambos, o nome exato. Use colunas distintas.</p>
                <label className="flex gap-2 font-bold">
                  <input type="checkbox" checked={includeCredit} onChange={e => setIncludeCredit(e.target.checked)} />
                  Recalcular também as notas a prazo em aberto
                </label>
                {includeCredit && <p>Os preços da planilha substituirão os dos itens identificados, inclusive em notas parcialmente pagas. Entradas, pagamentos, taxas e descontos em reais serão mantidos. Confira os acordos com os clientes e faça um backup antes de confirmar.</p>}
              </div>}
              <div className="flex justify-between pt-4">
                <button onClick={() => setStep(1)} className="btn-secondary">Voltar</button>
                <button 
                  onClick={generatePreview}
                  disabled={pricesOnly ? !mapping.salePrice || !(mapping.name || mapping.barcode || mapping.externalCode)
                    || [mapping.name, mapping.barcode, mapping.externalCode].includes(mapping.salePrice) : !mapping.name}
                  className="btn-primary"
                >
                  Continuar para Prévia
                </button>
              </div>
            </div>
          )}

          {step === 3 && pricesOnly && plan && <PricePreview plan={plan} back={() => setStep(2)} apply={executeImport} />}
          {step === 3 && !pricesOnly && (
            <div className="space-y-6">
              {/* Stats Banner */}
              <div className="grid grid-cols-4 gap-4">
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                  <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest block">Total</span>
                  <span className="text-2xl font-black text-blue-700">{counts.total}</span>
                </div>
                <div className="p-4 bg-green-50 border border-green-100 rounded-2xl">
                  <span className="text-[10px] font-black text-green-400 uppercase tracking-widest block">Pronto</span>
                  <span className="text-2xl font-black text-green-700">{counts.ready}</span>
                </div>
                <div className="p-4 bg-orange-50 border border-orange-100 rounded-2xl">
                  <span className="text-[10px] font-black text-orange-400 uppercase tracking-widest block">Duplicados</span>
                  <span className="text-2xl font-black text-orange-700">{counts.duplicate}</span>
                </div>
                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl">
                  <span className="text-[10px] font-black text-red-400 uppercase tracking-widest block">Erros</span>
                  <span className="text-2xl font-black text-red-700">{counts.error}</span>
                </div>
              </div>

              {/* Duplicate Strategy */}
              <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between">
                <div>
                   <h5 className="text-sm font-bold text-gray-900">O que fazer com duplicados?</h5>
                   <p className="text-[10px] text-gray-500 uppercase font-black">Identificação por código de barras ou nome</p>
                </div>
                <div className="flex gap-2">
                   {[
                     { id: 'update', label: 'Atualizar e somar estoque', icon: <CheckCircle2 size={14} /> },
                     { id: 'ignore', label: 'Ignorar Duplicados', icon: <X size={14} /> },
                     { id: 'import', label: 'Importar Mesmo Assim', icon: <Plus size={14} /> },
                   ].map(opt => (
                     <button
                       key={opt.id}
                       onClick={() => setDuplicateAction(opt.id as any)}
                       className={cn(
                         "px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border-2",
                         duplicateAction === opt.id 
                           ? "bg-brand-600 border-brand-600 text-white shadow-lg shadow-brand-100" 
                           : "bg-white border-gray-200 text-gray-500 hover:border-gray-300"
                       )}
                     >
                       {opt.icon} {opt.label}
                     </button>
                   ))}
                </div>
              </div>

              {/* Table Preview */}
              <div className="card overflow-hidden">
                <div className="max-h-[400px] overflow-y-auto slim-scrollbar">
                  <table className="w-full text-left">
                    <thead className="sticky top-0 bg-white z-10 shadow-sm">
                      <tr className="bg-gray-50 text-[10px] font-semibold tracking-wide text-gray-400">
                        <th className="px-4 py-3">Produto</th>
                        <th className="px-4 py-3">Código Barras</th>
                        <th className="px-4 py-3">Preço (Custo/Venda)</th>
                        <th className="px-4 py-3">Qtd</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {preview.map((p, idx) => (
                        <tr key={idx} className="hover:bg-gray-50 text-xs">
                          <td className="px-4 py-3 font-bold text-gray-800">{p.name || <span className="text-red-500 italic">Sem nome</span>}</td>
                          <td className="px-4 py-3 text-gray-500 font-mono italic">{p.barcode || '-'}</td>
                          <td className="px-4 py-3">
                             <div className="flex flex-col">
                               <span className="text-gray-400">C: {formatCurrency(p.costPrice)}</span>
                               <span className="font-bold text-gray-900">V: {formatCurrency(p.salePrice)}</span>
                             </div>
                          </td>
                          <td className="px-4 py-3 font-black text-gray-700">{p.quantity} <span className="text-[10px] font-normal text-gray-400">{p.unit}</span></td>
                          <td className="px-4 py-3">
                            <span className={cn("inline-flex items-center gap-1 font-black uppercase text-[10px]", p.importStatusColor)}>
                               {p.importStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4">
                <button onClick={() => setStep(2)} className="btn-secondary">Voltar</button>
                <div className="flex gap-3">
                  <button onClick={onClose} className="btn-secondary">Cancelar</button>
                  <button 
                    onClick={executeImport} 
                    disabled={loading || counts.ready + (duplicateAction !== 'ignore' ? counts.duplicate : 0) === 0}
                    className="btn-primary min-w-48 shadow-xl shadow-brand-200"
                  >
                    {loading ? 'Importando...' : 'Confirmar Importação'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function PricePreview({ plan, back, apply }: { plan: PricePlan; back: () => void; apply: () => void }) {
  const [issuesOnly, setIssuesOnly] = useState(false);
  const lines = issuesOnly ? plan.lines.filter(line => line.issue) : plan.lines;
  const page = useTablePage(lines.length, String(issuesOnly));
  const notes = useTablePage(plan.notes.length, 'notes');
  return (
    <div className="space-y-4 text-sm">
      <h4 className="font-bold text-lg">Reajuste de preços · {plan.changed} produtos com novo preço</h4>
      <label className="flex gap-2 items-center">
        <input type="checkbox" checked={issuesOnly} onChange={e => setIssuesOnly(e.target.checked)} />
        Mostrar apenas linhas ignoradas ({plan.ignored})
      </label>
      <div className="card overflow-hidden">
        <TablePagination {...page} />
        <div className="max-h-60 overflow-auto divide-y divide-gray-100">
          {lines.slice(page.start, page.end).map(({ product, label, next, issue }, i) => (
            <div key={i} className="flex justify-between gap-3 px-4 py-2">
              <span>{label}{product && <small className="block text-gray-500">{product.name} · {product.barcode || product.externalCode} · {product.saleUnit}</small>}</span>
              <span className={issue ? 'text-orange-700' : 'font-semibold'}>
                {issue || (product && (product.salePrice === next ? 'Sem alteração' : formatCurrency(product.salePrice) + ' → ' + formatCurrency(next)))}
              </span>
            </div>
          ))}
        </div>
      </div>
      {plan.includeCredit ? <>
        <h4 className="font-bold">Prazo · {plan.noteCount} notas a recalcular · {plan.notes.length - plan.noteCount} ignoradas</h4>
        <p>Variação do saldo a receber de {formatCurrency(plan.difference)}. A confirmação altera as notas originais e os saldos dos clientes.</p>
        <TablePagination {...notes} />
        <div className="max-h-48 overflow-auto divide-y divide-gray-100">
          {plan.notes.slice(notes.start, notes.end).map(({sale, before, after, issue}) => (
            <div key={sale.id} className="flex justify-between gap-3 py-2">
              <span>{sale.customerName || sale.customerId} · {new Date(sale.date).toLocaleDateString('pt-BR')} · #{sale.id.slice(-6)}</span>
              <strong className={issue ? 'text-orange-700' : ''}>{issue || formatCurrency(before) + ' → ' + formatCurrency(after)}</strong>
            </div>
          ))}
        </div>
      </> : <p>As notas a prazo serão mantidas.</p>}
      <div className="flex justify-between gap-3">
        <button className="btn-secondary" onClick={back}>Voltar</button>
        <button className="btn-primary" disabled={!plan.changed && !plan.noteCount} onClick={apply}>
          {plan.noteCount ? 'Confirmar reajuste e alterar notas a prazo' : 'Confirmar reajuste'}
        </button>
      </div>
    </div>
  );
}
