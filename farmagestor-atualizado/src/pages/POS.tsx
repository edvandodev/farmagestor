import { paymentLabel } from '../lib/paymentLabel';
import { createId } from '../lib/id';
import { saleReference } from '../lib/saleReference';
import receiptPharmacyLogo from '../assets/receipt-pharmacy-logo.svg';
import CreditSaleReceipt from '../components/CreditSaleReceipt';
import { ScanDebtStatementButton } from '../components/SignedDebtStatement';
import { pendingFiadoBalance } from '../lib/cashflow';
import { availableStock, isSellableBatch, minimumStock, money } from '../lib/stock';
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
  CheckCircle2,
  Maximize2,
  Minimize2,
  Clock,
  RotateCcw,
  AlertTriangle,
  Package,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn, formatCurrency, numberToBRLCashDigits, parseBRLCashInput } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Product, Customer, PaymentMethod, Sale, SaleItem } from '../types';
import PixIcon from '../components/PixIcon';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';
import SearchableCustomerSelect from '../components/SearchableCustomerSelect';
import { useFocusManagement } from '../hooks/useFocusManagement';
import { accountStorageKey } from '../lib/accountScope';

/* ─── tiny inline Toast ─────────────────────────────────────── */
type ToastType = 'success' | 'warning' | 'error' | 'info';
const TOAST_ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 size={16} />,
  warning: <AlertTriangle size={16} />,
  error: <AlertTriangle size={16} />,
  info: <Package size={16} />,
};

function playSaleConfirmation() {
  if (!window.AudioContext) return;

  try {
    const audio = new AudioContext();
    const start = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(659.25, start);
    tone.frequency.setValueAtTime(880, start + 0.075);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.045, start + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
    tone.connect(volume).connect(audio.destination);
    tone.onended = () => { void audio.close().catch(() => {}); };
    tone.start(start);
    tone.stop(start + 0.2);
    void audio.resume().catch(() => audio.close().catch(() => {}));
  } catch {
    // Audio is optional and must not interrupt checkout.
  }
}

