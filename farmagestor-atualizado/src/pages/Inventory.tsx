import React, { useState } from 'react';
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
import { Product, ProductBatch, InvoiceImport, InvoiceImportItem } from '../types';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';

export default function Inventory({ system }: { system: any }) {
  const { products, addProduct, updateProduct, deleteProduct, addBatch, updateBatch, deleteBatch, addStockEntry, currentUser, addInventoryMovement, invoices, addInvoice, deleteInvoice } = system;
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStock, setFilterStock] = useState<'Todos' | 'Baixo' | 'Vencido' | 'Proximo' | 'Sem Estoque'>('Todos');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isStockEntryModalOpen, setIsStockEntryModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'products' | 'invoices'>('products');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingBatch, setEditingBatch] = useState<ProductBatch | null>(null);
  const [showProductDetailsId, setShowProductDetailsId] = useState<string | null>(null);
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [modalSaleType, setModalSaleType] = useState<'normal' | 'fractioned'>('normal');
  const [costPriceDigits, setCostPriceDigits] = useState('');
  const [salePriceDigits, setSalePriceDigits] = useState('');
  const [salePriceManuallyEdited, setSalePriceManuallyEdited] = useState(false);

  React.useEffect(() => {
    if (editingProduct) {
      setModalSaleType(editingProduct.saleType || 'normal');
    } else {
      setModalSaleType('normal');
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

  const handleStockEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockEntryData.productId) return;
    
    addStockEntry({
      ...stockEntryData,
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
  };

  const getProductById = (id: string) => products.find((p: Product) => p.id === id);

  const getTotalStock = (p: Product) => {
    return (p.batches || []).reduce((acc, b) => {
      const qty = b.availableQuantity !== undefined ? b.availableQuantity : b.quantity;
      return acc + (b.status !== 'vencido' ? qty : 0);
    }, 0);
  };

  const getNearestExpiry = (p: Product) => {
    const activeBatches = (p.batches || []).filter(b => b.quantity > 0 && b.status !== 'vencido');
    if (activeBatches.length === 0) return null;
    return activeBatches.sort((a, b) => new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime())[0].expirationDate;
  };

  const getProductStatus = (p: Product) => {
    const total = getTotalStock(p);
    const nearest = getNearestExpiry(p);
    const hasExpired = (p.batches || []).some(b => b.status === 'vencido' || new Date(b.expirationDate) < new Date());
    
    if (total === 0) return { label: 'Sem Estoque', color: 'bg-red-100 text-red-700', icon: <X size={12} /> };
    if (hasExpired) return { label: 'Vencido', color: 'bg-red-600 text-white', icon: <AlertTriangle size={12} /> };
    if (total <= p.minStock) return { label: 'Estoque Baixo', color: 'bg-orange-100 text-orange-700', icon: <TrendingUp className="rotate-180" size={12} /> };
    
    if (nearest) {
      const daysToExpiry = Math.ceil((new Date(nearest).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      if (daysToExpiry <= 30) return { label: 'Vence em Breve', color: 'bg-yellow-100 text-yellow-700', icon: <Clock size={12} /> };
    }
    
    return { label: 'Normal', color: 'bg-green-100 text-green-700', icon: <CheckCircle2 size={12} /> };
  };

  const filteredProducts = products.filter((p: Product) => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         p.barcode.includes(searchTerm);
    
    const total = getTotalStock(p);
    const nearest = getNearestExpiry(p);
    const hasExpired = (p.batches || []).some(b => b.status === 'vencido' || new Date(b.expirationDate) < new Date());
    
    let matchesStock = true;
    if (filterStock === 'Baixo') matchesStock = total <= p.minStock && total > 0;
    if (filterStock === 'Vencido') matchesStock = hasExpired;
    if (filterStock === 'Proximo') {
      if (!nearest) matchesStock = false;
      else {
        const days = Math.ceil((new Date(nearest).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        matchesStock = days <= 90;
      }
    }
    if (filterStock === 'Sem Estoque') matchesStock = total === 0;

    return matchesSearch && matchesStock;
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(formData.entries());
    
    const saleType = data.saleType as 'normal' | 'fractioned';

    const productData: any = {
      name: data.name,
      barcode: data.barcode || '',
      manufacturer: data.manufacturer || '',
      defaultSupplier: data.defaultSupplier || '',
      costPrice: Number(data.costPrice) || 0,
      precoCusto: Number(data.costPrice) || 0,
      salePrice: Number(data.salePrice) || 0,
      minStock: Number(data.minStock) || 10,
      status: 'ativo' as const,
      isFarmaciaPopular: data.isFarmaciaPopular === 'on',
      fpGovernmentRepasse: Number(data.fpGovernmentRepasse) || 0,
      fpReference: data.fpReference || '',
      saleType: saleType,
      purchaseUnit: saleType === 'normal' ? data.unitNormal : data.purchaseUnit,
      saleUnit: saleType === 'normal' ? data.unitNormal : data.saleUnit,
      conversionFactor: saleType === 'normal' ? 1 : Number(data.conversionFactor),
      batches: editingProduct ? (editingProduct.batches || []) : []
    };

    if (editingProduct) {
      updateProduct({ ...productData, id: editingProduct.id });
      setIsModalOpen(false);
      setEditingProduct(null);
    } else {
      const newProduct = addProduct(productData);
      setCreatedProductId(newProduct.id);
      setIsModalOpen(false);
    }
  };

  const handleBatchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedProductId) return;

    const formData = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(formData.entries());

    const batchData = {
      batchNumber: data.batchNumber,
      quantity: Number(data.quantity),
      entryDate: data.entryDate,
      expirationDate: data.expirationDate,
      costPrice: Number(data.costPrice),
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
            <FileText size={18} /> Importar NF-e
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
            onClick={() => { 
                setStockEntryData(prev => ({ ...prev, productId: '' }));
                setIsStockEntryModalOpen(true); 
            }}
            className="flex items-center gap-2 px-4 py-2 bg-white border-2 border-brand-200 text-brand-700 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-brand-50 transition-all shadow-sm"
          >
            <Plus size={18} /> Adicionar Estoque
          </button>
          <button 
            onClick={() => { setEditingProduct(null); setIsModalOpen(true); }}
            className="btn-primary shadow-lg shadow-brand-200"
          >
            <Plus size={18} /> Novo Produto
          </button>
        </div>
      </div>

      {activeTab === 'products' ? (
      <>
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
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Total Produtos</p>
            <h4 className="text-xl font-black">{products.length}</h4>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Itens Críticos</p>
            <h4 className="text-xl font-black text-red-600">
              {products.filter((p: any) => {
                const total = getTotalStock(p);
                return total <= p.minStock || (p.batches || []).some((b: any) => b.status === 'vencido');
              }).length}
            </h4>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 bg-orange-50 text-orange-600 rounded-xl">
            <Calendar size={24} />
          </div>
          <div>
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Vencendo Logo</p>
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
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Valor total</p>
            <h4 className="text-xl font-black text-green-600">
              {formatCurrency(products.reduce((acc: number, p: any) => acc + (getTotalStock(p) * p.salePrice), 0))}
            </h4>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-gray-500 text-[10px] font-black uppercase tracking-widest">
                <th className="px-6 py-4">Produto & Info</th>
                <th className="px-6 py-4">Preço (Venda)</th>
                <th className="px-6 py-4">Estoque Total</th>
                <th className="px-6 py-4">Lotes</th>
                <th className="px-6 py-4">Validade Prevista</th>
                <th className="px-6 py-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredProducts.map((product: Product) => {
                const totalStock = getTotalStock(product);
                const status = getProductStatus(product);
                const nearestExpiry = getNearestExpiry(product);
                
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
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{product.saleUnit || 'Unidade'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className={cn(
                          "text-lg font-black",
                          totalStock <= product.minStock ? "text-red-600" : "text-gray-900"
                        )}>
                          {totalStock} <span className="text-xs font-normal text-gray-400 uppercase tracking-widest">{product.saleUnit || 'un'}</span>
                        </span>
                        <div className="flex items-center gap-1 mt-1">
                          <span className={cn(
                            "px-2 py-0.5 rounded text-[8px] font-black uppercase",
                            product.saleType === 'fractioned' ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                          )}>
                            {product.saleType === 'fractioned' ? 'Fracionado' : 'Normal'}
                          </span>
                          {totalStock <= product.minStock && totalStock > 0 && (
                            <span className="text-[9px] text-red-500 font-bold uppercase tracking-widest">Baixo</span>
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
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={() => setShowProductDetailsId(product.id)}
                          className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg transition-all"
                          title="Ver Lotes"
                        >
                          <BarChart2 size={18} />
                        </button>
                        <button 
                          onClick={() => { 
                            setStockEntryData(prev => ({ ...prev, productId: product.id }));
                            setIsStockEntryModalOpen(true); 
                          }}
                          className="p-2 hover:bg-green-50 text-green-600 rounded-lg transition-all"
                          title="Adicionar Lote"
                        >
                          <Plus size={18} />
                        </button>
                        <button 
                          onClick={() => { setEditingProduct(product); setIsModalOpen(true); }}
                          className="p-2 hover:bg-gray-100 text-gray-400 hover:text-gray-600 rounded-lg transition-all"
                          title="Editar Produto"
                        >
                          <Edit2 size={16} />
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
                          className="p-2 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg transition-all"
                          title="Excluir"
                        >
                          <Trash2 size={16} />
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
              <tr className="bg-gray-50/50 text-gray-400 text-[9px] font-black uppercase tracking-widest border-b border-gray-100">
                <th className="px-6 py-3">Data & Hora</th>
                <th className="px-6 py-3">Produto</th>
                <th className="px-6 py-3">Tipo</th>
                <th className="px-6 py-3 text-right">Qtd</th>
                <th className="px-6 py-3">Lote</th>
                <th className="px-6 py-3">Usuário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {system.inventoryMovements?.slice(0, 10).map((m: any) => (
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
                      m.type === 'Entrada' ? "bg-green-100 text-green-700" : 
                      m.type === 'Saída' ? "bg-blue-100 text-blue-700" : "bg-orange-100 text-orange-700"
                    )}>
                      {m.type}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-black">
                    <span className={m.type === 'Entrada' ? "text-green-600" : "text-gray-900"}>
                      {m.type === 'Entrada' ? '+' : '-'}{m.quantity}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-400 font-mono">
                    {m.batchNumber || '-'}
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
                    <h3 className="text-xl font-black text-gray-900 tracking-tight">{selectedProduct.name}</h3>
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
                         <span className={cn("font-bold text-gray-900", getTotalStock(selectedProduct) <= selectedProduct.minStock ? "text-red-500" : "")}>
                           {getTotalStock(selectedProduct)} <span className="text-[10px] uppercase">{selectedProduct.saleUnit || 'un'}</span>
                         </span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-gray-500">Tipo Venda</span>
                         <span className="font-bold text-gray-700 uppercase text-[10px]">{selectedProduct.saleType === 'fractioned' ? 'Fracionado' : 'Normal'}</span>
                       </div>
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
                    <span className="text-xs font-black uppercase tracking-widest">Adicionar Novo Lote</span>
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
                        <tr className="bg-gray-50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                          <th className="px-4 py-3">Lote</th>
                          <th className="px-4 py-3">Qtd</th>
                          <th className="px-4 py-3">Validade</th>
                          <th className="px-4 py-3">Custo Unit.</th>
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
                                 {batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity} <span className="text-[10px] font-normal text-gray-400 uppercase">{selectedProduct.saleUnit || 'un'}</span>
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
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <h3 className="text-xl font-black text-gray-900 tracking-tight uppercase tracking-widest">{editingProduct ? 'Editar Produto' : 'Novo Produto'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleSubmit} className="p-8 space-y-6 max-h-[80vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Nome do Produto</label>
                    <input name="name" defaultValue={editingProduct?.name} required className="input-field" placeholder="Ex: Amoxicilina 500mg" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Código de Barras</label>
                    <input name="barcode" defaultValue={editingProduct?.barcode} className="input-field" placeholder="EAN-13 (Opcional)" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Preço de Custo</label>
                    <MoneyInput
                      name="costPrice"
                      value={costPriceDigits}
                      onValueChange={handleCostPriceChange}
                      className="input-field pl-10"
                      placeholder="0,00"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Preço de Venda</label>
                    <MoneyInput
                      name="salePrice"
                      value={salePriceDigits}
                      onValueChange={handleSalePriceChange}
                      className="input-field pl-10"
                      placeholder="0,00"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Fabricante</label>
                    <input name="manufacturer" defaultValue={editingProduct?.manufacturer} className="input-field" placeholder="Ex: Medley" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Estoque Mínimo</label>
                    <input type="number" name="minStock" defaultValue={editingProduct?.minStock ?? 10} className="input-field" min={0} />
                  </div>
                  
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none block mb-2">Tipo de Venda</label>
                    <div className="flex gap-4 p-1 bg-gray-100 rounded-2xl">
                      <button
                        type="button"
                        onClick={() => setModalSaleType('normal')}
                        className={cn(
                          "flex-1 flex flex-col items-center py-4 rounded-xl transition-all border-2",
                          modalSaleType === 'normal' ? "bg-white border-brand-500 text-brand-600 shadow-md" : "border-transparent text-gray-400 hover:text-gray-600"
                        )}
                      >
                        <span className="text-sm font-black uppercase tracking-widest">Produto Normal</span>
                        <span className="text-[9px] font-medium opacity-60">Ex: Compra frasco, vende frasco</span>
                        <input type="hidden" name="saleType" value={modalSaleType} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalSaleType('fractioned')}
                        className={cn(
                          "flex-1 flex flex-col items-center py-4 rounded-xl transition-all border-2",
                          modalSaleType === 'fractioned' ? "bg-white border-brand-500 text-brand-600 shadow-md" : "border-transparent text-gray-400 hover:text-gray-600"
                        )}
                      >
                        <span className="text-sm font-black uppercase tracking-widest">Fracionado / Cartelado</span>
                        <span className="text-[9px] font-medium opacity-60">Ex: Compra caixa, vende cartela</span>
                      </button>
                    </div>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {modalSaleType === 'normal' ? (
                    <motion.div 
                      key="normal"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="p-6 bg-blue-50/50 border-2 border-blue-100 rounded-[2rem] space-y-4"
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                          <Package size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-blue-700 uppercase tracking-widest leading-none">Unidade de Venda / Estoque</h4>
                          <p className="text-[10px] text-blue-500 font-medium">Use quando você compra e vende na mesma unidade.</p>
                        </div>
                      </div>
                      
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Unidade</label>
                        <select 
                          name="unitNormal" 
                          defaultValue={editingProduct?.saleUnit || 'Unidade'} 
                          className="input-field"
                        >
                          <option value="Unidade">Unidade</option>
                          <option value="Frasco">Frasco</option>
                          <option value="Bisnaga">Bisnaga</option>
                          <option value="Caixa">Caixa</option>
                          <option value="Pacote">Pacote</option>
                          <option value="Cartela">Cartela</option>
                          <option value="Ampola">Ampola</option>
                          <option value="Cápsula">Cápsula</option>
                          <option value="Comprimido">Comprimido</option>
                          <option value="Outro">Outro</option>
                        </select>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="fractioned"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="p-6 bg-purple-50/50 border-2 border-purple-100 rounded-[2rem] space-y-4"
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-purple-100 text-purple-600 rounded-xl">
                          <TrendingUp size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-purple-700 uppercase tracking-widest leading-none">Configuração de Fracionamento</h4>
                          <p className="text-[10px] text-purple-500 font-medium">Use quando você compra em uma unidade maior e vende em outra menor.</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Compra em:</label>
                          <select 
                            name="purchaseUnit" 
                            defaultValue={editingProduct?.purchaseUnit || 'Caixa'} 
                            className="input-field"
                          >
                            <option value="Caixa">Caixa</option>
                            <option value="Pacote">Pacote</option>
                            <option value="Pote">Pote</option>
                            <option value="Display">Display</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Vende em:</label>
                          <select 
                            name="saleUnit" 
                            defaultValue={editingProduct?.saleUnit || 'Cartela'} 
                            className="input-field"
                          >
                            <option value="Cartela">Cartela</option>
                            <option value="Unidade">Unidade</option>
                            <option value="Comprimido">Comprimido</option>
                            <option value="Cápsula">Cápsula</option>
                            <option value="Sache">Sache</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">QUANTIDADE</label>
                          <input 
                            type="number" 
                            name="conversionFactor" 
                            min="1" 
                            defaultValue={editingProduct?.conversionFactor || 10} 
                            className="input-field" 
                          />
                        </div>
                      </div>
                      
                      <div className="p-3 bg-white/50 rounded-xl text-center">
                         <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Resumo automático:</p>
                         <p className="text-sm font-black text-purple-600 uppercase tracking-tighter">1 Unidade de Compra = X Unidades de Venda</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="p-4 bg-brand-50/50 rounded-2xl border border-brand-100 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Plus size={16} className="text-brand-600" />
                      <div>
                        <p className="text-[10px] font-black text-gray-900 uppercase tracking-widest">Farmácia Popular</p>
                        <p className="text-[9px] text-gray-500 uppercase tracking-widest font-medium">Programa do Governo</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        name="isFarmaciaPopular" 
                        defaultChecked={editingProduct?.isFarmaciaPopular} 
                        className="sr-only peer" 
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-brand-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
                    </label>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">Valor Repasse Governo</label>
                      <MoneyInput
                        name="fpGovernmentRepasse"
                        defaultValue={editingProduct?.fpGovernmentRepasse}
                        className="input-field pl-8 text-sm"
                        symbolClassName="text-[10px] text-gray-400 font-bold"
                        placeholder="0,00"
                      />
                    </div>
                  </div>
                </div>


                <div className="flex gap-3 justify-end pt-4 border-t border-gray-50">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary">Cancelar</button>
                  <button type="submit" className="btn-primary min-w-32 shadow-lg shadow-brand-200">
                    {editingProduct ? 'Salvar Alterações' : 'Cadastrar Produto'}
                  </button>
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
                <h3 className="text-lg font-black text-gray-900 tracking-tight uppercase tracking-widest">{editingBatch ? 'Editar Lote' : 'Novo Lote'}</h3>
                <button onClick={() => setIsBatchModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleBatchSubmit} className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Número do Lote</label>
                    <input name="batchNumber" defaultValue={editingBatch?.batchNumber} required className="input-field" placeholder="Ex: LOT2024" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Quantidade</label>
                    <input type="number" name="quantity" defaultValue={editingBatch?.quantity} required className="input-field" />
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
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Validade</label>
                    <input type="date" name="expirationDate" defaultValue={editingBatch?.expirationDate} required className="input-field text-red-600 font-bold" />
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
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsStockEntryModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-3">
                   <div className="p-2 bg-green-100 text-green-600 rounded-xl">
                      <Plus size={20} />
                   </div>
                   <h3 className="text-xl font-black text-gray-900 tracking-tight uppercase tracking-widest">Adicionar Estoque / Novo Lote</h3>
                </div>
                <button onClick={() => setIsStockEntryModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleStockEntrySubmit} className="p-8 space-y-6 max-h-[85vh] overflow-y-auto slim-scrollbar">
                {/* Product Selection */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Selecionar Produto</label>
                  <select 
                    required
                    className="input-field py-3"
                    value={stockEntryData.productId}
                    onChange={(e) => setStockEntryData(prev => ({ ...prev, productId: e.target.value }))}
                  >
                    <option value="">Buscar produto pelo nome...</option>
                    {products.map((p: Product) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.barcode})</option>
                    ))}
                  </select>
                </div>

                {selectedProductForEntry && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6 pt-4 border-t border-gray-100"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Batch Info */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Número do Lote</label>
                        <input 
                          required
                          className="input-field"
                          placeholder="Ex: ABC123"
                          value={stockEntryData.batchNumber}
                          onChange={(e) => setStockEntryData(prev => ({ ...prev, batchNumber: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Fornecedor</label>
                        <input 
                          required
                          className="input-field"
                          placeholder="Nome do fornecedor"
                          value={stockEntryData.supplier}
                          onChange={(e) => setStockEntryData(prev => ({ ...prev, supplier: e.target.value }))}
                        />
                      </div>

                      {/* Quantities & Conversion */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                          {selectedProductForEntry.saleType === 'normal' ? 'Quantidade' : `Qtd em ${selectedProductForEntry.purchaseUnit}`}
                        </label>
                        <div className="flex gap-2">
                          <input 
                            type="number"
                            required
                            min="1"
                            className="input-field flex-1 text-xl font-black"
                            value={stockEntryData.quantity}
                            onChange={(e) => setStockEntryData(prev => ({ ...prev, quantity: Number(e.target.value) }))}
                          />
                          <div className="p-3 bg-gray-100 rounded-2xl flex items-center justify-center font-bold text-gray-500 text-xs uppercase min-w-24">
                            {selectedProductForEntry.purchaseUnit}
                          </div>
                        </div>
                      </div>

                      <div className="p-4 bg-green-50 rounded-2xl flex flex-col justify-center border border-green-100">
                         <span className="text-[10px] font-black text-green-400 uppercase tracking-widest leading-none mb-1">Estoque Final em {selectedProductForEntry.saleUnit}</span>
                         <span className="text-2xl font-black text-green-600">
                            {stockEntryData.quantity * (selectedProductForEntry.conversionFactor || 1)} <span className="text-xs font-normal opacity-70 uppercase">{selectedProductForEntry.saleUnit}</span>
                         </span>
                      </div>

                      {/* Dates */}
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Data de Validade</label>
                        <input 
                          type="date"
                          required
                          className="input-field border-red-100 focus:border-red-500 text-red-600 font-bold"
                          value={stockEntryData.expirationDate}
                          onChange={(e) => setStockEntryData(prev => ({ ...prev, expirationDate: e.target.value }))}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Custo Total da Compra (Lote)</label>
                        <MoneyInput
                          required
                          defaultValue={stockEntryData.totalCost}
                          className="input-field pl-10 text-xl font-bold"
                          onValueChange={(_, value) => setStockEntryData(prev => ({ ...prev, totalCost: value }))}
                        />
                      </div>

                      <div className="md:col-span-2 p-4 bg-gray-50 rounded-2xl flex items-center justify-between border border-gray-100">
                         <div>
                           <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none block mb-1">Custo por {selectedProductForEntry.saleUnit}</span>
                           <span className="text-xl font-black text-gray-700">
                              {formatCurrency(stockEntryData.totalCost / (stockEntryData.quantity * (selectedProductForEntry.conversionFactor || 1)))} 
                           </span>
                         </div>
                         <div className="text-right">
                           <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none block mb-1">Data Entrada</span>
                           <span className="text-sm font-bold text-gray-600">{new Date(stockEntryData.entryDate).toLocaleDateString('pt-BR')}</span>
                         </div>
                      </div>

                      <div className="col-span-2 space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Observações</label>
                        <textarea 
                          className="input-field min-h-[80px]"
                          placeholder="Informações adicionais sobre este lote..."
                          value={stockEntryData.notes}
                          onChange={(e) => setStockEntryData(prev => ({ ...prev, notes: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div className="flex gap-3 justify-end pt-4 border-t border-gray-100">
                      <button type="button" onClick={() => setIsStockEntryModalOpen(false)} className="btn-secondary">Cancelar</button>
                      <button type="submit" className="btn-primary min-w-40 shadow-lg shadow-brand-200">
                        Finalizar Entrada
                      </button>
                    </div>
                  </motion.div>
                )}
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
              <h3 className="text-2xl font-black text-gray-900 tracking-tight mb-2 uppercase tracking-widest">Produto Criado!</h3>
              <p className="text-sm text-gray-500 font-bold uppercase tracking-widest leading-relaxed mb-8">
                O produto foi cadastrado com sucesso. <br/>Deseja adicionar o estoque inicial agora?
              </p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => {
                    setStockEntryData(prev => ({ ...prev, productId: createdProductId || '' }));
                    setCreatedProductId(null);
                    setIsStockEntryModalOpen(true);
                  }}
                  className="w-full py-4 bg-green-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-green-200 hover:bg-green-700 transition-all flex items-center justify-center gap-2"
                >
                  <Plus size={20} /> Adicionar Estoque Agora
                </button>
                <button 
                  onClick={() => setCreatedProductId(null)}
                  className="w-full py-4 bg-gray-100 text-gray-400 rounded-2xl font-black uppercase tracking-widest hover:bg-gray-200 hover:text-gray-600 transition-all"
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
          <ImportInvoiceModal 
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
            onConfirm={confirmConfig.onConfirm}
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
          <p className="text-sm text-gray-500 font-bold uppercase tracking-widest leading-relaxed">
            {message}
          </p>
        </div>
        <div className="flex border-t border-gray-100">
          <button 
            onClick={onCancel}
            className="flex-1 px-6 py-4 text-xs font-black uppercase tracking-widest text-gray-400 hover:bg-gray-50 transition-colors border-r border-gray-100"
          >
            Cancelar
          </button>
          <button 
            onClick={onConfirm}
            className="flex-1 px-6 py-4 text-xs font-black uppercase tracking-widest text-red-600 hover:bg-red-50 transition-colors"
          >
            Sim, Excluir
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function ImportInvoiceModal({ onClose, system }: { onClose: () => void, system: any }) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFile(file);
    setLoading(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const xmlString = evt.target?.result as string;
        const data = parseNFeXML(xmlString);
        
        // Check if invoice already imported
        const alreadyImported = system.invoices.find((inv: any) => inv.accessKey === data.accessKey);
        if (alreadyImported) {
          setError("Esta nota fiscal já foi importada anteriormente.");
          setLoading(false);
          return;
        }

        // Try to auto-link items
        const itemsWithLinks = data.items.map(item => {
          const existing = system.products.find((p: any) => 
            (item.barcode && p.barcode === item.barcode) || 
            p.name.toLowerCase() === item.description.toLowerCase()
          );
          return {
            ...item,
            linkedProductId: existing?.id,
            status: existing ? 'vinculado' : 'pendente'
          };
        });

        setInvoiceData({ ...data, items: itemsWithLinks });
        setStep(2);
      } catch (err) {
        console.error(err);
        setError("Erro ao ler o arquivo XML. Verifique se é uma NF-e válida.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleUpdateItem = (itemId: string, updates: any) => {
    setInvoiceData((prev: any) => ({
      ...prev,
      items: prev.items.map((item: any) => {
        if (item.id === itemId) {
          const updated = { ...item, ...updates };
          // Recalculate final stock if necessary
          if ('quantity' in updates || 'conversionFactor' in updates || 'entryType' in updates) {
            const factor = updated.entryType === 'normal' ? 1 : updated.conversionFactor;
            updated.finalStockQuantity = updated.quantity * factor;
          }
          return updated;
        }
        return item;
      })
    }));
  };

  const executeImport = () => {
    setLoading(true);
    
    try {
      invoiceData.items.forEach((item: any) => {
        if (item.status === 'ignorado') return;

        let productId = item.linkedProductId;
        
        // If not linked, create new product
        if (!productId) {
          const newProduct = system.addProduct({
            name: item.description,
            barcode: item.barcode,
            salePrice: item.unitValue * 1.5, // Default mockup margin
            minStock: 10,
            status: 'ativo',
            batches: [],
            unit: item.entryType === 'normal' ? item.unit : item.saleUnit
          });
          productId = newProduct.id;
        }

        // Add Stock Entry
        system.addStockEntry({
          productId,
          productName: item.description,
          batchNumber: item.batchNumber || `NF${invoiceData.number}-${item.invoiceProductCode}`,
          quantity: item.quantity,
          unitPurchase: item.purchaseUnit || item.unit,
          unitSale: item.entryType === 'normal' ? (item.purchaseUnit || item.unit) : item.saleUnit,
          conversionFactor: item.entryType === 'normal' ? 1 : item.conversionFactor,
          expirationDate: item.expirationDate || '',
          entryDate: new Date().toISOString().split('T')[0],
          supplier: invoiceData.supplierName,
          costPrice: item.totalValue,
          notes: `Importação NF-e ${invoiceData.number} - Chave: ${invoiceData.accessKey}`
        });
      });

      // Save Invoice to history
      system.addInvoice({
        id: Math.random().toString(36).substr(2, 9),
        accessKey: invoiceData.accessKey,
        number: invoiceData.number,
        series: invoiceData.series,
        issueDate: invoiceData.issueDate,
        supplierName: invoiceData.supplierName,
        supplierCNPJ: invoiceData.supplierCNPJ,
        totalValue: invoiceData.totalValue,
        importedAt: new Date().toISOString(),
        status: 'importada',
        items: invoiceData.items,
        responsible: system.currentUser.name
      });

      alert("Importação da NF-e concluída com sucesso!");
      onClose();
    } catch (err) {
      console.error(err);
      alert("Erro ao realizar importação. Tente novamente.");
    } finally {
      setLoading(false);
    }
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
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-blue-50/30">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                <FileText size={20} />
             </div>
             <div>
                <h3 className="text-xl font-black text-gray-900 tracking-tight uppercase tracking-widest leading-none">Importar Nota Fiscal</h3>
                {invoiceData && (
                  <p className="text-[10px] font-bold text-blue-500 uppercase tracking-widest mt-1">
                    Nota: {invoiceData.number} | Fornecedor: {invoiceData.supplierName}
                  </p>
                )}
             </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 slim-scrollbar">
          {error && (
            <div className="mb-6 p-4 bg-red-50 border-2 border-red-100 rounded-2xl flex items-center gap-3 text-red-700">
              <AlertCircle size={20} />
              <p className="text-sm font-bold">{error}</p>
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-gray-200 rounded-[2rem] bg-gray-50/50">
              <div className="p-6 bg-white rounded-full shadow-sm mb-4">
                <FileText size={48} className="text-blue-500" />
              </div>
              <h4 className="text-lg font-black text-gray-900 mb-2">NF-e (XML)</h4>
              <p className="text-sm text-gray-500 mb-8 text-center max-w-sm uppercase tracking-widest font-bold">
                Selecione o arquivo XML da Nota Fiscal de Compra
              </p>
              <input 
                type="file" 
                accept=".xml" 
                onChange={handleFileSelect}
                className="hidden" 
                id="invoice-upload" 
              />
              <label 
                htmlFor="invoice-upload" 
                className="btn-primary px-10 py-4 cursor-pointer flex items-center gap-2 border-none bg-blue-600 hover:bg-blue-700"
              >
                {loading ? 'Processando XML...' : <><Upload size={18} /> Selecionar Arquivo XML</>}
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              {/* Invoice Summary */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl">
                   <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Número / Série</span>
                   <p className="text-lg font-black text-gray-700">{invoiceData.number} / {invoiceData.series}</p>
                </div>
                <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl">
                   <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Data Emissão</span>
                   <p className="text-lg font-black text-gray-700">{new Date(invoiceData.issueDate).toLocaleDateString()}</p>
                </div>
                <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl col-span-1 md:col-span-2">
                   <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Chave de Acesso</span>
                   <p className="text-xs font-mono text-gray-500 break-all">{invoiceData.accessKey}</p>
                </div>
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl col-span-1 md:col-span-4">
                   <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Fornecedor</span>
                   <div className="flex justify-between items-center">
                      <p className="text-lg font-black text-blue-700">{invoiceData.supplierName}</p>
                      <p className="text-sm font-bold text-blue-600 bg-blue-100/50 px-3 py-1 rounded-full">{invoiceData.supplierCNPJ}</p>
                   </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-4">
                 <h4 className="text-xs font-black text-gray-900 uppercase tracking-[0.2em]">Itens da Nota Fiscal</h4>
                 <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                       <table className="w-full text-left">
                          <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-widest text-gray-400">
                             <tr>
                                <th className="px-4 py-3">Produto NF-e</th>
                                <th className="px-4 py-3">Qtd / Valor</th>
                                <th className="px-4 py-3">Vínculo Sistema</th>
                                <th className="px-4 py-3">Configuração Entrada</th>
                                <th className="px-4 py-3">Lote / Validade</th>
                                <th className="px-4 py-3">Ação</th>
                             </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                             {invoiceData.items.map((item: any) => (
                                <tr key={item.id} className={cn("text-xs transition-colors", item.status === 'ignorado' ? "bg-gray-50/50 opacity-60" : "hover:bg-blue-50/10")}>
                                   <td className="px-4 py-4 max-w-xs">
                                      <div className="flex flex-col">
                                         <span className="font-bold text-gray-900 uppercase leading-tight">{item.description}</span>
                                         <span className="text-[10px] text-gray-400 mt-1 font-mono">Cód: {item.invoiceProductCode} | EAN: {item.barcode || '-'}</span>
                                      </div>
                                   </td>
                                   <td className="px-4 py-4">
                                      <div className="flex flex-col">
                                         <span className="font-black text-gray-700">{item.quantity} {item.unit}</span>
                                         <span className="text-[10px] text-gray-400">Un: {formatCurrency(item.unitValue)}</span>
                                         <span className="text-[10px] font-bold text-brand-600">Total: {formatCurrency(item.totalValue)}</span>
                                      </div>
                                   </td>
                                   <td className="px-4 py-4 min-w-[200px]">
                                      <select 
                                        className="input-field text-[10px] font-bold py-1 h-auto"
                                        value={item.linkedProductId || 'new'}
                                        onChange={(e) => handleUpdateItem(item.id, { linkedProductId: e.target.value === 'new' ? undefined : e.target.value, status: e.target.value === 'new' ? 'pendente' : 'vinculado' })}
                                      >
                                        <option value="new">+ Cadastrar Novo Produto</option>
                                        {system.products.map((p: any) => (
                                          <option key={p.id} value={p.id}>{p.name}</option>
                                        ))}
                                      </select>
                                      {!item.linkedProductId && (
                                        <div className="mt-1 flex items-center gap-1 text-[9px] text-orange-500 font-bold uppercase">
                                          <AlertTriangle size={10} /> Novo Produto
                                        </div>
                                      )}
                                   </td>
                                   <td className="px-4 py-4 min-w-[180px]">
                                      <div className="space-y-2">
                                         <div className="flex bg-gray-100 p-0.5 rounded-lg">
                                            <button 
                                              onClick={() => handleUpdateItem(item.id, { entryType: 'normal' })}
                                              className={cn("flex-1 py-1 rounded-md text-[9px] font-black uppercase transition-all", item.entryType === 'normal' ? "bg-white shadow-sm text-blue-600" : "text-gray-400")}
                                            >Normal</button>
                                            <button 
                                              onClick={() => handleUpdateItem(item.id, { entryType: 'fractioned' })}
                                              className={cn("flex-1 py-1 rounded-md text-[9px] font-black uppercase transition-all", item.entryType === 'fractioned' ? "bg-white shadow-sm text-blue-600" : "text-gray-400")}
                                            >Cartel.</button>
                                         </div>
                                         {item.entryType === 'fractioned' && (
                                           <div className="grid grid-cols-2 gap-1 mt-1">
                                              <input 
                                                className="input-field py-1 px-2 text-[10px] h-auto" 
                                                placeholder="Un. Venda" 
                                                value={item.saleUnit}
                                                onChange={(e) => handleUpdateItem(item.id, { saleUnit: e.target.value })}
                                              />
                                              <input 
                                                type="number"
                                                className="input-field py-1 px-2 text-[10px] h-auto" 
                                                placeholder="Fator" 
                                                value={item.conversionFactor}
                                                onChange={(e) => handleUpdateItem(item.id, { conversionFactor: Number(e.target.value) })}
                                              />
                                           </div>
                                         )}
                                         <div className="flex justify-between items-center">
                                            <span className="text-[9px] text-gray-400 font-black uppercase">Estoque Final:</span>
                                            <span className="text-[10px] font-black text-green-600">{item.finalStockQuantity} {item.entryType === 'normal' ? item.unit : item.saleUnit}</span>
                                         </div>
                                      </div>
                                   </td>
                                   <td className="px-4 py-4 space-y-1">
                                      <input 
                                        className="input-field py-1 px-2 text-[10px] h-auto" 
                                        placeholder="Lote" 
                                        value={item.batchNumber}
                                        onChange={(e) => handleUpdateItem(item.id, { batchNumber: e.target.value })}
                                      />
                                      <input 
                                        type="date"
                                        className="input-field py-1 px-2 text-[10px] h-auto" 
                                        value={item.expirationDate}
                                        onChange={(e) => handleUpdateItem(item.id, { expirationDate: e.target.value })}
                                      />
                                   </td>
                                   <td className="px-4 py-4">
                                      <button 
                                        onClick={() => handleUpdateItem(item.id, { status: item.status === 'ignorado' ? 'pendente' : 'ignorado' })}
                                        className={cn("p-2 rounded-xl transition-colors", item.status === 'ignorado' ? "bg-green-100 text-green-600 hover:bg-green-200" : "bg-red-50 text-red-500 hover:bg-red-100")}
                                      >
                                         {item.status === 'ignorado' ? <CheckCircle2 size={16} /> : <Trash2 size={16} />}
                                      </button>
                                   </td>
                                </tr>
                             ))}
                          </tbody>
                       </table>
                    </div>
                 </div>
              </div>

              <div className="flex justify-between pt-6 border-t border-gray-100">
                <button onClick={() => setStep(1)} className="btn-secondary">Voltar</button>
                <div className="flex gap-4">
                   <button onClick={onClose} className="btn-secondary">Cancelar</button>
                   <button 
                    onClick={executeImport} 
                    className="btn-primary bg-blue-600 border-none shadow-xl shadow-blue-100 px-12"
                    disabled={loading}
                  >
                    {loading ? 'Importando Itens...' : 'Confirmar Importação de Estoque'}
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

function parseNFeXML(xmlString: string) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, "text/xml");

  const getTagValue = (tagName: string, parent: Element | Document = xmlDoc) => {
    return parent.getElementsByTagName(tagName)[0]?.textContent || "";
  };

  const infNFe = xmlDoc.getElementsByTagName("infNFe")[0];
  const ide = xmlDoc.getElementsByTagName("ide")[0];
  const emit = xmlDoc.getElementsByTagName("emit")[0];
  const total = xmlDoc.getElementsByTagName("total")[0];

  const accessKey = getTagValue("chNFe") || infNFe?.getAttribute("Id")?.replace("NFe", "") || "";
  const number = getTagValue("nNF", ide);
  const series = getTagValue("serie", ide);
  const issueDate = getTagValue("dhEmi", ide) || getTagValue("dEmi", ide);
  const supplierName = getTagValue("xNome", emit);
  const supplierCNPJ = getTagValue("CNPJ", emit);
  const totalValue = parseFloat(getTagValue("vNF", total?.getElementsByTagName("ICMSTot")[0]) || getTagValue("vNF", total));

  const itemElements = xmlDoc.getElementsByTagName("det");
  const items = Array.from(itemElements).map((el) => {
    const prod = el.getElementsByTagName("prod")[0];
    const qCom = parseFloat(getTagValue("qCom", prod));
    const uCom = getTagValue("uCom", prod);
    
    return {
      id: Math.random().toString(36).substr(2, 9),
      invoiceProductCode: getTagValue("cProd", prod),
      barcode: getTagValue("cEAN", prod),
      description: getTagValue("xProd", prod),
      ncm: getTagValue("NCM", prod),
      cfop: getTagValue("CFOP", prod),
      unit: uCom,
      quantity: qCom,
      unitValue: parseFloat(getTagValue("vUnCom", prod)),
      totalValue: parseFloat(getTagValue("vProd", prod)),
      linkedProductId: undefined,
      entryType: 'normal' as const,
      purchaseUnit: uCom,
      saleUnit: uCom,
      conversionFactor: 1,
      finalStockQuantity: qCom,
      batchNumber: "",
      expirationDate: "",
      status: 'pendente' as const
    };
  });

  return {
    accessKey,
    number,
    series,
    issueDate,
    supplierName,
    supplierCNPJ,
    totalValue,
    items
  };
}

function InvoicesList({ invoices, onDelete }: { invoices: InvoiceImport[], onDelete: (id: string) => void }) {
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceImport | null>(null);

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-widest text-gray-400">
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
                      <button 
                        onClick={() => onDelete(inv.id)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        title="Excluir do Histórico"
                      >
                        <Trash2 size={18} />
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
                    <h3 className="text-xl font-black text-gray-900 tracking-tight uppercase tracking-widest leading-none">Detalhes da Nota Fiscal</h3>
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
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Data Emissão</span>
                            <p className="font-bold text-gray-700">{new Date(selectedInvoice.issueDate).toLocaleDateString()}</p>
                         </div>
                         <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Valor Total</span>
                            <p className="font-black text-blue-600 italic tracking-tighter text-lg">{formatCurrency(selectedInvoice.totalValue)}</p>
                         </div>
                      </div>
                   </div>
                </div>

                <div className="space-y-4">
                   <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b pb-2">Itens Importados</h4>
                   <div className="card overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-widest text-gray-400">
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
                                <span className="font-black text-gray-700">{item.quantity} {item.unit}</span>
                                {item.entryType === 'fractioned' && (
                                  <p className="text-[9px] text-blue-500 font-black uppercase mt-0.5">Final: {item.finalStockQuantity} {item.saleUnit}</p>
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
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws);
      
      setImportData(data);
      
      // Auto-mapping
      const autoMapping: any = {};
      if (data.length > 0) {
        const firstRow = data[0] as any;
        const keys = Object.keys(firstRow);
        
        columns.forEach(col => {
          const match = keys.find(k => 
            k.toLowerCase() === col.key.toLowerCase() || 
            col.synonyms.some(s => s.toLowerCase() === k.toLowerCase())
          );
          if (match) autoMapping[col.key] = match;
        });
      }
      setMapping(autoMapping);
      setStep(2);
      setLoading(false);
    };
    reader.readAsBinaryString(file);
  };

  const generatePreview = () => {
    const products = importData.map((row: any) => {
      const p: any = {
        name: row[mapping.name] || '',
        barcode: row[mapping.barcode] || '',
        costPrice: parseFloat(row[mapping.costPrice]) || 0,
        salePrice: parseFloat(row[mapping.salePrice]) || 0,
        quantity: parseFloat(row[mapping.quantity]) || 0,
        unit: row[mapping.unit] || 'Unidade',
        active: row[mapping.active]?.toString().toLowerCase() !== 'false',
        externalCode: row[mapping.externalCode] || '',
      };

      // Status calc
      let status = 'Pronto para importar';
      let statusColor = 'text-green-600';

      if (!p.name) {
        status = 'Nome vazio';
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
    setLoading(true);
    let imported = 0;
    let ignored = 0;
    let updated = 0;

    preview.forEach(p => {
      if (!p.name) {
        ignored++;
        return;
      }

      const existing = system.products.find((existing: any) => 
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
        minStock: 10,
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
      
      const productId = Math.random().toString(36).substr(2, 9);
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

    alert(`Importação concluída!\n${imported} produtos novos, ${updated} atualizados, ${ignored} ignorados.`);
    setLoading(false);
    onClose();
  };

  const counts = {
    total: preview.length,
    ready: preview.filter(p => p.importStatus === 'Pronto para importar').length,
    duplicate: preview.filter(p => p.importStatus === 'Duplicado').length,
    error: preview.filter(p => p.importStatus === 'Nome vazio').length,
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
             <h3 className="text-xl font-black text-gray-900 tracking-tight uppercase tracking-widest">Importar Produtos</h3>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 slim-scrollbar">
          {step === 1 && (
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
              />
              <label 
                htmlFor="file-upload" 
                className="btn-primary px-8 py-3 cursor-pointer flex items-center gap-2"
              >
                {loading ? 'Processando...' : <><Upload size={18} /> Escolher Arquivo</>}
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-gray-900 uppercase tracking-widest text-xs">Mapeamento de Colunas</h4>
                <p className="text-xs text-gray-500 italic">Verifique se as colunas da planilha correspondem aos campos do sistema.</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {columns.map(col => (
                  <div key={col.key} className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between group hover:border-brand-200 transition-all">
                    <div>
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">
                        {col.label} {col.required && <span className="text-red-500">*</span>}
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

              <div className="flex justify-end pt-4">
                <button 
                  onClick={generatePreview}
                  disabled={!mapping.name}
                  className="btn-primary"
                >
                  Continuar para Prévia
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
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
                     { id: 'update', label: 'Atualizar Existente', icon: <CheckCircle2 size={14} /> },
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
                      <tr className="bg-gray-50 text-[10px] font-black uppercase tracking-widest text-gray-400">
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
