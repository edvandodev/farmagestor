import { paymentLabel } from '../lib/paymentLabel';
import SaleRefundDialog from './SaleRefundDialog';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import receiptPharmacyLogo from '../assets/receipt-pharmacy-logo.svg';
import {
  AlertCircle,
  ArrowDownCircle,
  Calendar,
  Check,
  ChevronRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Edit3,
  FileBadge,
  FileText,
  History,
  List,
  MapPin,
  MoreVertical,
  Phone,
  Plus,
  Printer,
  ReceiptText,
  ShoppingCart,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { cn, formatCurrency, parseBRLCashInput } from '../lib/utils';
import { Customer, CustomerPayment, PaymentMethod, Recipe, Sale, SignedDebtStatement } from '../types';
import FarmaciaPopularIcon from './FarmaciaPopularIcon';
import MoneyInput from './MoneyInput';
import PixIcon from './PixIcon';
import RecipeFormModal from './RecipeFormModal';
import { RecipeAttachmentLinks } from './RecipeAttachmentPreview';
import PrescriptionDetails from './PrescriptionDetails';
import { countRecipeDocuments } from '../lib/recipeAttachments';
import { customerStatement } from '../lib/customerStatement';
import CreditSaleReceipt from './CreditSaleReceipt';
import { ScanDebtStatementButton, SignedDebtStatementList } from './SignedDebtStatement';

type ProfileTab = 'historico' | 'compras' | 'pagamentos' | 'receitas' | 'farmacia_popular';
type DocumentCategory = 'other' | 'signed';

type PaymentOption = Extract<PaymentMethod, 'Dinheiro' | 'Pix' | 'Débito' | 'Crédito'>;

interface CustomerDetailViewProps {
  accountUid: string;
  selectedCustomer: Customer;
  customerSales: Sale[];
  products: any[];
  refundSale: (saleId: string, data: any) => any;
  payments: CustomerPayment[];
  signedDebtStatements: SignedDebtStatement[];
  saveSignedDebtStatement: (statement: SignedDebtStatement) => void;
  recipes: any[];
  customers: Customer[];
  pharmacyName: string;
  settings?: any;
  paymentAmount: string;
  paymentMethod: PaymentOption | null;
  paymentError: string | null;
  showSuccess: boolean;
  lastPayment: CustomerPayment | null;
  activeProfileTab: ProfileTab;
  setSelectedCustomerId: (id: string | null) => void;
  setPaymentAmount: (value: string) => void;
  setPaymentMethod: (value: PaymentOption | null) => void;
  setShowSuccess: (value: boolean) => void;
  setLastPayment: (payment: CustomerPayment) => void;
  setActiveProfileTab: (tab: ProfileTab) => void;
  addRecipe: (recipe: Omit<Recipe, 'id' | 'status'> & Partial<Pick<Recipe, 'id' | 'status'>>) => Recipe;
  updateRecipe: (recipe: Recipe) => void;
  onRegisterPayment: () => boolean;
  clearPaymentError: () => void;
  onEditCustomer: () => void;
  onDeleteCustomer: () => void;
  onNavigateToSales?: () => void;
  onNavigateToFarmaciaPopular?: () => void;
}

const getRecipeClientId = (recipe: any) => recipe.clientId || recipe.customerId || '';
const isFarmaciaPopularSale = (sale: any) => sale.paymentMethod === 'Farmácia Popular' || sale.paymentMethod === 'Farmácia Popular';
const formatDateTime = (date?: string) => (date ? new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Sem data');
const formatDate = (date?: string) => (date ? new Date(date).toLocaleDateString('pt-BR') : 'Sem data');
const formatHour = (date?: string) => (date ? new Date(date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--');

const paymentOptions: { id: PaymentOption; label: string; icon: any }[] = [
  { id: 'Dinheiro', label: 'Dinheiro', icon: Coins },
  { id: 'Pix', label: 'Pix', icon: PixIcon },
  { id: 'Débito', label: 'Débito', icon: CreditCard },
  { id: 'Crédito', label: 'Crédito', icon: CreditCard },
];

export default function CustomerDetailView({
  accountUid,
  selectedCustomer,
  customerSales,
  products,
  refundSale,
  payments,
  signedDebtStatements,
  saveSignedDebtStatement,
  recipes,
  customers,
  pharmacyName,
  settings,
  paymentAmount,
  paymentMethod,
  paymentError,
  showSuccess,
  lastPayment,
  activeProfileTab,
  setSelectedCustomerId,
  setPaymentAmount,
  setPaymentMethod,
  setShowSuccess,
  setLastPayment,
  setActiveProfileTab,
  addRecipe,
  updateRecipe,
  onRegisterPayment,
  clearPaymentError,
  onEditCustomer,
  onDeleteCustomer,
  onNavigateToSales,
  onNavigateToFarmaciaPopular,
}: CustomerDetailViewProps) {
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [isRecipeModalOpen, setIsRecipeModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [documentCategory, setDocumentCategory] = useState<DocumentCategory | null>(null);
  const [refundSaleDraft, setRefundSaleDraft] = useState<Sale | null>(null);
  const [statementMode, setStatementMode] = useState<'statement' | 'payment' | null>(null);
  const [statementDate, setStatementDate] = useState('');
  const statementDialogRef = useRef<HTMLDialogElement>(null);
  const statementVisible = statementMode !== null && !showSuccess;

  useEffect(() => {
    const dialog = statementDialogRef.current;
    if (!statementVisible || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [statementVisible]);

  useEffect(() => {
    const selector = statementMode === 'payment' ? '#statement-payment-amount' : '#statement-close';
    statementDialogRef.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [statementMode]);

  const isFpCustomer = Boolean(selectedCustomer.isFarmaciaPopular || selectedCustomer.participaFarmaciaPopular);
  const customerRecipes = useMemo(
    () => (recipes || []).filter((recipe: any) => getRecipeClientId(recipe) === selectedCustomer.id),
    [recipes, selectedCustomer.id]
  );
  const recipeDocumentCount = countRecipeDocuments(customerRecipes);
  const programRecipes = customerRecipes.filter(recipe => !recipe.customerDocuments);
  const activeDocumentCategory = documentCategory ?? (signedDebtStatements.length > 0 ? 'signed' : 'other');
  const documentCategories: { id: DocumentCategory; label: string; count: number }[] = [
    { id: 'signed', label: 'Extratos assinados', count: signedDebtStatements.length },
    { id: 'other', label: 'Receitas e outros documentos', count: recipeDocumentCount },
  ];
  const fpSales = useMemo(() => customerSales.filter(isFarmaciaPopularSale), [customerSales]);
  const sortedSales = useMemo(
    () => [...customerSales].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [customerSales]
  );
  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [payments]
  );
  const sortedRecipes = useMemo(
    () => [...customerRecipes].sort((a, b) => new Date(b.createdAt || b.issueDate || 0).getTime() - new Date(a.createdAt || a.issueDate || 0).getTime()),
    [customerRecipes]
  );

  const totalBought = customerSales.reduce((acc: number, sale: any) => acc + Number(sale.total || 0), 0);
  const totalPaid = selectedCustomer.totalPaid ?? customerSales.reduce(
    (acc: number, sale: any) => acc + (sale.paidAmount !== undefined ? sale.paidAmount : (sale.paymentMethod === 'Fiado' ? 0 : sale.total)),
    0
  );
  const currentDebt = Number(selectedCustomer.pendingAmount || 0);
  const statement = statementVisible && statementMode === 'statement'
    ? customerStatement(customerSales, payments, currentDebt)
    : null;
  const paymentPreview = Math.max(0, currentDebt - parseBRLCashInput(paymentAmount));
  const purchaseCount = customerSales.length;
  const lastSale = sortedSales[0];
  const lastCustomerPayment = sortedPayments[0];

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'historico', label: 'Histórico' },
    { id: 'compras', label: 'Compras' },
    { id: 'pagamentos', label: 'Pagamentos' },
    { id: 'receitas', label: 'Documentos' },
    ...(isFpCustomer ? [{ id: 'farmacia_popular' as ProfileTab, label: 'Farmácia Popular' }] : []),
  ];

  const historyItems = useMemo(() => [
    ...sortedSales.map((sale: any) => ({
      ...sale,
      movementType: isFarmaciaPopularSale(sale) ? 'farmacia_popular' : 'compra',
      movementDate: sale.date,
    })),
    ...sortedPayments.map((payment: any) => ({
      ...payment,
      movementType: 'pagamento',
      movementDate: payment.date,
    })),
    ...sortedRecipes.map((recipe: any) => ({
      ...recipe,
      movementType: 'receita',
      movementDate: recipe.createdAt || recipe.issueDate,
    })),
  ].sort((a, b) => new Date(b.movementDate || 0).getTime() - new Date(a.movementDate || 0).getTime()), [sortedSales, sortedPayments, sortedRecipes]);

  const renderStatusBadge = (status?: string, payment?: string) => {
    const label = payment === 'Fiado' && status !== 'pago'
      ? 'prazo'
      : status === 'pago_parcial'
        ? 'pendente'
        : status || 'concluído';

    return (
      <span className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold lowercase',
        label === 'pago' || label === 'concluído'
          ? 'bg-green-50 text-green-700'
          : label === 'prazo' || label === 'pendente' || label === 'parcial'
            ? 'bg-orange-50 text-orange-700'
            : 'bg-gray-100 text-gray-600'
      )}>
        {label}
      </span>
    );
  };

  const renderEmptyState = (message: string, action?: React.ReactNode) => (
    <div className="rounded-xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm font-bold text-gray-400">
      <p>{message}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );

  const getSaleItemCount = (sale: any) => sale.items?.length || 0;

  const renderSale = (sale: any, compact = false) => (
    <div key={sale.id} className="border-b border-gray-100 px-1 py-4 last:border-0">
      <div className="flex gap-3">
        <div className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
          isFarmaciaPopularSale(sale) ? 'bg-red-50 text-red-600' : sale.status === 'pago' ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'
        )}>
          {isFarmaciaPopularSale(sale) ? <FarmaciaPopularIcon size={16} /> : <ShoppingCart size={16} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-gray-900">{isFarmaciaPopularSale(sale) ? 'Compra Farmácia Popular' : sale.paymentMethod === 'Fiado' ? 'Compra a prazo' : 'Compra registrada'}</h4>
              <p className="mt-1 text-xs font-medium text-gray-500">
                {formatDate(sale.date)} · {formatHour(sale.date)} · {sale.responsible || 'Admin'} · {paymentLabel(sale.paymentMethod)}
              </p>
              {!compact && getSaleItemCount(sale) > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedSaleId(expandedSaleId === sale.id ? null : sale.id)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
                >
                  <List size={13} /> {getSaleItemCount(sale)} itens — {formatCurrency(Number(sale.total || 0))}
                </button>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-base font-semibold text-gray-900">{formatCurrency(Number(sale.total || 0))}</p>
              <div className="mt-1">{renderStatusBadge(sale.status, sale.paymentMethod)}</div>
              {sale.status !== 'cancelado' && <button type="button" onClick={() => setRefundSaleDraft(sale)} className="mt-2 rounded-lg border border-red-200 px-2 py-1 text-[10px] font-bold text-red-700 hover:bg-red-50">Cancelar / estornar</button>}
            </div>
          </div>
          {expandedSaleId === sale.id && sale.items?.length > 0 && (
            <div className="mt-3 rounded-xl bg-gray-50 p-3">
              {sale.items.map((item: any) => (
                <div key={`${sale.id}-${item.productId}-${item.productName}`} className="flex justify-between gap-3 py-1.5 text-xs">
                  <span className="text-gray-600">{item.quantity}x {item.productName}</span>
                  <span className="font-bold text-gray-900">{formatCurrency(Number(item.totalPrice || item.total || 0))}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderPayment = (payment: CustomerPayment) => (
    <div key={payment.id} className="border-b border-gray-100 px-1 py-4 last:border-0">
      <div className="flex gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-700">
          <ArrowDownCircle size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-gray-900">Pagamento recebido</h4>
              <p className="mt-1 text-xs font-medium text-gray-500">
                {formatDate(payment.date)} · {formatHour(payment.date)} · {payment.operator || 'Admin'} · {paymentLabel(payment.paymentMethod)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLastPayment(payment);
                  setTimeout(() => window.print(), 100);
                }}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
              >
                <Printer size={13} /> Reimprimir recibo
              </button>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-base font-semibold text-green-700">+{formatCurrency(Number(payment.amount || 0))}</p>
              <div className="mt-1">{renderStatusBadge(payment.status)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderRecipe = (recipe: any) => (
    <div key={recipe.id} className="border-b border-gray-100 px-1 py-4 last:border-0">
      <div className="flex gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700">
          <FileText size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-gray-900">Documentos anexados</h4>
              <p className="mt-1 text-xs font-medium text-gray-500">
                {formatDate(recipe.createdAt || recipe.issueDate)} · {formatHour(recipe.createdAt || recipe.issueDate)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <button type="button" onClick={() => {
                setEditingRecipe(customerRecipes.find(item => item.id === recipe.id) || recipe);
                setIsRecipeModalOpen(true);
              }} className="mt-2 block text-xs font-semibold text-brand-700 hover:underline">
                Editar documentos
              </button>
            </div>
          </div>
          <div className="mt-2 space-y-3">
            <RecipeAttachmentLinks recipe={recipe} accountUid={accountUid} />
            <PrescriptionDetails recipe={recipe} />
          </div>
        </div>
      </div>
    </div>
  );

  const renderHistoryItem = (item: any) => {
    if (item.movementType === 'pagamento') return renderPayment(item);
    if (item.movementType === 'receita') return renderRecipe(item);
    return renderSale(item);
  };

  const renderPaymentForm = (amountId: string, onConfirm: () => void) => (
    <div className="mt-4 space-y-3">
      <div>
        <label htmlFor={amountId} className="mb-1.5 block text-xs font-medium text-gray-500">Valor recebido</label>
        <MoneyInput
          id={amountId}
          value={paymentAmount}
          onValueChange={(digits) => setPaymentAmount(digits)}
          wrapperClassName="w-full"
          symbolClassName="left-3 text-gray-400 text-xs font-semibold"
          className="input-field pl-8 text-left text-base font-semibold"
          placeholder="0,00"
        />
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-gray-500">Forma de pagamento</p>
        <div className="grid grid-cols-2 gap-2">
          {paymentOptions.map((method) => (
            <button
              key={method.id}
              type="button"
              onClick={() => setPaymentMethod(method.id)}
              aria-pressed={paymentMethod === method.id}
              className={cn(
                'flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition-all',
                paymentMethod === method.id
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-gray-100 bg-white text-gray-500 hover:border-brand-200 hover:bg-gray-50'
              )}
            >
              <method.icon size={18} /> {method.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-orange-50 p-3 text-orange-900">
        <p className="text-[11px] font-semibold">Dívida restante após pagamento</p>
        <p className="mt-1 text-lg font-semibold text-red-700">{formatCurrency(paymentPreview)}</p>
      </div>

      {paymentError && <p role="alert" className="text-[11px] font-semibold text-red-600">{paymentError}</p>}
      <button type="button" onClick={onConfirm} className="btn-primary w-full justify-center text-xs">
        Confirmar recebimento
      </button>
    </div>
  );

  return (
    <>
    {refundSaleDraft && <SaleRefundDialog sale={refundSaleDraft} products={products} onRefund={refundSale} onClose={() => setRefundSaleDraft(null)} />}
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setSelectedCustomerId(null)}
        className="inline-flex items-center gap-2 rounded-xl px-2 py-1 text-sm font-semibold text-gray-500 transition-colors hover:bg-white hover:text-brand-700"
      >
        <ChevronRight className="rotate-180" size={17} /> Clientes
      </button>

      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xl font-semibold uppercase text-brand-700">
              {selectedCustomer.name.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold tracking-tight text-gray-900">{selectedCustomer.name}</h2>
                {selectedCustomer.status === 'ativo' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold lowercase text-green-700">
                    <Check size={11} /> ativo
                  </span>
                )}
                {isFpCustomer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                    <FarmaciaPopularIcon size={11} /> Farmácia Popular
                  </span>
                )}
              </div>
              {selectedCustomer.apelido && <p className="mt-1 text-sm font-semibold text-brand-700">{selectedCustomer.apelido}</p>}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
                {selectedCustomer.createdAt && <span className="inline-flex items-center gap-1.5"><Calendar size={14} /> cliente desde {formatDate(selectedCustomer.createdAt)}</span>}
                {selectedCustomer.phone && <span className="inline-flex items-center gap-1.5"><Phone size={14} /> {selectedCustomer.phone}</span>}
                {selectedCustomer.cpf && <span className="inline-flex items-center gap-1.5"><User size={14} /> {selectedCustomer.cpf}</span>}
                {selectedCustomer.address && <span className="inline-flex items-center gap-1.5"><MapPin size={14} /> {selectedCustomer.address}</span>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 xl:justify-end">
            <button type="button" onClick={onNavigateToSales} className="btn-primary h-9 px-3 text-xs">
              <ShoppingCart size={14} /> Nova venda
            </button>
            <button type="button" onClick={() => {
              setStatementDate(new Date().toISOString());
              setStatementMode('statement');
            }} className="btn-primary h-9 bg-teal-700 px-3 text-xs shadow-teal-200 hover:bg-teal-800 hover:shadow-teal-200">
              <ReceiptText size={14} /> Ver extrato
            </button>
            <button type="button" onClick={onEditCustomer} className="btn-secondary h-9 px-3 text-xs">
              <Edit3 size={14} /> Editar
            </button>
            <button type="button" onClick={() => {
              setEditingRecipe(null);
              setIsRecipeModalOpen(true);
            }} className="btn-secondary h-9 px-3 text-xs">
              <Plus size={14} /> Anexar documentos
            </button>
            {isFpCustomer && onNavigateToFarmaciaPopular && (
              <button type="button" onClick={onNavigateToFarmaciaPopular} className="btn-secondary h-9 px-3 text-xs text-red-600">
                <FarmaciaPopularIcon size={13} /> Nova retirada FP
              </button>
            )}
            <button type="button" onClick={onDeleteCustomer} className="btn-secondary h-9 px-2 text-xs text-red-600 hover:bg-red-50" title="Excluir cliente">
              <MoreVertical size={15} />
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border-l-4 border-red-500 bg-gray-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Dívida atual</p>
            <p className="mt-1 text-2xl font-semibold text-red-700">{formatCurrency(currentDebt)}</p>
            <p className="mt-2 text-[11px] text-gray-400">Valor em aberto no cadastro do cliente</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Total comprado</p>
            <p className="mt-1 text-2xl font-semibold text-gray-900">{formatCurrency(totalBought)}</p>
            <p className="mt-2 text-[11px] text-gray-400">Período: todos os tempos</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Total pago</p>
            <p className="mt-1 text-2xl font-semibold text-green-700">{formatCurrency(totalPaid)}</p>
            <p className="mt-2 text-[11px] text-gray-400">Último pagamento: {lastCustomerPayment ? formatDate(lastCustomerPayment.date) : 'sem registro'}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Compras no mês</p>
            <p className="mt-1 text-2xl font-semibold text-gray-900">{purchaseCount}</p>
            <p className="mt-2 text-[11px] text-gray-400">Última em {lastSale ? formatDate(lastSale.date) : 'sem compras'}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <aside id="customer-payment-card" className="w-full shrink-0 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm xl:w-64">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Registrar recebimento</h3>
          {renderPaymentForm('profile-payment-amount', onRegisterPayment)}
        </aside>

        <main className="min-w-0 flex-1 rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex gap-1 overflow-x-auto border-b border-gray-100 px-4 py-3">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveProfileTab(tab.id)}
                className={cn(
                  'whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors',
                  activeProfileTab === tab.id ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4">
            {activeProfileTab === 'historico' && (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">Histórico operacional</h3>
                    <p className="text-xs text-gray-500">Compras, pagamentos e documentos em ordem cronológica, com horário e ações rápidas.</p>
                  </div>
                  <History size={18} className="text-gray-300" />
                </div>
                {historyItems.length > 0 ? historyItems.map(renderHistoryItem) : renderEmptyState('Nenhum registro encontrado.')}
              </div>
            )}

            {activeProfileTab === 'compras' && (
              <div>{sortedSales.length > 0 ? sortedSales.map((sale) => renderSale(sale)) : renderEmptyState('Nenhuma compra registrada.')}</div>
            )}

            {activeProfileTab === 'pagamentos' && (
              <div>{sortedPayments.length > 0 ? sortedPayments.map(renderPayment) : renderEmptyState('Nenhum pagamento registrado.')}</div>
            )}

            {activeProfileTab === 'receitas' && (
              <div className="space-y-4">
                <div role="group" aria-label="Categorias de documentos" className="flex flex-wrap gap-2">
                  {documentCategories.map(category => (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={activeDocumentCategory === category.id}
                      onClick={() => setDocumentCategory(category.id)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold',
                        activeDocumentCategory === category.id
                          ? 'border-brand-200 bg-brand-50 text-brand-700'
                          : 'border-gray-100 text-gray-600 hover:bg-gray-50',
                      )}
                    >
                      {category.label}
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs tabular-nums">{category.count}</span>
                    </button>
                  ))}
                </div>
                {activeDocumentCategory === 'signed' ? (
                  signedDebtStatements.length > 0
                    ? <SignedDebtStatementList statements={signedDebtStatements} accountUid={accountUid} customer={selectedCustomer} />
                    : renderEmptyState('Nenhum extrato assinado anexado.')
                ) : (
                  sortedRecipes.length > 0 ? sortedRecipes.map(renderRecipe) : renderEmptyState(
                    'Nenhuma receita ou outro documento anexado.',
                    <button type="button" onClick={() => setIsRecipeModalOpen(true)} className="btn-primary h-9 px-4 text-xs">
                      <Plus size={14} /> Anexar documentos
                    </button>,
                  )
                )}
              </div>
            )}

            {activeProfileTab === 'farmacia_popular' && isFpCustomer && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-red-100 bg-red-50/60 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">Programa</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-red-800"><FarmaciaPopularIcon size={14} /> Farmácia Popular</p>
                  </div>
                  <div className="rounded-xl bg-gray-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Documentos vinculados</p>
                    <p className="mt-1 text-2xl font-semibold text-gray-900">{countRecipeDocuments(programRecipes)}</p>
                  </div>
                  <div className="rounded-xl bg-gray-50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Retiradas registradas</p>
                    <p className="mt-1 text-2xl font-semibold text-gray-900">{fpSales.length}</p>
                  </div>
                </div>
                <section>
                  <div className="mb-2 flex items-center gap-2">
                    <FileBadge size={17} className="text-brand-600" />
                    <h3 className="text-sm font-semibold text-gray-900">Documentos do programa</h3>
                  </div>
                  {programRecipes.length > 0 ? sortedRecipes.filter(recipe => !recipe.customerDocuments).map(renderRecipe) : renderEmptyState('Nenhum documento vinculado ao programa.')}
                </section>
                <section>
                  <div className="mb-2 flex items-center gap-2">
                    <FarmaciaPopularIcon size={16} />
                    <h3 className="text-sm font-semibold text-gray-900">Histórico de retiradas</h3>
                  </div>
                  {fpSales.length > 0 ? fpSales.map((sale) => renderSale(sale, true)) : renderEmptyState('Nenhuma retirada registrada ainda.')}
                </section>
              </div>
            )}
          </div>
        </main>
      </div>

      <RecipeFormModal
        accountUid={accountUid}
        isOpen={isRecipeModalOpen}
        editingRecipe={editingRecipe}
        customers={customers}
        addRecipe={addRecipe}
        updateRecipe={updateRecipe}
        initialClientId={selectedCustomer.id}
        lockClientSelection
        allowCustomerDocuments
        onClose={() => { setIsRecipeModalOpen(false); setEditingRecipe(null); }}
        onSaved={() => {
          setDocumentCategory('other');
          setActiveProfileTab('receitas');
          setIsRecipeModalOpen(false);
        }}
      />

      {statementVisible && (
        <dialog
          ref={statementDialogRef}
          aria-labelledby="customer-statement-title"
          onCancel={event => {
            event.preventDefault();
            setStatementMode(statementMode === 'payment' ? 'statement' : null);
          }}
          onKeyDown={event => event.stopPropagation()}
          className={cn(
            'no-print fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-2xl bg-white text-gray-900 shadow-2xl backdrop:bg-black/60',
            statementMode === 'payment' ? 'max-w-sm' : 'max-w-2xl',
          )}
        >
          <header className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
            <h2 id="customer-statement-title" className="text-lg font-bold">
              {statementMode === 'payment' ? 'Registrar recebimento' : 'Extrato do cliente'}
            </h2>
            <button id="statement-close" type="button" aria-label="Fechar" className="btn-secondary p-2" onClick={() => setStatementMode(null)}>
              <X size={16} />
            </button>
          </header>
          {statementMode === 'payment' ? (
            <div className="p-5 pt-3">
              <p className="text-sm text-gray-600">{selectedCustomer.name} · {formatCurrency(currentDebt)} em aberto</p>
              {renderPaymentForm('statement-payment-amount', () => {
                if (onRegisterPayment()) setStatementMode('statement');
              })}
              <button type="button" onClick={() => setStatementMode('statement')} className="btn-secondary mt-3 w-full justify-center text-xs">
                Voltar ao extrato
              </button>
            </div>
          ) : statement && (
            <>
              <CreditSaleReceipt
                statement={statement}
                issuedAt={statementDate}
                customer={selectedCustomer}
                pharmacy={{ name: pharmacyName, cnpj: settings?.cnpj, phone: settings?.phone, address: settings?.address }}
              />
              <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-white px-5 py-4">
                <button type="button" onClick={() => window.print()} className="btn-secondary" disabled={!statement.balance}>
                  <Printer size={16} /> Imprimir extrato
                </button>
                <ScanDebtStatementButton accountUid={accountUid} customer={selectedCustomer} issuedAt={statementDate} onSave={saveSignedDebtStatement} />
                <button type="button" onClick={() => {
                  clearPaymentError();
                  setStatementMode('payment');
                }} className="btn-primary" disabled={!statement.balance}>
                  <Coins size={16} /> Pagar
                </button>
              </footer>
            </>
          )}
        </dialog>
      )}

      {showSuccess && lastPayment && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md no-print" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowSuccess(false);
        }}>
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-sm overflow-y-auto rounded-3xl bg-white text-center shadow-2xl">
            <div className="space-y-6 p-8">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100 text-green-600">
                <CheckCircle2 size={48} />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black tracking-tight text-gray-900">Pagamento Recebido!</h2>
                <p className="text-xs text-gray-500">Comprovante gerado com sucesso para o recebimento <strong>#{lastPayment.id}</strong></p>
              </div>
              <div className="card space-y-2 border-2 border-dashed bg-white p-6 text-left font-mono text-[10px] shadow-none">
                <div className="mb-3 border-b border-gray-100 pb-3 text-center">
                  <img src={receiptPharmacyLogo} alt="" className="mx-auto mb-2 h-auto w-36 max-w-full" />
                  <h3 className="text-sm font-black tracking-tight">{pharmacyName}</h3>
                  <p className="mt-1 text-[8px] uppercase tracking-widest text-gray-400 italic">Comprovante de Recebimento</p>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between"><span className="text-gray-500">CLIENTE:</span><span className="font-bold">{lastPayment.clientName}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">VALOR RECEBIDO:</span><span className="font-bold">{formatCurrency(lastPayment.amount)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">FORMA PAGTO:</span><span className="font-bold uppercase">{paymentLabel(lastPayment.paymentMethod)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">DATA/HORA:</span><span className="font-bold">{formatDateTime(lastPayment.date)}</span></div>
                </div>
                <div className="space-y-1 border-t border-gray-100 pt-2">
                  <div className="flex justify-between"><span className="text-gray-500">DÍVIDA ANTERIOR:</span><span className="font-bold">{formatCurrency(lastPayment.previousDebt)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">DÍVIDA RESTANTE:</span><span className="font-bold text-brand-600">{formatCurrency(lastPayment.remainingDebt)}</span></div>
                </div>
                <div className="border-t border-dotted border-gray-200 pt-3 text-center">
                  <span className={cn('rounded-full px-3 py-1 text-[9px] font-semibold tracking-wide', lastPayment.remainingDebt === 0 ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700')}>
                    {lastPayment.remainingDebt === 0 ? 'Dívida Quitada' : 'Pagamento Parcial'}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <button type="button" onClick={() => window.print()} className="btn-primary flex justify-center gap-2 py-4">
                  <Printer size={18} /> Imprimir Comprovante
                </button>
                <button type="button" onClick={() => setShowSuccess(false)} className="btn-secondary text-xs">Voltar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {lastPayment && !statementVisible && createPortal(
        <div className="customer-payment-print print-only hidden bg-white p-8 font-mono text-[10px] leading-relaxed">
          <div className="mx-auto max-w-[80mm] space-y-4">
            <div className="mb-4 border-b border-gray-300 pb-4 text-center">
              <img src={receiptPharmacyLogo} alt="" className="mx-auto mb-2 h-auto w-[40mm] max-w-full" />
              <h2 className="text-base font-black uppercase tracking-tight">{pharmacyName}</h2>
              <p className="text-[8px] text-gray-500">{settings?.cnpj ? `CNPJ: ${settings.cnpj}` : 'Farmácia familiar'}</p>
              <p className="text-[8px] text-gray-500">{settings?.address || 'Endereço não configurado'}</p>
              <p className="text-[8px] text-gray-500">{settings?.phone ? `Tel: ${settings.phone}` : 'Telefone não configurado'}</p>
              <div className="mt-4 border-t border-gray-200 pt-2">
                <p className="text-sm font-semibold tracking-wide">Comprovante de Recebimento</p>
                <p className="text-[8px] text-gray-400">Recibo #{lastPayment.id}</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between gap-4"><span className="shrink-0 uppercase">Data/Hora:</span><span className="text-right font-bold">{formatDateTime(lastPayment.date)}</span></div>
              <div className="flex justify-between gap-4"><span className="shrink-0 uppercase">Cliente:</span><span className="text-right font-bold">{lastPayment.clientName}</span></div>
            </div>
            <div className="space-y-1 border-y border-dashed border-gray-300 py-2">
              <div className="flex justify-between text-xs font-black"><span className="uppercase">Valor Recebido:</span><span>{formatCurrency(lastPayment.amount)}</span></div>
              <div className="flex justify-between uppercase"><span>Forma Pagto:</span><span className="font-bold">{paymentLabel(lastPayment.paymentMethod)}</span></div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between uppercase"><span>Dívida Anterior:</span><span>{formatCurrency(lastPayment.previousDebt)}</span></div>
              <div className="flex justify-between font-black uppercase"><span>Dívida Restante:</span><span>{formatCurrency(lastPayment.remainingDebt)}</span></div>
            </div>
            <div className="border-t border-dotted border-gray-300 py-4 text-center">
              <p className="inline-block border border-black px-4 py-1 text-[11px] font-semibold tracking-wide">
                {lastPayment.remainingDebt === 0 ? 'Dívida Quitada' : 'Pagamento Parcial'}
              </p>
            </div>
            <div className="space-y-1 pt-6 text-center text-[7px] uppercase text-gray-500">
              <p>Obrigado pela preferência!</p>
              <p className="font-black">Este documento não possui valor fiscal</p>
              <p>Comprovante interno de recebimento</p>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
    </>
  );
}