export default function POS({ system }: { system: any }) {
  const { products, customers, addSale } = system;
  const cartKey = accountStorageKey(system.accountUid, 'pdv_cart');
  const customerKey = accountStorageKey(system.accountUid, 'pdv_customer');
  const heldSalesKey = accountStorageKey(system.accountUid, 'pdv_held');
  const pharmacyName = system.settings?.pharmacyName || 'FarmaGestor';

  /* ── State ─────────────────────────────────────────────────── */
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<SaleItem[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(cartKey) || '[]'); } catch { return []; }
  });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    () => sessionStorage.getItem(customerKey) || ''
  );
  const [discount, setDiscount] = useState<{ mode: 'percent' | 'amount'; value: string } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Dinheiro');
  const [isFinishing, setIsFinishing] = useState(false);
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);
  const finishingRef = useRef(false);
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [previousFiadoSales, setPreviousFiadoSales] = useState<Sale[]>([]);
  const [isCashierMode, setIsCashierMode] = useState(false);
  const [receivedAmount, setReceivedAmount] = useState('');
  const [amountPaidNow, setAmountPaidNow] = useState('');
  const [fiadoEntryMethod, setFiadoEntryMethod] = useState<NonNullable<Sale['fiadoEntryPaymentMethod']>>('Dinheiro');
  const [fpCustomerSupplement, setFpCustomerSupplement] = useState('0');
  const [fpSupplementPaymentMethod, setFpSupplementPaymentMethod] = useState<PaymentMethod | ''>('');
  const [heldSales, setHeldSales] = useState<
    { id: string; cart: SaleItem[]; customerId: string; amountPaidNow: string; fiadoEntryMethod?: Sale['fiadoEntryPaymentMethod']; timestamp: number }[]
  >(() => { try { return JSON.parse(sessionStorage.getItem(heldSalesKey) || '[]'); } catch { return []; } });
  const [showHeld, setShowHeld] = useState(false);
  /* NEW: inline qty edit */
  const [editingQty, setEditingQty] = useState<string | null>(null);
  const [editingQtyValue, setEditingQtyValue] = useState('');
  /* NEW: last added item flash */
  const [flashId, setFlashId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<{ type: ToastType; message: string } | null>(null);

  const notify = (message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  /* ── Persistence ───────────────────────────────────────────── */
  useEffect(() => { sessionStorage.setItem(cartKey, JSON.stringify(cart)); }, [cartKey, cart]);
  useEffect(() => { sessionStorage.setItem(customerKey, selectedCustomerId); }, [customerKey, selectedCustomerId]);

  useEffect(() => { sessionStorage.setItem(heldSalesKey, JSON.stringify(heldSales)); }, [heldSalesKey, heldSales]);

  /* ── Focus ─────────────────────────────────────────────────── */
  useFocusManagement(isFinishing);
  useFocusManagement(isConfirmClearOpen);
  useEffect(() => {
    if (!isFinishing) searchInputRef.current?.focus();
  }, [isFinishing, cart.length]);

  /* ── Hotkeys ───────────────────────────────────────────────── */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') { e.preventDefault(); searchInputRef.current?.focus(); }
      if (e.key === 'F4') { e.preventDefault(); handleFinishSale(); }
      if (e.key === 'F6') { e.preventDefault(); document.getElementById(discount?.mode === 'amount' ? 'discount-amount' : 'discount-percent')?.focus(); }
      if (e.key === 'Escape') {
        if (searchTerm) { setSearchTerm(''); searchInputRef.current?.focus(); }
        else if (isFinishing) setIsFinishing(false);
        else if (cart.length > 0) clearCart();
      }
      if (e.key === '+' && cart.length > 0 && !isFinishing && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) { e.preventDefault(); updateQuantity(cart[cart.length - 1].productId, 1); }
      if (e.key === '-' && cart.length > 0 && !isFinishing && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) { e.preventDefault(); updateQuantity(cart[cart.length - 1].productId, -1); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, isFinishing, searchTerm, paymentMethod, discount, selectedCustomerId, receivedAmount, amountPaidNow]);

  /* ── Helpers ───────────────────────────────────────────────── */
  const getBatchQty = (b: any) => Number(b.availableQuantity ?? b.quantity ?? 0);
  const getTotalStock = availableStock;

  const filteredProducts = useMemo(() => {
    const searchName = searchTerm.toLowerCase();
    const matches: Product[] = [];
    for (const product of products as Product[]) {
      if (product.active === false || product.status === 'inativo') continue;
      if (!product.name.toLowerCase().includes(searchName) && !String(product.barcode || '').includes(searchTerm)) continue;
      matches.push(product);
      if (matches.length === 6) break;
    }
    return matches;
  }, [products, searchTerm]);

  /* ── Cart ops ──────────────────────────────────────────────── */
  const addToCart = (product: Product) => {
    const totalStock = getTotalStock(product);
    if (totalStock <= 0) { notify('Produto sem estoque disponível.', 'warning'); return; }

    setFlashId(product.id);
    setTimeout(() => setFlashId(null), 800);

    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      const activeBatches = (product.batches || []).filter(b => isSellableBatch(b));
      const costPrice = activeBatches.length > 0 ? (activeBatches[0].unitCost ?? activeBatches[0].costPrice) : 0;

      if (existing) {
        if (existing.quantity >= totalStock) { notify('Limite de estoque atingido.', 'warning'); return prev; }
        return prev.map(i =>
          i.productId === product.id
            ? { ...i, quantity: i.quantity + 1, totalPrice: (i.quantity + 1) * i.unitPrice }
            : i
        );
      }
      return [...prev, {
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: product.salePrice,
        totalPrice: product.salePrice,
        costPrice,
      }];
    });
    setSearchTerm('');
  };

  const removeFromCart = (productId: string) =>
    setCart(prev => prev.filter(i => i.productId !== productId));

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.productId !== productId) return item;
      const product = products.find((p: any) => p.id === productId);
      const newQty = Math.max(1, item.quantity + delta);
      if (product && newQty > getTotalStock(product)) {
        notify('Estoque insuficiente.', 'warning'); return item;
      }
      return { ...item, quantity: newQty, totalPrice: newQty * item.unitPrice };
    }));
  };

  const setExactQuantity = (productId: string, qty: number) => {
    if (!Number.isFinite(qty) || qty <= 0) return;
    setCart(prev => prev.map(item => {
      if (item.productId !== productId) return item;
      const product = products.find((p: any) => p.id === productId);
      const safe = Math.max(1, Math.floor(qty));
      if (product && safe > getTotalStock(product)) {
        notify('Estoque insuficiente.', 'warning'); return item;
      }
      return { ...item, quantity: safe, totalPrice: safe * item.unitPrice };
    }));
  };

  const clearCart = () => {
    setCart([]); setDiscount(null); setReceivedAmount('');
    setAmountPaidNow(''); setSelectedCustomerId('');
    setFpCustomerSupplement('0'); setFpSupplementPaymentMethod('');
    sessionStorage.removeItem(cartKey); sessionStorage.removeItem(customerKey);
  };

  const holdSale = () => {
    if (cart.length === 0) return;
    setHeldSales(prev => [
      { id: createId('venda-pendente'), cart, customerId: selectedCustomerId, amountPaidNow, fiadoEntryMethod, timestamp: Date.now() },
      ...prev,
    ]);
    clearCart();
    notify('Venda colocada em espera.', 'success');
  };

  const resumeHeldSale = (held: any) => {
    if (cart.length > 0) { notify('Limpe o carrinho atual antes de retomar.', 'warning'); return; }
    setCart(held.cart);
    setSelectedCustomerId(held.customerId);
    setAmountPaidNow(held.amountPaidNow || '');
    setFiadoEntryMethod(held.fiadoEntryMethod ?? 'Dinheiro');
    setHeldSales(prev => prev.filter(s => s.id !== held.id));
    setShowHeld(false);
  };

  /* ── Totals ────────────────────────────────────────────────── */
  const subtotal = money(cart.reduce((a, c) => {
    const product = products.find((p: Product) => p.id === c.productId);
    const price = paymentMethod === 'Farmácia Popular' ? (product?.fpGovernmentRepasse ?? product?.farmaciaPopularData?.governmentRepasseValue ?? 0) : c.unitPrice;
    return a + money(c.quantity * price);
  }, 0));
  const getDiscountAmount = (base: number) => {
    if (!discount) return 0;
    if (discount.mode === 'amount') return Math.min(base, parseBRLCashInput(discount.value));
    return base * Number(discount.value) / 100;
  };

  const discountAmount = money(getDiscountAmount(subtotal));
  let cardFeePct = 0;
  if (paymentMethod === 'Débito') cardFeePct = system.settings?.cardFees?.debit ?? 1.5;
  if (paymentMethod === 'Crédito') cardFeePct = system.settings?.cardFees?.credit ?? 3.5;
  const feeAmount = money(((subtotal - discountAmount) * cardFeePct) / 100);
  const total = money(Math.max(0, subtotal - discountAmount + feeAmount));
  const totalItems = cart.reduce((a, c) => a + c.quantity, 0);

  const receivedAmountValue = paymentMethod === 'Dinheiro' && receivedAmount !== ''
    ? parseBRLCashInput(receivedAmount) : 0;
  const isCashInsufficient = paymentMethod === 'Dinheiro' && receivedAmount !== '' && receivedAmountValue < total;
  const changeValue = paymentMethod === 'Dinheiro' && receivedAmount !== ''
    ? Math.max(0, receivedAmountValue - total) : 0;
  const amountPaidNowValue = paymentMethod === 'Fiado' && amountPaidNow !== ''
    ? parseBRLCashInput(amountPaidNow) : 0;
  const fpCustomerSupplementValue = paymentMethod === 'Farmácia Popular'
    ? parseBRLCashInput(fpCustomerSupplement) : 0;
  const isFiadoInvalid = paymentMethod === 'Fiado' &&
    (!Number.isFinite(amountPaidNowValue) || amountPaidNowValue < 0 || amountPaidNowValue > total);
  const fiadoDebt = paymentMethod === 'Fiado'
    ? Math.max(0, total - (Number.isFinite(amountPaidNowValue) ? amountPaidNowValue : 0)) : 0;
  const displayedTotal = paymentMethod === 'Fiado' ? fiadoDebt : total;

  /* ── Finish Sale ───────────────────────────────────────────── */
  const handleFinishSale = () => {
    if (cart.length === 0 || finishingRef.current || isFinishing) return;
    if (paymentMethod === 'Fiado' && !selectedCustomerId) {
      notify('Selecione um cliente para vender a prazo.', 'warning'); return;
    }
    if (paymentMethod === 'Fiado' && isFiadoInvalid) return;
    if (paymentMethod === 'Farmácia Popular') {
      if (fpCustomerSupplementValue > 0 && !fpSupplementPaymentMethod) {
        notify('Informe a forma de pagamento do complemento do cliente.', 'warning'); return;
      }
      if (!selectedCustomerId) { notify('Selecione um cliente da Farmácia Popular.', 'warning'); return; }
      const customer = customers.find((c: any) => c.id === selectedCustomerId);
      if (!customer?.isFarmaciaPopular) { notify('Este cliente não está cadastrado na Farmácia Popular.', 'warning'); return; }
      const nonFP = cart.filter(item => !products.find((p: any) => p.id === item.productId)?.isFarmaciaPopular);
      if (nonFP.length > 0) {
        notify(`"${nonFP[0].productName}" não está no programa Farmácia Popular.`, 'warning'); return;
      }
    }
    if (paymentMethod === 'Dinheiro' && receivedAmount && receivedAmountValue < total) {
      notify('O valor recebido é menor que o total.', 'warning'); return;
    }

    const customer = customers.find((c: any) => c.id === selectedCustomerId);

    const finalItems = cart.map(item => {
      const product = products.find((p: any) => p.id === item.productId);
      if (paymentMethod === 'Farmácia Popular' && product) {
        const fpPrice = product.fpGovernmentRepasse ?? product.farmaciaPopularData?.governmentRepasseValue ?? 0;
        const totalCost = item.quantity * (item.costPrice || 0);
        const totalGov = item.quantity * fpPrice;
        return { ...item, unitPrice: fpPrice, totalPrice: totalGov, farmaciaPopularPrice: fpPrice,
          governmentRepasseValue: fpPrice, totalCost, totalGovernmentRepasse: totalGov,
          estimatedProfit: totalGov - totalCost };
      }
      return item;
    });

    const finalSubtotal = paymentMethod === 'Farmácia Popular'
      ? finalItems.reduce((a, i) => a + (i.totalPrice || 0), 0) : subtotal;
    const finalDiscount = money(getDiscountAmount(finalSubtotal));
    const finalFee = money(((finalSubtotal - finalDiscount) * cardFeePct) / 100);
    const finalTotal = money(Math.max(0, finalSubtotal - finalDiscount + finalFee));
    const finalPaidNow = paymentMethod === 'Fiado' ? Math.min(finalTotal, Math.max(0, amountPaidNowValue || 0)) : 0;
    const finalDebt = paymentMethod === 'Fiado' ? Math.max(0, finalTotal - finalPaidNow) : 0;
    const fiadoStatus = finalDebt === 0 ? 'pago' : finalPaidNow > 0 ? 'pago_parcial' : 'pendente';

    if (paymentMethod === 'Farmácia Popular' && finalItems.some(i => i.unitPrice <= 0)) { notify('Cadastre o valor de repasse de todos os produtos.', 'warning'); return; }
    finishingRef.current = true;
    try {
    const previousOpenSales = paymentMethod === 'Fiado' && selectedCustomerId
      ? (system.localStore.get('farmagestor_sales', system.sales) as Sale[])
        .filter(sale => sale.customerId === selectedCustomerId && pendingFiadoBalance(sale) > 0)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      : [];
    const sale = addSale({
      customerId: selectedCustomerId || '',
      customerName: customer?.name || 'Consumidor Final',
      items: finalItems, subtotal: finalSubtotal, discount: finalDiscount,
      fee: finalFee, total: finalTotal, paymentMethod,
      status: paymentMethod === 'Fiado' ? fiadoStatus : 'pago',
      farmaciaPopular: paymentMethod === 'Farmácia Popular' ? {
        clientId: customer?.id, clientName: customer?.name, clientCpf: customer?.cpf,
        status: 'pendente_vinculo_receita', governmentPaymentStatus: 'pendente',
        customerSupplement: fpCustomerSupplementValue,
        customerSupplementPaymentMethod: fpCustomerSupplementValue > 0 ? fpSupplementPaymentMethod as Exclude<PaymentMethod, 'Fiado' | 'Farmácia Popular'> : undefined,
      } : undefined,
      paidAmount: paymentMethod === 'Fiado' ? finalPaidNow : finalTotal,
      remainingAmount: paymentMethod === 'Fiado' ? finalDebt : 0,
      amountPaidNow: paymentMethod === 'Fiado' ? finalPaidNow : undefined,
      fiadoEntryPaymentMethod: finalPaidNow > 0 ? fiadoEntryMethod : undefined,
      creditAmount: paymentMethod === 'Fiado' ? finalDebt : undefined,
      receivedAmount: paymentMethod === 'Dinheiro' && receivedAmount ? receivedAmountValue
        : paymentMethod === 'Fiado' ? finalPaidNow : undefined,
      change: paymentMethod === 'Dinheiro' && receivedAmount ? changeValue : undefined,
    });

    setPreviousFiadoSales(previousOpenSales);
    setLastSale(sale);
    setIsFinishing(true);
    clearCart();
    setPaymentMethod('Dinheiro');
    setFiadoEntryMethod('Dinheiro');
    setFpCustomerSupplement('0');
    setFpSupplementPaymentMethod('');
    playSaleConfirmation();
    } catch (err) { notify(err instanceof Error ? err.message : 'Erro ao registrar a venda.', 'error'); }
    finally { finishingRef.current = false; }
  };

  /* ── Cashier Mode sidebar ──────────────────────────────────── */
  useEffect(() => {
    const sidebar = document.querySelector('aside');
    if (sidebar) sidebar.style.display = isCashierMode ? 'none' : 'flex';
    return () => { if (sidebar) sidebar.style.display = 'flex'; };
  }, [isCashierMode]);

  /* ── Payment methods config ────────────────────────────────── */
  const paymentMethods = [
    { id: 'Dinheiro' as PaymentMethod, icon: Banknote, color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-400' },
    { id: 'Pix' as PaymentMethod, icon: PixIcon, color: 'text-teal-600', bg: 'bg-teal-50', border: 'border-teal-400' },
    { id: 'Fiado' as PaymentMethod, icon: Wallet, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-400' },
    { id: 'Crédito' as PaymentMethod, icon: CreditCard, color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-400' },
    { id: 'Débito' as PaymentMethod, icon: CreditCard, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-400' },
    { id: 'Farmácia Popular' as PaymentMethod, icon: FarmaciaPopularIcon, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-400' },
  ];

  /* ═══════════════════════════════════════════════════════════ */
  /* ── SUCCESS SCREEN ─────────────────────────────────────── */
  /* ═══════════════════════════════════════════════════════════ */
  if (isFinishing && lastSale) {
    return (
      <div className="flex flex-col items-center justify-center p-6 md:p-12 text-center space-y-6 animate-in fade-in zoom-in duration-300">
        {/* Icon */}
        <div className="w-20 h-20 bg-green-100 text-green-500 rounded-full flex items-center justify-center no-print">
          <CheckCircle2 size={44} strokeWidth={2} />
        </div>
        <div className="no-print space-y-1">
          <h2 className="text-3xl font-black text-gray-900">Venda Finalizada!</h2>
          <p className="text-gray-600 text-sm">Venda registrada com sucesso.</p>
        </div>

        {/* Receipt */}
        {lastSale.paymentMethod === 'Fiado' ? (
          <CreditSaleReceipt
            sale={lastSale}
            previousSales={previousFiadoSales}
            customer={customers.find((customer: Customer) => customer.id === lastSale.customerId)}
            pharmacy={{ name: pharmacyName, cnpj: system.settings?.cnpj, phone: system.settings?.phone, address: system.settings?.address }}
          />
        ) : <div className="card w-full max-w-sm border-2 border-dashed px-5 pb-5 pt-4 font-mono text-xs shadow-none sm:px-7 print:max-w-none print:p-0">
          <div className="mb-2 border-b border-dashed border-gray-300 pb-2 text-center leading-tight">
            <img src={receiptPharmacyLogo} alt="" className="mx-auto mb-1 h-auto w-40 max-w-full print:w-[40mm]" />
            <h3 className="font-bold">Comprovante de venda</h3>
            <p className="mt-0.5 text-[10px] text-gray-600">
              <strong className="text-gray-900">#{saleReference(lastSale)}</strong>
              {' · '}{new Date(lastSale.date).toLocaleString('pt-BR')}
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="mb-2 text-left text-sm font-black">CUPOM FISCAL</h4>
            <div className="flex justify-between gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-700">
              <span>Qtd. / Produto</span>
              <span>Valor</span>
            </div>
            {lastSale.items.map((item) => (
              <div key={item.productId} className="flex items-start justify-between gap-2">
                <span className="min-w-0 flex-1 break-words text-left text-gray-800">{item.quantity}x {item.productName}</span>
                <span className="shrink-0 whitespace-nowrap text-right font-bold tabular-nums">{formatCurrency(item.totalPrice)}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 space-y-1 border-t border-dashed border-gray-300 pt-2">
            {(lastSale.discount > 0 || (lastSale.fee ?? 0) > 0) && (
              <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>{formatCurrency(lastSale.subtotal)}</span></div>
            )}
            {lastSale.discount > 0 && <div className="flex justify-between text-gray-500"><span>Desconto</span><span>-{formatCurrency(lastSale.discount)}</span></div>}
            {lastSale.fee > 0 && <div className="flex justify-between text-orange-600"><span>Taxa cartão</span><span>+{formatCurrency(lastSale.fee)}</span></div>}
            <div className="flex items-baseline justify-between gap-2 text-sm font-black">
              <span>{lastSale.paymentMethod === 'Farmácia Popular' ? 'Coberto pela Farmácia Popular' : 'TOTAL'}</span>
              <span className="shrink-0 whitespace-nowrap text-right text-base tabular-nums">{formatCurrency(lastSale.total)}</span>
            </div>
            {lastSale.paymentMethod === 'Farmácia Popular' && (
              <>
                <div className="flex justify-between text-gray-500">
                  <span>Complemento do cliente</span>
                  <span>{formatCurrency(lastSale.farmaciaPopular?.customerSupplement || 0)}</span>
                </div>
                <div className="flex justify-between font-bold text-gray-700">
                  <span>Total pago pelo cliente</span>
                  <span>{formatCurrency(lastSale.farmaciaPopular?.customerSupplement || 0)}</span>
                </div>
              </>
            )}
            {lastSale.receivedAmount !== undefined && (
              <div className="pt-2 border-t border-dotted border-gray-200 space-y-1">
                <div className="flex justify-between text-gray-500"><span>Recebido</span><span>{formatCurrency(lastSale.receivedAmount)}</span></div>
                <div className="flex justify-between font-bold"><span>Troco</span><span>{formatCurrency(lastSale.change || 0)}</span></div>
              </div>
            )}
          </div>
          <div className="mt-3 border-t border-dashed border-gray-200 pt-2 text-center text-[10px] text-gray-600">
            <p className="mb-2 text-left text-xs"><strong>Forma de pagamento:</strong> {paymentLabel(lastSale.paymentMethod)}</p>
            <p className="break-words">
              <strong>{pharmacyName}</strong>
              {system.settings?.cnpj?.trim() && <> · CNPJ {system.settings.cnpj.trim()}</>}
            </p>
            {system.settings?.address?.trim() && <p className="break-words">{system.settings.address.trim()}</p>}
            {system.settings?.phone?.trim() && <p>Tel. {system.settings.phone.trim()}</p>}
            <p className="mt-1 italic">Obrigado pela preferência!</p>
          </div>
        </div>

        }
        <div className="flex flex-wrap justify-center gap-3 no-print">
          <button onClick={() => setIsFinishing(false)} className="btn-primary min-w-44">
            <ShoppingCart size={18} /> Nova Venda
          </button>
          <button onClick={() => window.print()} className="btn-secondary">
            <FileText size={18} /> Imprimir
          </button>
          {lastSale.paymentMethod === 'Fiado' && lastSale.customerId && (
            <ScanDebtStatementButton
              accountUid={system.accountUid}
              customer={{ id: lastSale.customerId, name: lastSale.customerName || 'Cliente' }}
              issuedAt={lastSale.date}
              saleId={lastSale.id}
              onSave={system.saveSignedDebtStatement}
            />
          )}
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════ */
  /* ── MAIN PDV ───────────────────────────────────────────── */
  /* ═══════════════════════════════════════════════════════════ */
  return (
    <div className={cn(
      'flex flex-col gap-4 animate-in fade-in duration-300',
      isCashierMode ? 'fixed inset-0 z-[999] p-4 bg-[#f8f9fa]' : 'h-[calc(100vh-10rem)]'
    )}>

      {/* ── Toast ── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className={cn(
              'fixed right-5 top-5 z-[1200] flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold shadow-xl border max-w-xs',
              toast.type === 'success' && 'bg-green-50 text-green-700 border-green-200',
              toast.type === 'warning' && 'bg-orange-50 text-orange-700 border-orange-200',
              toast.type === 'error'   && 'bg-red-50 text-red-700 border-red-200',
              toast.type === 'info'    && 'bg-blue-50 text-blue-700 border-blue-200',
            )}
          >
            {TOAST_ICONS[toast.type]}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Header bar ── */}
      <div className="flex items-center justify-between no-print shrink-0 px-1">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-xl font-black tracking-tight text-gray-900">Frente de Caixa</h2>
            <p className="text-xs text-gray-400 mt-0.5">PDV · atalhos F2 F4 F6</p>
          </div>
          {/* held sales pill */}
          {heldSales.length > 0 && (
            <button
              onClick={() => setShowHeld(v => !v)}
              className="flex items-center gap-1.5 bg-orange-100 hover:bg-orange-200 border border-orange-200 text-orange-700 px-2.5 py-1 rounded-lg text-xs font-bold transition-all"
            >
              <Clock size={12} />
              {heldSales.length} em espera
              {showHeld ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          )}
        </div>
        <button
          onClick={() => setIsCashierMode(!isCashierMode)}
          className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-500 hover:border-brand-300 hover:text-brand-700 hover:bg-brand-50 transition-all"
        >
          {isCashierMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          {isCashierMode ? 'Sair do modo caixa' : 'Modo caixa'}
        </button>
      </div>

      {/* ── Held sales dropdown ── */}
      <AnimatePresence>
        {showHeld && heldSales.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="shrink-0 overflow-hidden"
          >
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 flex flex-wrap gap-2">
              {heldSales.map(held => (
                <button
                  key={held.id}
                  onClick={() => resumeHeldSale(held)}
                  className="flex items-center gap-2 bg-white border border-orange-200 rounded-xl px-3 py-2 text-xs font-bold text-orange-700 hover:border-orange-500 hover:bg-orange-100 transition-all"
                >
                  <Clock size={12} />
                  {held.cart.length} item{held.cart.length > 1 ? 's' : ''} · {new Date(held.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  <span className="ml-1 font-black">{formatCurrency(held.cart.reduce((a, c) => a + c.totalPrice, 0))}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main layout ── */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1 min-h-0 overflow-hidden">

        {/* ════════════════════════════════════════════════════ */}
        {/* LEFT: search + cart                                  */}
        {/* ════════════════════════════════════════════════════ */}
        <div className="lg:w-[62%] flex flex-col gap-3 min-h-0">

          {/* Search */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 shrink-0 no-print">
            <div className="relative">
              <Search
                size={20}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none"
              />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Buscar por nome ou código de barras… (F2)"
                className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 rounded-xl outline-none text-sm font-medium placeholder:text-gray-300 transition-all"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && filteredProducts.length >= 1) addToCart(filteredProducts[0]);
                }}
              />

              {/* Results dropdown */}
              <AnimatePresence>
                {searchTerm && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 overflow-hidden"
                  >
                    {filteredProducts.length === 0 ? (
                      <div className="p-5 text-center text-sm text-gray-400">Nenhum produto encontrado</div>
                    ) : (
                      <div className="p-1.5 space-y-0.5">
                        {filteredProducts.map((p: Product, idx: number) => {
                          const stock = getTotalStock(p);
                          const inCart = cart.find(i => i.productId === p.id);
                          return (
                            <button
                              key={p.id}
                              onClick={() => addToCart(p)}
                              className="w-full flex items-center gap-3 p-3 hover:bg-brand-50 rounded-xl transition-all group text-left"
                            >
                              {/* index hint */}
                              <span className="w-5 text-center text-[10px] font-black text-gray-200 group-hover:text-brand-300 shrink-0">
                                {idx + 1}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-gray-800 group-hover:text-brand-700 truncate">{p.name}</p>
                                <p className="text-[10px] text-gray-400 font-mono">{p.barcode || 'S/ código'}</p>
                              </div>
                              <div className="text-right shrink-0 space-y-0.5">
                                <p className="text-sm font-black text-brand-600">{formatCurrency(p.salePrice)}</p>
                                <p className={cn('text-[10px] font-bold', stock <= 0 ? 'text-red-500' : stock <= minimumStock(p) ? 'text-orange-500' : 'text-gray-400')}>
                                  {stock <= 0 ? 'sem estoque' : `${stock} em estoque`}
                                </p>
                              </div>
                              {inCart && (
                                <span className="w-5 h-5 bg-brand-600 text-white text-[9px] font-black rounded-full flex items-center justify-center shrink-0">
                                  {inCart.quantity}
                                </span>
                              )}
                              <div className="w-7 h-7 bg-brand-600 text-white rounded-lg flex items-center justify-center shrink-0 shadow-sm shadow-brand-200 group-hover:scale-110 transition-transform">
                                <Plus size={14} />
                              </div>
                            </button>
                          );
                        })}
                        <p className="text-[10px] text-gray-300 text-center py-1.5">Enter para adicionar o 1º resultado</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Cart */}
          <div className="flex-1 flex flex-col min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Cart header */}
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart size={15} className="text-brand-500" />
                <span className="text-xs font-bold text-gray-500">Carrinho</span>
                {totalItems > 0 && (
                  <span className="bg-brand-100 text-brand-700 text-[10px] font-black px-2 py-0.5 rounded-full">
                    {totalItems} un
                  </span>
                )}
              </div>
              {cart.length > 0 && (
                <button
                  onClick={() => setIsConfirmClearOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-red-400 hover:text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-all"
                >
                  <RotateCcw size={12} /> Limpar
                </button>
              )}
            </div>

            {/* Cart items */}
            <div className="flex-1 overflow-y-auto min-h-0 p-3 space-y-2 slim-scrollbar">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-200 select-none gap-3">
                  <ShoppingCart size={44} strokeWidth={1} />
                  <div className="text-center space-y-1">
                    <p className="text-xs font-bold text-gray-300">Carrinho vazio</p>
                    <p className="text-[10px] text-gray-200">Use a busca acima ou leia o código de barras</p>
                  </div>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <motion.div
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    key={item.productId}
                    className={cn(
                      'flex items-center gap-3 p-3.5 bg-white border rounded-xl group transition-all duration-300',
                      flashId === item.productId
                        ? 'border-brand-400 bg-brand-50 shadow-md shadow-brand-100'
                        : 'border-gray-100 hover:border-gray-200 hover:shadow-sm'
                    )}
                  >
                    {/* index */}
                    <span className="w-5 text-[11px] font-black text-gray-200 shrink-0 text-center">{(idx + 1).toString().padStart(2, '0')}</span>

                    {/* name + price */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate">{item.productName}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">{formatCurrency(item.unitPrice)} / un</p>
                    </div>

                    {/* qty controls */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => updateQuantity(item.productId, -1)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-brand-100 hover:text-brand-700 transition-all"
                      >
                        <Minus size={13} />
                      </button>

                      {/* tap qty to edit inline */}
                      {editingQty === item.productId ? (
                        <input
                          autoFocus
                          type="number"
                          min={1}
                          className="w-10 text-center text-sm font-black text-gray-900 bg-brand-50 border border-brand-300 rounded-lg outline-none"
                          value={editingQtyValue}
                          onChange={e => setEditingQtyValue(e.target.value)}
                          onBlur={() => {
                            const n = parseInt(editingQtyValue, 10);
                            if (n > 0) setExactQuantity(item.productId, n);
                            setEditingQty(null);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              const n = parseInt(editingQtyValue, 10);
                              if (n > 0) setExactQuantity(item.productId, n);
                              setEditingQty(null);
                            }
                            if (e.key === 'Escape') setEditingQty(null);
                          }}
                        />
                      ) : (
                        <button
                          onClick={() => { setEditingQty(item.productId); setEditingQtyValue(String(item.quantity)); }}
                          title="Clique para editar a quantidade"
                          className="w-10 h-7 text-center text-sm font-black text-gray-900 hover:bg-brand-50 rounded-lg transition-all tabular-nums"
                        >
                          {item.quantity}
                        </button>
                      )}

                      <button
                        onClick={() => updateQuantity(item.productId, 1)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-brand-100 hover:text-brand-700 transition-all"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    {/* total */}
                    <div className="w-24 text-right shrink-0">
                      <p className="text-base font-black text-gray-900 tabular-nums">{formatCurrency(item.totalPrice)}</p>
                    </div>

                    {/* remove */}
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="shrink-0 rounded-lg p-1.5 text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
                      title="Remover"
                      aria-label={`Remover ${item.productName} do carrinho`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </motion.div>
                ))
              )}
            </div>

            {/* Shortcuts bar */}
            <div className="px-4 py-2.5 border-t border-gray-100 flex items-center gap-6 no-print shrink-0 bg-gray-50/50">
              {[
                ['F2', 'Buscar'],
                ['F4', 'Finalizar'],
                ['F6', 'Desconto'],
                ['ESC', 'Cancelar'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 bg-white text-gray-500 border border-gray-200 rounded text-[9px] font-black min-w-[26px] text-center shadow-sm">{key}</span>
                  <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════ */}
        {/* RIGHT: checkout panel                               */}
        {/* ════════════════════════════════════════════════════ */}
        <div className="lg:w-[38%] flex flex-col gap-0 no-print shrink-0 min-w-0 h-full">
          <div className="bg-white border border-gray-100 shadow-sm rounded-2xl flex flex-col h-full overflow-hidden">

            {/* Panel header */}
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Pagamento</span>
              <button
                onClick={holdSale}
                title="Colocar venda em espera"
                className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-orange-600 hover:bg-orange-50 border border-transparent hover:border-orange-200 px-2.5 py-1.5 rounded-lg transition-all"
              >
                <Clock size={13} /> Em espera
              </button>
            </div>

            {/* Panel body — scrollable */}
            <div className="flex-1 overflow-y-auto slim-scrollbar min-h-0 p-4 space-y-4">

              {/* Payment method grid */}
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Forma de pagamento</p>
                <div className="grid grid-cols-3 gap-2">
                  {paymentMethods.map(m => {
                    const selected = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          setPaymentMethod(m.id);
                          if (m.id !== 'Fiado') setAmountPaidNow('');
                          if (m.id !== 'Dinheiro') setReceivedAmount('');
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center gap-1.5 h-[68px] rounded-xl border-2 text-[11px] font-bold transition-all',
                          selected
                            ? `${m.bg} ${m.border} ${m.color}`
                            : 'bg-white border-gray-100 text-gray-500 hover:border-gray-300'
                        )}
                      >
                        <m.icon size={20} className={selected ? m.color : 'text-gray-400'} />
                        <span className="leading-tight text-center line-clamp-1">{paymentLabel(m.id)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dinheiro */}
              <AnimatePresence initial={false}>
                {paymentMethod === 'Dinheiro' && (
                  <motion.div
                    key="cash"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="bg-green-50 border border-green-100 rounded-xl p-3 space-y-3">
                      <p className="text-[10px] font-bold text-green-700 uppercase tracking-wider">Valor recebido</p>
                      <MoneyInput
                        value={receivedAmount}
                        onValueChange={setReceivedAmount}
                        wrapperClassName="relative"
                        symbolClassName="left-3 text-gray-400 text-sm font-bold"
                        className={cn(
                          'w-full pl-10 pr-3 py-3 border-2 rounded-xl text-2xl font-black outline-none text-right tabular-nums bg-white',
                          isCashInsufficient ? 'border-red-300 text-red-600' : 'border-green-200 focus:border-green-500 text-gray-900'
                        )}
                        placeholder="0,00"
                      />
                      {/* Quick amounts */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {[10, 20, 50, 100].map(v => (
                          <button
                            key={v}
                            onClick={() => setReceivedAmount(numberToBRLCashDigits(v))}
                            className={cn(
                              'py-1.5 rounded-lg text-xs font-bold border transition-all',
                              receivedAmount === numberToBRLCashDigits(v)
                                ? 'bg-green-600 text-white border-green-600'
                                : 'bg-white border-gray-200 text-gray-600 hover:border-green-400'
                            )}
                          >
                            R${v}
                          </button>
                        ))}
                      </div>
                      {/* Change */}
                      {receivedAmount !== '' && (
                        <div className={cn(
                          'flex items-center justify-between rounded-xl px-3 py-2.5 border',
                          isCashInsufficient
                            ? 'bg-red-50 border-red-200 text-red-600'
                            : 'bg-green-100 border-green-200 text-green-800'
                        )}>
                          {isCashInsufficient ? (
                            <>
                              <span className="flex items-center gap-1.5 text-xs font-bold"><AlertTriangle size={13} /> Valor insuficiente</span>
                              <span className="text-sm font-black">{formatCurrency(total - receivedAmountValue)}</span>
                            </>
                          ) : (
                            <>
                              <span className="text-xs font-bold uppercase tracking-wide">Troco</span>
                              <span className="text-2xl font-black tabular-nums">{formatCurrency(changeValue)}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* Prazo / Farmácia Popular */}
                {(paymentMethod === 'Fiado' || paymentMethod === 'Farmácia Popular') && (
                  <motion.div
                    key="customer"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className={cn(
                      'rounded-xl p-3 space-y-3 border',
                      paymentMethod === 'Fiado' ? 'bg-orange-50 border-orange-100' : 'bg-red-50 border-red-100'
                    )}>
                      <p className={cn('text-[10px] font-semibold tracking-wide flex items-center gap-1',
                        paymentMethod === 'Fiado' ? 'text-orange-700' : 'text-red-700'
                      )}>
                        <User size={11} /> Selecionar cliente
                      </p>
                      {paymentMethod === 'Fiado' ? (
                        <SearchableCustomerSelect
                          customers={customers.filter((c: Customer) => c.status === 'ativo')}
                          value={selectedCustomerId}
                          onChange={setSelectedCustomerId}
                          onCreateCustomer={() => notify('Cadastro rápido ainda não disponível no PDV.', 'info')}
                        />
                      ) : (
                        <select
                          className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 outline-none focus:border-brand-500"
                          value={selectedCustomerId}
                          onChange={e => setSelectedCustomerId(e.target.value)}
                        >
                          <option value="">— Selecione —</option>
                          {customers.filter((c: any) => c.isFarmaciaPopular).map((c: any) => (
                            <option key={c.id} value={c.id}>{c.name} ({c.cpf})</option>
                          ))}
                        </select>
                      )}

                      {paymentMethod === 'Farmácia Popular' && (
                        <div className="rounded-lg border border-red-100 bg-white/80 p-2.5 space-y-2">
                          <label className="block text-[10px] font-semibold text-gray-500" htmlFor="fp-customer-supplement">
                            Complemento do cliente
                          </label>
                          <MoneyInput
                            id="fp-customer-supplement"
                            value={fpCustomerSupplement}
                            onValueChange={setFpCustomerSupplement}
                            wrapperClassName="relative"
                            symbolClassName="left-3 text-gray-400 text-xs font-bold"
                            className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold outline-none text-right tabular-nums focus:border-red-300"
                            aria-label="Complemento do cliente"
                          />
                          {fpCustomerSupplementValue > 0 && (
                            <div>
                              <label className="block text-[10px] font-semibold text-gray-500 mb-1" htmlFor="fp-supplement-payment-method">
                                Forma de pagamento do complemento
                              </label>
                              <select
                                id="fp-supplement-payment-method"
                                className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 outline-none focus:border-red-300"
                                value={fpSupplementPaymentMethod}
                                onChange={e => setFpSupplementPaymentMethod(e.target.value as PaymentMethod | '')}
                              >
                                <option value="">Selecione</option>
                                {paymentMethods.filter(method => !['Fiado', 'Farmácia Popular'].includes(method.id)).map(method => (
                                  <option key={method.id} value={method.id}>{method.id}</option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}

                      {paymentMethod === 'Fiado' && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-orange-700 uppercase tracking-wider">Valor pago agora (opcional)</p>
                          <MoneyInput
                            value={amountPaidNow}
                            onValueChange={setAmountPaidNow}
                            wrapperClassName="relative"
                            symbolClassName="left-3 text-gray-400 text-xs font-bold"
                            className={cn(
                              'w-full pl-9 pr-3 py-2.5 bg-white border-2 rounded-xl text-base font-black outline-none text-right tabular-nums',
                              isFiadoInvalid ? 'border-red-300 text-red-600' : 'border-orange-200 focus:border-orange-400 text-gray-900'
                            )}
                            placeholder="0,00"
                          />
                          {amountPaidNowValue > 0 && (
                            <label className="block text-xs font-semibold text-orange-800">
                              Forma da entrada
                              <select className="input-field mt-1" value={fiadoEntryMethod} onChange={event => setFiadoEntryMethod(event.target.value as typeof fiadoEntryMethod)}>
                                {['Dinheiro', 'Pix', 'Débito', 'Crédito'].map(method => <option key={method}>{method}</option>)}
                              </select>
                            </label>
                          )}
                          {/* Saldo a prazo */}
                          <div className="bg-white/80 rounded-xl border border-orange-100 p-2.5 space-y-1.5 text-xs font-bold">
                            <div className="flex justify-between text-gray-400">
                              <span>Total da venda</span>
                              <span>{formatCurrency(total)}</span>
                            </div>
                            <div className="flex justify-between text-gray-500">
                              <span>Pago agora</span>
                              <span>{formatCurrency(Math.max(0, amountPaidNowValue))}</span>
                            </div>
                            <div className="flex justify-between text-orange-600 pt-1 border-t border-orange-100">
                              <span>Saldo a prazo</span>
                              <span className="text-base font-black">{formatCurrency(fiadoDebt)}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Discount */}
              <fieldset className="min-w-0">
                <legend className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <span className="inline-flex items-center gap-2">
                    <Tag size={12} />
                    Desconto
                  </span>
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      id="discount-percent"
                      aria-label="Desconto em porcentagem"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      className="input-field w-full bg-gray-50 pr-8 text-right text-sm font-semibold tabular-nums"
                      value={discount?.mode === 'percent' ? discount.value : ''}
                      onChange={event => {
                        const value = event.target.value;
                        if (!value) {
                          if (discount?.mode === 'percent') setDiscount(null);
                          return;
                        }
                        const percent = Number(value);
                        if (Number.isFinite(percent) && percent >= 0) {
                          setDiscount({ mode: 'percent', value: percent > 100 ? '100' : value });
                        }
                      }}
                      placeholder="0"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">%</span>
                  </div>
                  <MoneyInput
                    id="discount-amount"
                    aria-label="Desconto em reais"
                    className="bg-gray-50 text-sm font-semibold"
                    value={discount?.mode === 'amount' ? discount.value : ''}
                    onValueChange={value => {
                      if (value) setDiscount({ mode: 'amount', value });
                      else if (discount?.mode === 'amount') setDiscount(null);
                    }}
                  />
                </div>
              </fieldset>
            </div>

            {/* ── Totals + CTA (fixed bottom) ── */}
            <div className="shrink-0 border-t border-gray-100 bg-white p-4 space-y-2.5">
              {/* Subtotal */}
              <div className="flex justify-between text-xs font-semibold text-gray-400">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-green-600">
                  <span>Desconto</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              {feeAmount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-orange-500 italic">
                  <span>Taxa cartão ({cardFeePct}%)</span>
                  <span>+{formatCurrency(feeAmount)}</span>
                </div>
              )}

              {paymentMethod === 'Farmácia Popular' && (
                <div className="space-y-1 border-t border-gray-100 pt-2 text-xs">
                  <div className="flex justify-between text-gray-500">
                    <span>Valor coberto pela Farmácia Popular</span>
                    <span>{formatCurrency(total)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Complemento do cliente</span>
                    <span>{formatCurrency(fpCustomerSupplementValue)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-gray-700">
                    <span>Total pago pelo cliente</span>
                    <span>{formatCurrency(fpCustomerSupplementValue)}</span>
                  </div>
                </div>
              )}

              {/* Total highlight */}
              <div className={cn(
                'flex items-center justify-between rounded-xl px-4 py-3',
                paymentMethod === 'Fiado' ? 'bg-orange-50 border border-orange-100' : 'bg-brand-50 border border-brand-100'
              )}>
                <span className={cn('text-xs font-semibold tracking-wide', paymentMethod === 'Fiado' ? 'text-orange-600' : 'text-brand-700')}>
                  {paymentMethod === 'Fiado' ? 'Valor a prazo' : 'Total'}
                </span>
                <span className={cn('text-3xl font-black tabular-nums tracking-tighter leading-none', paymentMethod === 'Fiado' ? 'text-orange-700' : 'text-brand-700')}>
                  {formatCurrency(displayedTotal)}
                </span>
              </div>

              {/* CTA */}
              <button
                onClick={handleFinishSale}
                disabled={cart.length === 0 || isCashInsufficient || isFiadoInvalid || (paymentMethod === 'Farmácia Popular' && fpCustomerSupplementValue > 0 && !fpSupplementPaymentMethod)}
                className={cn(
                  'w-full min-h-[54px] rounded-xl text-sm font-semibold tracking-wide flex items-center justify-center gap-2.5 transition-all duration-200 active:scale-[0.98]',
                  cart.length > 0 && !isCashInsufficient && !isFiadoInvalid && !(paymentMethod === 'Farmácia Popular' && fpCustomerSupplementValue > 0 && !fpSupplementPaymentMethod)
                    ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-lg shadow-brand-200 hover:shadow-xl hover:shadow-brand-200 focus:ring-4 focus:ring-brand-500/25'
                    : 'bg-gray-100 text-gray-300 cursor-not-allowed shadow-none'
                )}
              >
                Finalizar Venda
                <ArrowRight size={20} strokeWidth={2.5} />
                <span className="ml-1 text-[10px] opacity-60 font-black">(F4)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Clear confirmation modal ── */}
      <AnimatePresence>
        {isConfirmClearOpen && (
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={e => { if (e.target === e.currentTarget) setIsConfirmClearOpen(false); }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-8 text-center"
            >
              <div className="w-16 h-16 bg-red-50 text-red-400 rounded-full flex items-center justify-center mx-auto mb-5">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-black text-gray-900 mb-2">Limpar carrinho?</h3>
              <p className="text-sm text-gray-400 mb-7">Todos os itens serão removidos. Esta ação não pode ser desfeita.</p>
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => { clearCart(); setIsConfirmClearOpen(false); }}
                  className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold tracking-wide transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-200"
                >
                  <RotateCcw size={18} /> Sim, limpar tudo
                </button>
                <button
                  onClick={() => setIsConfirmClearOpen(false)}
                  className="w-full py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-500 rounded-xl font-bold transition-all"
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
