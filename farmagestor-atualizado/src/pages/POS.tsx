import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  ShoppingCart, 
  Trash2, 
  Plus, 
  Minus, 
  User, 
  CreditCard, 
  Wallet, 
  Banknote, 
  FileText,
  ArrowRight,
  ChevronRight,
  CheckCircle2,
  X,
  Maximize2,
  Minimize2,
  Clock,
  RotateCcw,
  AlertTriangle,
  Zap,
  Ticket
} from 'lucide-react';
import { cn, formatCurrency, numberToBRLCashDigits, parseBRLCashInput } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Product, Customer, PaymentMethod, SaleItem } from '../types';
import PixIcon from '../components/PixIcon';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';

export default function POS({ system }: { system: any }) {
  const { products, customers, recipes, addSale } = system;
  const pharmacyName = system.settings?.pharmacyName || 'FarmaGestor';
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Dinheiro');
  const [isFinishing, setIsFinishing] = useState(false);
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);
  const [lastSale, setLastSale] = useState<any>(null);
  
  // New PDV Features
  const [isCashierMode, setIsCashierMode] = useState(false);
  const [receivedAmount, setReceivedAmount] = useState<string>('');
  const [amountPaidNow, setAmountPaidNow] = useState<string>('');
  const [heldSales, setHeldSales] = useState<{ id: string, cart: SaleItem[], customerId: string, amountPaidNow: string, timestamp: number }[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus search input
  useEffect(() => {
    if (!isFinishing) {
      searchInputRef.current?.focus();
    }
  }, [isFinishing, cart.length]);

  // Hotkeys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F2: Focus Search
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // F4: Finish Sale
      if (e.key === 'F4') {
        e.preventDefault();
        handleFinishSale();
      }
      // F6: Apply Discount
      if (e.key === 'F6') {
        e.preventDefault();
        const discInput = document.getElementById('discount-input');
        discInput?.focus();
      }
      // ESC: Close/Cancel
      if (e.key === 'Escape') {
        if (searchTerm) {
          setSearchTerm('');
          searchInputRef.current?.focus();
        } else if (isFinishing) {
          setIsFinishing(false);
        } else if (cart.length > 0) {
          clearCart();
        }
      }
      // Qty control (+ / -)
      if (e.key === '+' && cart.length > 0) {
        e.preventDefault();
        updateQuantity(cart[cart.length - 1].productId, 1);
      }
      if (e.key === '-' && cart.length > 0) {
        e.preventDefault();
        updateQuantity(cart[cart.length - 1].productId, -1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, isFinishing, searchTerm, paymentMethod, discount, selectedCustomerId, receivedAmount, amountPaidNow]);

  const getTotalStock = (p: Product) => (p.batches || []).reduce((acc, b) => acc + b.quantity, 0);

  const filteredProducts = products.filter((p: Product) => 
    (p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.barcode.includes(searchTerm))
  ).slice(0, 5);

  const addToCart = (product: Product) => {
    const totalStock = getTotalStock(product);
    
    // Status check
    const isExpired = product.batches?.some(b => new Date(b.expirationDate) < new Date());
    if (isExpired) {
      alert('PRODUTO VENCIDO! Verifique o lote no estoque.');
      return;
    }

    if (totalStock <= 0) {
      alert('PRODUTO SEM ESTOQUE!');
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      
      // Get current cost price from batches (FIFO - first active batch)
      const activeBatches = (product.batches || []).filter(b => b.quantity > 0 && b.status !== 'vencido');
      const currentCostPrice = activeBatches.length > 0 ? activeBatches[0].costPrice : 0;

      if (existing) {
        if (existing.quantity >= totalStock) {
          alert('Limite de estoque atingido!');
          return prev;
        }
        return prev.map(item => 
          item.productId === product.id 
            ? { ...item, quantity: item.quantity + 1, totalPrice: (item.quantity + 1) * item.unitPrice }
            : item
        );
      }
      return [...prev, {
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: product.salePrice,
        totalPrice: product.salePrice,
        costPrice: currentCostPrice
      }];
    });
    setSearchTerm('');
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.productId !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.productId === productId) {
        const product = products.find((p: any) => p.id === productId);
        const newQty = Math.max(1, item.quantity + delta);
        if (product && newQty > getTotalStock(product)) {
          alert('Estoque insuficiente!');
          return item;
        }
        return { ...item, quantity: newQty, totalPrice: newQty * item.unitPrice };
      }
      return item;
    }));
  };

  const clearCart = () => {
    if (cart.length > 0) {
      setCart([]);
      setDiscount(0);
      setReceivedAmount('');
      setAmountPaidNow('');
      setSelectedCustomerId('');
    }
  };

  const holdSale = () => {
    if (cart.length === 0) return;
    const newHeldSale = {
      id: Math.random().toString(36).substr(2, 9),
      cart,
      customerId: selectedCustomerId,
      amountPaidNow,
      timestamp: Date.now()
    };
    setHeldSales(prev => [newHeldSale, ...prev]);
    setCart([]);
    setDiscount(0);
    setSelectedCustomerId('');
    setReceivedAmount('');
    setAmountPaidNow('');
    alert('Venda em espera gravada.');
  };

  const resumeHeldSale = (held: any) => {
    if (cart.length > 0) {
      alert('Limpe o carrinho atual antes de retomar.');
      return;
    }
    setCart(held.cart);
    setSelectedCustomerId(held.customerId);
    setAmountPaidNow(held.amountPaidNow || '');
    setHeldSales(prev => prev.filter(s => s.id !== held.id));
  };

  const subtotal = cart.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const discountAmount = (subtotal * discount) / 100;
  
  // Card Fee Calculation
  let cardFeePercentage = 0;
  if (paymentMethod === 'Débito') cardFeePercentage = system.settings?.cardFees?.debit ?? 1.5;
  if (paymentMethod === 'Crédito') cardFeePercentage = system.settings?.cardFees?.credit ?? 3.5;
  
  const feeAmount = ((subtotal - discountAmount) * cardFeePercentage) / 100;
  const total = Math.max(0, subtotal - discountAmount + feeAmount);
  
  const totalItems = cart.reduce((acc, curr) => acc + curr.quantity, 0);

  const receivedAmountValue = paymentMethod === 'Dinheiro' && receivedAmount !== ''
    ? parseBRLCashInput(receivedAmount)
    : 0;

  const isCashInsufficient = paymentMethod === 'Dinheiro' && receivedAmount !== '' && receivedAmountValue < total;

  const changeValue = paymentMethod === 'Dinheiro' && receivedAmount !== '' 
    ? Math.max(0, receivedAmountValue - total) 
    : 0;
  const amountPaidNowValue = paymentMethod === 'Fiado' && amountPaidNow !== ''
    ? parseBRLCashInput(amountPaidNow)
    : 0;
  const isFiadoPaidAmountInvalid = paymentMethod === 'Fiado'
    && (!Number.isFinite(amountPaidNowValue) || amountPaidNowValue < 0 || amountPaidNowValue > total);
  const fiadoRemainingDebt = paymentMethod === 'Fiado'
    ? Math.max(0, total - (Number.isFinite(amountPaidNowValue) ? amountPaidNowValue : 0))
    : 0;

  const handleFinishSale = () => {
    if (cart.length === 0) return;
    
    if (paymentMethod === 'Fiado' && !selectedCustomerId) {
      alert('Selecione um cliente para vender fiado.');
      return;
    }

    if (paymentMethod === 'Fiado') {
      if (!Number.isFinite(amountPaidNowValue) || amountPaidNowValue < 0) {
        alert('O valor pago agora não pode ser menor que zero.');
        return;
      }
      if (amountPaidNowValue > total) {
        alert('O valor pago não pode ser maior que o total da venda.');
        return;
      }
    }

    if (isFiadoPaidAmountInvalid) {
      return;
    }

    if (paymentMethod === 'Farmácia Popular') {
      if (!selectedCustomerId) {
        alert('Selecione um cliente da Farmácia Popular.');
        return;
      }
      const customer = customers.find((c: any) => c.id === selectedCustomerId);
      if (!customer?.isFarmaciaPopular) {
        alert('Este cliente não está cadastrado na Farmácia Popular.');
        return;
      }

      // Ensure all items are FP products
      const nonFPItems = cart.filter(item => {
        const product = products.find((p: any) => p.id === item.productId);
        return !product?.isFarmaciaPopular;
      });

      if (nonFPItems.length > 0) {
        alert(`O produto "${nonFPItems[0].productName}" não está cadastrado no programa Farmácia Popular.`);
        return;
      }
    }

      if (paymentMethod === 'Dinheiro') {
        if (receivedAmount && receivedAmountValue < total) {
          alert('O valor recebido não pode ser menor que o total da venda.');
          return;
        }
      }

    const customer = (paymentMethod === 'Fiado' || paymentMethod === 'Farmácia Popular') 
      ? customers.find((c: any) => c.id === selectedCustomerId)
      : null;

    // Enrich items for Farmácia Popular
    const finalItems = cart.map(item => {
      const product = products.find((p: any) => p.id === item.productId);
      if (paymentMethod === 'Farmácia Popular' && product) {
        const fpPrice = product.fpGovernmentRepasse || item.unitPrice;
        const costPrice = item.costPrice || 0;
        const totalItemsCost = item.quantity * costPrice;
        const totalGovernmentRepasse = item.quantity * fpPrice;
        
        return {
          ...item,
          unitPrice: fpPrice, // Set the unit price as the repasse value for FP context
          totalPrice: totalGovernmentRepasse,
          farmaciaPopularPrice: fpPrice,
          governmentRepasseValue: fpPrice,
          totalCost: totalItemsCost,
          totalGovernmentRepasse,
          estimatedProfit: totalGovernmentRepasse - totalItemsCost
        };
      }
      return item;
    });

    // Recalculate totals if it was FP
    const finalSubtotal = paymentMethod === 'Farmácia Popular' 
      ? finalItems.reduce((acc, i) => acc + (i.totalPrice || 0), 0)
      : subtotal;
    const finalDiscountAmount = (finalSubtotal * discount) / 100;
    const finalFeeAmount = ((finalSubtotal - finalDiscountAmount) * cardFeePercentage) / 100;
    const finalTotal = Math.max(0, finalSubtotal - finalDiscountAmount + finalFeeAmount);
    const finalAmountPaidNow = paymentMethod === 'Fiado'
      ? Math.min(finalTotal, Math.max(0, amountPaidNowValue || 0))
      : 0;
    const finalRemainingDebt = paymentMethod === 'Fiado'
      ? Math.max(0, finalTotal - finalAmountPaidNow)
      : 0;
    const finalFiadoStatus = finalRemainingDebt === 0
      ? 'pago'
      : finalAmountPaidNow > 0
        ? 'pago_parcial'
        : 'pendente';
    
    const sale = addSale({
      customerId: (paymentMethod === 'Fiado' || paymentMethod === 'Farmácia Popular') ? selectedCustomerId : '',
      customerName: (paymentMethod === 'Fiado' || paymentMethod === 'Farmácia Popular') ? customer?.name : 'Consumidor Final',
      items: finalItems,
      subtotal: finalSubtotal,
      discount: finalDiscountAmount,
      fee: finalFeeAmount,
      total: finalTotal,
      paymentMethod,
      status: paymentMethod === 'Fiado' ? finalFiadoStatus : 'pago',
      farmaciaPopular: paymentMethod === 'Farmácia Popular' ? {
        clientId: customer?.id,
        clientName: customer?.name,
        clientCpf: customer?.cpf,
        status: 'pendente_vinculo_receita',
        governmentPaymentStatus: 'pendente'
      } : undefined,
      paidAmount: paymentMethod === 'Fiado' ? finalAmountPaidNow : finalTotal,
      remainingAmount: paymentMethod === 'Fiado' ? finalRemainingDebt : 0,
      amountPaidNow: paymentMethod === 'Fiado' ? finalAmountPaidNow : undefined,
      creditAmount: paymentMethod === 'Fiado' ? finalRemainingDebt : undefined,
      receivedAmount: paymentMethod === 'Dinheiro' && receivedAmount ? receivedAmountValue : paymentMethod === 'Fiado' ? finalAmountPaidNow : undefined,
      change: paymentMethod === 'Dinheiro' && receivedAmount ? changeValue : undefined
    });

    setLastSale(sale);
    setIsFinishing(true);
    setCart([]);
    setSelectedCustomerId('');
    setDiscount(0);
    setPaymentMethod('Dinheiro');
    setReceivedAmount('');
    setAmountPaidNow('');
  };

  // Handle Sidebar hiding for Cashier Mode
  useEffect(() => {
    const sidebar = document.querySelector('aside');
    if (sidebar) {
      if (isCashierMode) sidebar.style.display = 'none';
      else sidebar.style.display = 'flex';
    }
    return () => { if (sidebar) sidebar.style.display = 'flex'; };
  }, [isCashierMode]);

  if (isFinishing) {
    return (
      <div className="flex flex-col items-center justify-center p-4 md:p-12 text-center space-y-6 animate-in fade-in zoom-in duration-300">
        <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4 no-print">
          <CheckCircle2 size={48} />
        </div>
        <div className="space-y-2 no-print">
          <h2 className="text-3xl font-black text-gray-900">Venda Finalizada!</h2>
          <p className="text-gray-500">Comprovante gerado com sucesso para a venda <strong>#{lastSale.id}</strong></p>
        </div>
        
        <div className="card w-full max-w-sm p-8 bg-white border-dashed border-2 shadow-none font-mono text-xs">
          <div className="text-center border-b border-gray-200 pb-4 mb-4">
             <h3 className="text-lg font-black tracking-tight">{pharmacyName}</h3>
             <p className="text-[10px] text-gray-500 uppercase tracking-widest mt-1">Recibo de Venda #{lastSale.id}</p>
             <p className="text-[9px] text-gray-400 mt-0.5">{new Date().toLocaleString('pt-BR')}</p>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between font-bold border-b border-gray-100 pb-1">
              <span>ITEM</span>
              <span>VALOR</span>
            </div>
            {lastSale.items.map((item: any) => (
              <div key={item.productId} className="flex justify-between py-0.5">
                <span className="flex-1 text-left">{item.quantity}x {item.productName}</span>
                <span className="font-medium">{formatCurrency(item.totalPrice)}</span>
              </div>
            ))}
            
            <div className="pt-2 border-t border-gray-200 space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(lastSale.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Desconto</span>
                <span>-{formatCurrency(lastSale.discount)}</span>
              </div>
              {lastSale.fee > 0 && (
                <div className="flex justify-between text-orange-600">
                  <span>Taxa Cartão</span>
                  <span>+{formatCurrency(lastSale.fee)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-sm pt-1 border-t border-gray-100">
                <span>TOTAL</span>
                <span>{formatCurrency(lastSale.total)}</span>
              </div>
              
              {lastSale.receivedAmount !== undefined && (
                <div className="pt-2 border-t border-dotted border-gray-200 space-y-1">
                  <div className="flex justify-between">
                    <span>Recebido</span>
                    <span>{formatCurrency(lastSale.receivedAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Troco</span>
                    <span>{formatCurrency(lastSale.change || 0)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-dotted border-gray-300 text-center text-[10px] text-gray-500 uppercase">
               Pagamento: {lastSale.paymentMethod}<br/>
               Vendedor: {system.currentUser.name}
            </div>
            
            <div className="pt-4 text-center text-[9px] text-gray-400 italic">
               Obrigado pela preferência!
            </div>
          </div>
        </div>

        <div className="flex gap-4 no-print">
          <button onClick={() => setIsFinishing(false)} className="btn-primary min-w-40">
            Nova Venda
          </button>
          <button onClick={() => window.print()} className="btn-secondary">
            <FileText size={18} /> Imprimir Cupom
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex flex-col gap-3 animate-in fade-in duration-500 overflow-hidden bg-gray-50",
      isCashierMode ? "fixed inset-0 z-[999] p-4" : "h-[calc(100vh-10rem)]"
    )}>
      {/* PDV Header */}
      <div className="flex items-center justify-between no-print px-1 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-black tracking-tight text-gray-900 uppercase">Vendas</h2>
          {heldSales.length > 0 && (
            <div className="flex items-center gap-2 bg-orange-100 px-2 py-1 rounded-lg border border-orange-200">
               <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
               <span className="text-[8px] font-black text-orange-700 uppercase tracking-widest">
                 {heldSales.length} Espera
               </span>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setIsCashierMode(!isCashierMode)}
            className="flex items-center gap-2 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[9px] font-black uppercase tracking-widest hover:border-brand-500 hover:text-brand-600 transition-all shadow-sm"
          >
            {isCashierMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            {isCashierMode ? "Sair" : "Modo Caixa"}
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 flex-1 min-h-0 overflow-hidden">
        {/* Main Left: Search & Items */}
        <div className="lg:w-2/3 flex flex-col gap-3 min-h-0">
          {/* Search Area */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-2 no-print shrink-0">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={22} />
              <input 
                ref={searchInputRef}
                type="text" 
                placeholder="BUSCAR PRODUTO POR NOME OU CÓDIGO DE BARRAS (F2)..." 
                className="w-full pl-12 pr-4 py-5 bg-gray-50/50 border-2 border-transparent focus:border-green-500 rounded-xl outline-none text-base font-black placeholder:text-gray-300 transition-all uppercase shadow-inner"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredProducts.length === 1) {
                    addToCart(filteredProducts[0]);
                  }
                }}
              />
              
              {/* Search Results */}
              <AnimatePresence>
                {searchTerm && (
                  <motion.div 
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden"
                  >
                    {filteredProducts.length === 0 ? (
                      <div className="p-4 text-center">
                         <p className="font-black text-[9px] text-gray-400 uppercase tracking-widest">Nenhum produto localizado</p>
                      </div>
                    ) : (
                      <div className="p-1 space-y-1">
                        {filteredProducts.map((p: Product) => (
                          <button
                            key={p.id}
                            onClick={() => addToCart(p)}
                            className="w-full flex items-center justify-between p-2 hover:bg-brand-50 rounded-lg group transition-all"
                          >
                            <div className="text-left">
                              <p className="font-bold text-gray-900 group-hover:text-brand-700 text-xs uppercase">{p.name}</p>
                              <p className="text-[9px] font-mono text-gray-400">{p.barcode || 'S/ COD'}</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-black text-brand-600">{formatCurrency(p.salePrice)}</span>
                              <div className="p-1 bg-brand-500 text-white rounded">
                                 <Plus size={12} />
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Cart Section */}
          <div className="flex-1 flex flex-col min-h-0 bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
               <div className="flex items-center gap-2">
                  <ShoppingCart size={14} className="text-brand-600" />
                  <h3 className="font-black text-[10px] tracking-tight text-gray-400 leading-none uppercase">CARRINHO DE COMPRAS</h3>
                  <span className="bg-brand-50 text-brand-600 text-[9px] font-black px-1.5 py-0.5 rounded-full">{totalItems} UN</span>
               </div>
               
               <div className="flex gap-2">
                  {heldSales.length > 0 && (
                    <div className="flex gap-1">
                       {heldSales.map(held => (
                         <button 
                           key={held.id}
                           onClick={() => resumeHeldSale(held)}
                           className="flex items-center gap-1.5 px-2 py-1 bg-white border border-orange-100 text-orange-600 rounded-lg font-black text-[8px] hover:border-orange-500 transition-all"
                         >
                            <Clock size={8} /> {new Date(held.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                         </button>
                       ))}
                    </div>
                  )}
               </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-2 space-y-1 slim-scrollbar min-h-0">
               {cart.length === 0 ? (
                 <div className="h-full flex flex-col items-center justify-center text-gray-100 select-none opacity-50">
                    <ShoppingCart size={40} strokeWidth={1} />
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] mt-2">CARRINHO VAZIO</p>
                 </div>
               ) : (
                 cart.map((item, idx) => {
                   return (
                     <motion.div 
                       layout
                       initial={{ opacity: 0, y: 3 }}
                       animate={{ opacity: 1, y: 0 }}
                       key={item.productId} 
                       className="flex items-center gap-4 p-4 bg-white border-b border-gray-50 group hover:bg-gray-50/50 transition-all"
                     >
                       <span className="w-6 text-[11px] font-black text-gray-300">{(idx + 1).toString().padStart(2, '0')}</span>
                       
                       <div className="flex-1 min-w-0">
                          <h4 className="text-base font-black text-gray-900 leading-tight uppercase truncate">{item.productName}</h4>
                          <p className="text-xs font-bold text-gray-400 mt-0.5">
                             {formatCurrency(item.unitPrice)} cada
                          </p>
                       </div>
                       
                       <div className="flex items-center gap-8 shrink-0">
                          <div className="flex items-center gap-3">
                             <button 
                               onClick={() => updateQuantity(item.productId, -1)}
                               className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-lg text-gray-400 hover:text-brand-600 hover:bg-white border border-transparent hover:border-gray-200 transition-all"
                             >
                               <Minus size={14} />
                             </button>
                             <span className="w-6 text-center text-base font-black text-gray-900">{item.quantity}</span>
                             <button 
                               onClick={() => updateQuantity(item.productId, 1)}
                               className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-lg text-gray-400 hover:text-brand-600 hover:bg-white border border-transparent hover:border-gray-200 transition-all"
                             >
                               <Plus size={14} />
                             </button>
                          </div>
                          
                          <div className="w-24 text-right">
                             <p className="text-[17px] font-black text-gray-900">{formatCurrency(item.totalPrice)}</p>
                          </div>
                          
                          <button 
                            onClick={() => removeFromCart(item.productId)}
                            className="p-2 text-red-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Remover do carrinho"
                          >
                             <Trash2 size={18} />
                          </button>
                       </div>
                     </motion.div>
                   );
                 })
               )}
            </div>

            {/* Cart Footer */}
            <div className="px-4 py-3 border-t border-gray-50 flex items-center justify-end shrink-0 bg-gray-50/30">
               {cart.length > 0 && (
                 <button 
                   onClick={() => setIsConfirmClearOpen(true)}
                   className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white border border-red-200 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-sm active:scale-95"
                 >
                   <RotateCcw size={14} /> Limpar Carrinho
                 </button>
               )}
            </div>

            {/* PDV Footer Shortcuts */}
            <div className="px-4 py-4 bg-gray-900/95 backdrop-blur flex items-center justify-center gap-8 no-print shrink-0 rounded-b-xl border-t border-white/5">
               <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-gray-800 text-white border border-white/10 rounded font-black text-[10px] min-w-[28px] text-center shadow-sm">F2</span>
                  <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">BUSCAR</span>
               </div>
               <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-gray-800 text-white border border-white/10 rounded font-black text-[10px] min-w-[28px] text-center shadow-sm">F4</span>
                  <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">FINALIZAR</span>
               </div>
               <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-gray-800 text-white border border-white/10 rounded font-black text-[10px] min-w-[28px] text-center shadow-sm">F6</span>
                  <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">DESCONTO</span>
               </div>
               <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-gray-800 text-white border border-white/10 rounded font-black text-[10px] min-w-[28px] text-center shadow-sm">ESC</span>
                  <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">CANCELAR</span>
               </div>
            </div>
          </div>
        </div>

        {/* Checkout Sidebar (Right) */}
        <div className="lg:w-1/3 flex flex-col gap-3 no-print min-w-0 shrink-0 h-full">
          <div className="bg-white shadow-sm rounded-xl flex flex-col border border-gray-100 overflow-hidden h-full">
             <div className="px-5 py-4 border-b border-gray-100 shrink-0 bg-white flex items-center justify-between">
                <h3 className="font-black text-sm text-gray-400 uppercase tracking-tight">RESUMO E PAGAMENTO</h3>
                <button 
                  onClick={holdSale}
                  className="p-1 px-2 text-gray-400 hover:text-orange-500 transition-all text-[8px] font-black uppercase flex items-center gap-1 border border-transparent hover:border-orange-100 rounded"
                >
                  <Clock size={10} /> Aguardar
                </button>
             </div>
             
             <div className="p-3 flex-1 flex flex-col gap-3 overflow-y-auto slim-scrollbar min-h-0">
                {/* Payment Selection */}
                <div className="space-y-2">
                   <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest">FORMA DE PAGAMENTO</label>
                   <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: 'Dinheiro' as PaymentMethod, icon: Banknote },
                        { id: 'Pix' as PaymentMethod, icon: PixIcon },
                        { id: 'Fiado' as PaymentMethod, icon: Wallet },
                        { id: 'Débito' as PaymentMethod, icon: CreditCard },
                        { id: 'Crédito' as PaymentMethod, icon: CreditCard },
                        { id: 'Farmácia Popular' as PaymentMethod, icon: FarmaciaPopularIcon },
                      ].map((method) => {
                        const isSelected = paymentMethod === method.id;
                        return (
                          <button
                            key={method.id}
                            onClick={() => {
                              setPaymentMethod(method.id as PaymentMethod);
                              if (method.id !== 'Fiado') setAmountPaidNow('');
                              if (method.id !== 'Dinheiro') setReceivedAmount('');
                            }}
                            className={cn(
                              "flex flex-col items-center justify-center h-[78px] rounded-xl border transition-all gap-2 p-3",
                              isSelected 
                                ? "bg-green-50 border-green-500 text-green-700 font-bold shadow-sm" 
                                : "bg-white border-gray-100 text-gray-600 hover:border-gray-200 shadow-sm"
                            )}
                          >
                             <method.icon size={26} className={isSelected ? "text-green-600" : "text-gray-500"} />
                             <span className="text-[12px] font-black uppercase tracking-tight leading-tight text-center line-clamp-2">{method.id}</span>
                          </button>
                        );
                      })}
                   </div>
                </div>

                {/* Conditional Fields */}
                <AnimatePresence mode="wait" initial={false}>
                  {paymentMethod === 'Dinheiro' && (
                    <motion.div 
                      key="cash-details"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3 p-3 bg-gray-50/50 rounded-2xl border border-gray-100 overflow-hidden shrink-0"
                    >
                       <div className="flex items-center justify-between">
                          <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-none">PAGAMENTO EM DINHEIRO</p>
                          {receivedAmount !== '' && (
                            <button 
                              onClick={() => setReceivedAmount('')}
                              className="text-[9px] font-black text-red-500 uppercase hover:underline"
                            >
                              Limpar
                            </button>
                          )}
                       </div>

                       <div className="space-y-3">
                          <div>
                             <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-gray-300 text-base">R$</span>
                                <MoneyInput
                                  value={receivedAmount}
                                  onValueChange={(digits) => setReceivedAmount(digits)}
                                  wrapperClassName="relative"
                                  symbolClassName="left-4 font-black text-gray-300 text-base"
                                  className={cn(
                                    "w-full pl-10 pr-4 py-2.5 bg-white border-2 rounded-xl text-xl font-black outline-none transition-all text-right tabular-nums",
                                    isCashInsufficient ? "border-red-200 focus:border-red-500 text-red-600" : "border-gray-100 focus:border-green-500 text-gray-900"
                                  )}
                                  placeholder="0,00"
                                />
                             </div>
                          </div>

                          <div className="grid grid-cols-4 gap-2">
                             {[10, 20, 50, 100].map(val => (
                               <button 
                                 key={val}
                              onClick={() => setReceivedAmount(numberToBRLCashDigits(val))}
                                 className={cn(
                                   "py-2 rounded-lg text-[10px] font-black uppercase border transition-all",
                                   receivedAmount === val.toString()
                                     ? "bg-green-50 border-green-500 text-green-600"
                                     : "bg-white border-gray-200 text-gray-500 hover:border-gray-300"
                                 )}
                               >
                                 R$ {val}
                               </button>
                             ))}
                          </div>

                          {receivedAmount !== '' && (
                            <div className="pt-2 border-t border-gray-100 mt-2">
                               {isCashInsufficient ? (
                                 <div className="flex items-center gap-2 text-red-500 bg-red-50 p-2 rounded-lg border border-red-100 animate-pulse">
                                    <AlertTriangle size={14} />
                                    <span className="text-[10px] font-black uppercase">Valor insuficiente</span>
                                 </div>
                               ) : (
                                 <div className="flex justify-between items-center bg-green-50/50 p-2.5 rounded-xl border border-green-100 animate-in slide-in-from-top-1 duration-300">
                                    <span className="text-[10px] font-black text-green-700 uppercase tracking-widest">TROCO</span>
                                    <span className="text-xl font-black text-green-600 tabular-nums">{formatCurrency(changeValue)}</span>
                                 </div>
                               )}
                            </div>
                          )}
                       </div>
                    </motion.div>
                  )}

                  {(paymentMethod === 'Fiado' || paymentMethod === 'Farmácia Popular') && (
                    <motion.div 
                      key="customer-details"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className={cn(
                        "space-y-3 p-3 rounded-lg border overflow-hidden shrink-0",
                        paymentMethod === 'Fiado' ? "bg-orange-50 border-orange-100" : "bg-red-50 border-red-100"
                      )}
                    >
                       <div className="space-y-1.5">
                         <label className={cn(
                           "text-[8px] font-black uppercase tracking-widest flex items-center gap-1",
                           paymentMethod === 'Fiado' ? "text-orange-600" : "text-red-600"
                         )}>
                            {paymentMethod === 'Fiado' ? <User size={10} /> : <FarmaciaPopularIcon size={10} />} SELECIONE O CLIENTE
                         </label>
                         <select 
                           className="w-full p-1.5 bg-white border border-gray-100 rounded text-[10px] font-black text-gray-700 outline-none uppercase"
                           value={selectedCustomerId}
                           onChange={(e) => {
                             setSelectedCustomerId(e.target.value);
                           }}
                         >
                           <option value="">-- SELECIONE --</option>
                           {customers
                             .filter((c: any) => paymentMethod === 'Farmácia Popular' ? c.isFarmaciaPopular : c.status === 'ativo')
                             .map((c: any) => (
                               <option key={c.id} value={c.id}>{c.name} {paymentMethod === 'Farmácia Popular' ? `(${c.cpf})` : ''}</option>
                             ))}
                         </select>
                       </div>

                       {paymentMethod === 'Fiado' && (
                         <div className="space-y-2">
                           <div className="space-y-1.5">
                             <label className="text-[8px] font-black uppercase tracking-widest text-orange-600">
                               Valor pago agora
                             </label>
                             <div className="relative">
                               <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black text-gray-300 text-xs">R$</span>
                               <MoneyInput
                                 value={amountPaidNow}
                                 onValueChange={(digits) => setAmountPaidNow(digits)}
                                 wrapperClassName="relative"
                                 symbolClassName="left-3 font-black text-gray-300 text-xs"
                                 className={cn(
                                   "w-full pl-9 pr-3 py-2 bg-white border rounded text-sm font-black outline-none transition-all text-right tabular-nums",
                                   isFiadoPaidAmountInvalid
                                     ? "border-red-300 focus:border-red-500 text-red-600"
                                     : "border-gray-100 focus:border-orange-400 text-gray-900"
                                 )}
                                 placeholder="0,00"
                               />
                             </div>
                             {isFiadoPaidAmountInvalid && (
                               <p className="text-[10px] font-bold text-red-500">
                                 {amountPaidNowValue < 0
                                   ? 'O valor pago agora não pode ser menor que zero.'
                                   : 'O valor pago não pode ser maior que o total da venda.'}
                               </p>
                             )}
                           </div>

                           <div className="space-y-1.5 rounded-lg border border-orange-100 bg-white/70 p-2 text-[10px] font-black uppercase tracking-widest">
                             <div className="flex justify-between text-gray-400">
                               <span>Total da venda</span>
                               <span>{formatCurrency(total)}</span>
                             </div>
                             <div className="flex justify-between text-gray-500">
                               <span>Valor pago agora</span>
                               <span>{formatCurrency(Number.isFinite(amountPaidNowValue) ? Math.max(0, amountPaidNowValue) : 0)}</span>
                             </div>
                             <div className="flex justify-between text-orange-600">
                               <span>Valor fiado</span>
                               <span>{formatCurrency(fiadoRemainingDebt)}</span>
                             </div>
                           </div>
                         </div>
                       )}

                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Totals Section */}
                <div className="mt-auto space-y-3 pt-3 border-t border-gray-100 shrink-0">
                   <div className="flex justify-between text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                      <span>Subtotal</span>
                      <span className="text-sm">{formatCurrency(subtotal)}</span>
                   </div>
                   <div className="flex justify-between items-center">
                      <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Desconto (%)</span>
                      <div className="flex items-center gap-1.5 bg-gray-50 px-3 py-1 rounded-lg border border-gray-100">
                        <input 
                          id="discount-input"
                          type="number" 
                          min="0"
                          max="100"
                          className="w-12 bg-transparent text-right font-black text-sm text-gray-900 outline-none"
                          value={discount}
                          onChange={(e) => setDiscount(Number(e.target.value))}
                        />
                        <span className="text-[11px] font-black text-gray-400">%</span>
                      </div>
                   </div>
                   {feeAmount > 0 && (
                     <div className="flex justify-between text-[11px] font-bold text-orange-400 uppercase tracking-widest italic">
                        <span>Taxa ({cardFeePercentage.toString().replace('.', ',')}%)</span>
                        <span className="text-sm">+{formatCurrency(feeAmount)}</span>
                     </div>
                   )}
                   
                   <div className="flex items-center justify-between pt-4 pb-1">
                      <span className="text-lg font-black text-gray-900 uppercase">TOTAL</span>
                      <span className="text-4xl font-black text-green-600 tracking-tighter tabular-nums leading-none">
                        {formatCurrency(total)}
                      </span>
                   </div>

                   <button 
                     onClick={handleFinishSale}
                     disabled={cart.length === 0 || isCashInsufficient || isFiadoPaidAmountInvalid}
                     className={cn(
                       "w-full py-4 rounded-2xl text-base font-black uppercase tracking-widest flex items-center justify-center gap-3 transition-all shadow-lg active:scale-[0.98]",
                       (cart.length > 0 && !isCashInsufficient && !isFiadoPaidAmountInvalid)
                         ? "bg-green-600 text-white hover:bg-green-700 shadow-green-200" 
                         : "bg-gray-100 text-gray-300 cursor-not-allowed shadow-none"
                     )}
                   >
                     Finalizar Venda (F4) <ArrowRight size={22} />
                   </button>
                </div>
             </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Clearing Cart */}
      <AnimatePresence>
        {isConfirmClearOpen && (
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsConfirmClearOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden p-8 text-center"
            >
              <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
                <AlertTriangle size={40} className="stroke-[3]" />
              </div>
              <h3 className="text-2xl font-black text-gray-900 tracking-tight mb-2 uppercase tracking-widest">Limpar Carrinho?</h3>
              <p className="text-sm text-gray-500 font-bold uppercase tracking-widest leading-relaxed mb-8">
                Você tem certeza que deseja remover todos os itens do carrinho? Esta ação não pode ser desfeita.
              </p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => {
                    clearCart();
                    setIsConfirmClearOpen(false);
                  }}
                  className="w-full py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-red-200 hover:bg-red-700 transition-all flex items-center justify-center gap-2"
                >
                  <RotateCcw size={20} /> Sim, Limpar Tudo
                </button>
                <button 
                  onClick={() => setIsConfirmClearOpen(false)}
                  className="w-full py-4 bg-gray-100 text-gray-400 rounded-2xl font-black uppercase tracking-widest hover:bg-gray-200 hover:text-gray-600 transition-all text-sm"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
