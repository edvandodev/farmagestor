import { useToast } from '../components/ToastProvider';
import React, { useMemo, useState } from 'react';
import { 
  Users, 
  Search, 
  Plus, 
  Phone, 
  History, 
  CreditCard, 
  ChevronRight,
  User as UserIcon,
  MapPin,
  Calendar,
  DollarSign,
  TrendingUp,
  X,
  ShoppingCart,
  CheckCircle2,
  Filter,
  ArrowDownCircle,
  Coins,
  Printer,
  Eye,
  AlertCircle,
  FileBadge,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency, parseBRLCashInput } from '../lib/utils';
import { Customer, CustomerAddress, CustomerPayment, Sale, SignedDebtStatement } from '../types';
import PixIcon from '../components/PixIcon';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';
import CustomerDetailView from '../components/CustomerDetailView';
import TablePagination, { useTablePage } from '../components/TablePagination';
import { useFocusManagement, useEscapeKey } from '../hooks/useFocusManagement';

const addressFields = [
  { name: 'cep', label: 'CEP', placeholder: '00000-000', defaultValue: '46490-000' },
  { name: 'city', label: 'Cidade', placeholder: 'Cidade', defaultValue: 'Igaporã' },
  { name: 'state', label: 'Estado (UF)', placeholder: 'UF', defaultValue: 'BA' },
  { name: 'street', label: 'Rua ou localidade', placeholder: 'Rua, avenida, fazenda ou povoado', width: 'sm:col-span-3' },
  { name: 'number', label: 'Número', placeholder: 'Ex. 120 ou s/n' },
  { name: 'district', label: 'Bairro', placeholder: 'Ex. Centro', width: 'sm:col-span-2' },
  { name: 'complement', label: 'Complemento', placeholder: 'Ex. Casa 2', width: 'sm:col-span-3' },
] as const satisfies ReadonlyArray<{ name: keyof CustomerAddress; label: string; placeholder: string; defaultValue?: string; width?: string }>;

function formatCep(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? digits.slice(0, 5) + '-' + digits.slice(5) : digits;
}

const formatCpf = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 11);

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
};

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 11);

  if (digits.length <= 2) return digits ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

const getRecipeClientId = (recipe: any) => recipe.clientId || recipe.customerId || '';

export default function Customers({ 
  system, 
  selectedCustomerId, 
  setSelectedCustomerId,
  onNavigateToSales,
  onNavigateToFarmaciaPopular
}: { 
  system: any, 
  selectedCustomerId: string | null, 
  setSelectedCustomerId: (id: string | null) => void,
  onNavigateToSales?: () => void,
  onNavigateToFarmaciaPopular?: () => void
}) {
  const { customers, sales, customerPayments, recipes, registerCustomerPayment, refundSale, products, addCustomer, updateCustomer, deleteCustomer, addRecipe, updateRecipe } = system;
  const pharmacyName = system.settings?.pharmacyName || 'FarmaGestor';
  const [searchTerm, setSearchTerm] = useState('');
  const [quickFilter, setQuickFilter] = useState<'todos' | 'com_divida' | 'sem_divida' | 'farmacia_popular' | 'ativos' | 'inativos' | 'compra_recente' | 'sem_compra_recente'>('todos');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filters, setFilters] = useState({
    status: 'todos',
    debtStatus: 'todos',
    isFP: 'todos',
    lastPurchase: 'todos',
    sortBy: 'name_az'
  });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Dinheiro' | 'Pix' | 'Débito' | 'Crédito' | null>(null);
  const [activeProfileTab, setActiveProfileTab] = useState<any>('historico');

  // Focus management para modais
  useFocusManagement(isAddModalOpen);
  useFocusManagement(isDeleteModalOpen);
  useFocusManagement(selectedCustomerId !== null); // Profile modal
  useEscapeKey(() => setIsAddModalOpen(false), isAddModalOpen);
  useEscapeKey(() => setIsDeleteModalOpen(false), isDeleteModalOpen);
  useEscapeKey(() => setSelectedCustomerId(null), selectedCustomerId !== null);

  const selectedCustomer = selectedCustomerId ? customers.find((c: any) => c.id === selectedCustomerId) : null;

  const lastPurchaseByCustomer = useMemo(() => {
    const latest = new Map<string, number>();
    for (const sale of sales as Sale[]) {
      if (!sale.customerId) continue;
      const purchase = new Date(sale.date).getTime();
      if (purchase > (latest.get(sale.customerId) ?? -Infinity)) latest.set(sale.customerId, purchase);
    }
    return latest;
  }, [sales]);
  const now = Date.now();
  const searchName = searchTerm.toLowerCase();
  const filteredCustomers: Customer[] = customers.filter((c: Customer) => {
    // Basic search
    const matchesSearch = 
      c.name.toLowerCase().includes(searchName) ||
      (c.apelido?.toLowerCase().includes(searchName)) ||
      c.cpf.includes(searchTerm) || 
      c.phone.includes(searchTerm) ||
      (c.observacao?.toLowerCase().includes(searchName));

    if (!matchesSearch) return false;

    // Quick filters
    const lastPurchase = lastPurchaseByCustomer.get(c.id);
    const daysSinceLastSale = (now - (lastPurchase ?? -Infinity)) / 86400000;

    if (quickFilter === 'com_divida' && c.pendingAmount <= 0) return false;
    if (quickFilter === 'sem_divida' && c.pendingAmount > 0) return false;
    if (quickFilter === 'farmacia_popular' && !c.isFarmaciaPopular) return false;
    if (quickFilter === 'ativos' && c.status !== 'ativo') return false;
    if (quickFilter === 'inativos' && c.status !== 'inativo') return false;
    if (quickFilter === 'compra_recente' && (daysSinceLastSale > 30)) return false;
    if (quickFilter === 'sem_compra_recente' && (daysSinceLastSale <= 60)) return false;

    // Advanced filters
    if (filters.status !== 'todos' && c.status !== filters.status) return false;
    if (filters.debtStatus === 'com_divida' && c.pendingAmount <= 0) return false;
    if (filters.debtStatus === 'sem_divida' && c.pendingAmount > 0) return false;
    if (filters.isFP === 'sim' && !c.isFarmaciaPopular) return false;
    if (filters.isFP === 'nao' && c.isFarmaciaPopular) return false;
    
    if (filters.lastPurchase !== 'todos') {
      if (filters.lastPurchase === '7days' && daysSinceLastSale > 7) return false;
      if (filters.lastPurchase === '30days' && daysSinceLastSale > 30) return false;
      if (filters.lastPurchase === '90days' && daysSinceLastSale > 90) return false;
      if (filters.lastPurchase === 'none' && lastPurchase !== undefined) return false;
    }

    return true;
  }).sort((a: Customer, b: Customer) => {
    switch (filters.sortBy) {
      case 'name_az': return a.name.localeCompare(b.name);
      case 'highest_debt': return b.pendingAmount - a.pendingAmount;
      case 'lowest_debt': return a.pendingAmount - b.pendingAmount;
      case 'recent_purchase': return (lastPurchaseByCustomer.get(b.id) ?? 0) - (lastPurchaseByCustomer.get(a.id) ?? 0);
      case 'oldest_purchase': return (lastPurchaseByCustomer.get(a.id) ?? 0) - (lastPurchaseByCustomer.get(b.id) ?? 0);
      case 'newest_registered': return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      default: return 0;
    }
  });
  const customerPage = useTablePage(filteredCustomers.length, JSON.stringify([searchTerm, quickFilter, filters]));

  const customerSales = selectedCustomer 
    ? sales.filter((s: any) => s.customerId === selectedCustomer.id)
    : [];

  const payments = selectedCustomer
    ? customerPayments?.filter((p: any) => p.customerId === selectedCustomer.id) || []
    : [];

  const [showSuccess, setShowSuccess] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [lastPayment, setLastPayment] = useState<CustomerPayment | null>(null);

  const handleRegisterPayment = () => {
    setPaymentError(null);
    if (!selectedCustomer) return false;
    
    if (!paymentMethod) {
      setPaymentError('Selecione a forma de pagamento');
      return false;
    }

    const paymentAmountValue = parseBRLCashInput(paymentAmount);

    if (!paymentAmount || paymentAmountValue <= 0) {
      setPaymentError('Informe um valor válido');
      return false;
    }

    try {
      const payment = registerCustomerPayment(selectedCustomer.id, paymentAmountValue, paymentMethod);
      if (!payment) return false;
      setPaymentAmount('');
      setPaymentMethod(null);
      setLastPayment(payment);
      setShowSuccess(true);
      return true;
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Erro ao registrar pagamento.');
      return false;
    }
  };

  const handleSaveCustomer = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const readAddressField = (name: keyof CustomerAddress) => String(formData.get(name) ?? '').trim();
    const addressDetails: CustomerAddress = {
      cep: readAddressField('cep'),
      city: readAddressField('city'),
      state: readAddressField('state'),
      street: readAddressField('street'),
      number: readAddressField('number'),
      district: readAddressField('district'),
      complement: readAddressField('complement'),
    };
    const address = [
      addressDetails.street,
      addressDetails.number,
      addressDetails.district,
      addressDetails.complement,
      [addressDetails.city, addressDetails.state].filter(Boolean).join(' - '),
      addressDetails.cep && `CEP ${addressDetails.cep}`,
    ].filter(Boolean).join(', ');
    const customerData = {
      name: formData.get('name') as string,
      apelido: formData.get('apelido') as string,
      cpf: formatCpf(formData.get('cpf') as string),
      phone: formatPhone(formData.get('phone') as string),
      observacao: formData.get('observacao') as string,
      address,
      addressDetails,
      isFarmaciaPopular: formData.get('isFarmaciaPopular') === 'on',
      participaFarmaciaPopular: formData.get('isFarmaciaPopular') === 'on',
      status: (editingCustomer?.status || 'ativo') as any
    };

    if (editingCustomer) {
      updateCustomer({ ...editingCustomer, ...customerData });
    } else {
      addCustomer(customerData);
    }

    setIsAddModalOpen(false);
    setEditingCustomer(null);
  };

  const handleDelete = (id: string) => {
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = () => {
    try {
    if (selectedCustomer) {
      deleteCustomer(selectedCustomer.id);
      setSelectedCustomerId(null);
      setIsDeleteModalOpen(false);
    }
    } catch (err) { window.alert(err instanceof Error ? err.message : 'Não foi possível excluir.'); }
  };

  const totals = {
    total: customers.length,
    active: customers.filter((c: any) => c.status === 'ativo').length,
    inDebt: customers.filter((c: any) => c.pendingAmount > 0).length,
    totalPending: customers.reduce((acc: number, c: any) => acc + c.pendingAmount, 0),
    farmaciaPopular: customers.filter((c: any) => c.isFarmaciaPopular).length
  };

  return (
    <div className="space-y-6">
      {!selectedCustomer ? (
        <>
          {/* Header & Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
             <div className="md:col-span-2 lg:col-span-1 flex flex-col justify-center">
                <h2 className="text-2xl font-bold text-gray-900">Gestão de Clientes</h2>
                <p className="text-sm text-gray-500">Cadastro, histórico e controle de débitos</p>
             </div>
             <div className="card p-4 flex items-center gap-3">
                <div className="p-2 bg-gray-50 text-gray-400 rounded-lg">
                  <Users size={20} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Total Clientes</p>
                  <h4 className="text-lg font-bold">{totals.total}</h4>
                </div>
             </div>
             <div className="card p-4 flex items-center gap-3">
                <div className="p-2 bg-orange-50 text-orange-600 rounded-lg">
                  <DollarSign size={20} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Total em Aberto</p>
                  <h4 className="text-lg font-bold text-orange-600">{formatCurrency(totals.totalPending)}</h4>
                </div>
             </div>
             <div className="card p-4 flex items-center gap-3">
                <div className="p-2 bg-red-50 text-red-600 rounded-lg">
                  <FarmaciaPopularIcon size={20} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Farmácia Popular</p>
                  <h4 className="text-lg font-bold text-red-600">{totals.farmaciaPopular}</h4>
                </div>
             </div>
          </div>

          {/* Search Bar & Filters */}
          <div className="space-y-4">
            <div className="flex gap-4 items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                  type="text" 
                  placeholder="Pesquisar por nome, CPF, telefone ou e-mail..." 
                  className="input-field pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <button 
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={cn(
                  "btn-secondary flex items-center gap-2",
                  showAdvancedFilters && "bg-brand-50 border-brand-200 text-brand-600"
                )}
              >
                <Filter size={18} /> Filtros
              </button>
              <button 
                onClick={() => { setEditingCustomer(null); setIsAddModalOpen(true); }}
                className="btn-primary"
              >
                <Plus size={18} /> Novo Cliente
              </button>
            </div>

            {/* Quick Filter Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
               {[
                 { id: 'todos', label: 'Todos' },
                 { id: 'com_divida', label: 'Com dívida' },
                 { id: 'sem_divida', label: 'Sem dívida' },
                 { id: 'farmacia_popular', label: 'Farmácia Popular' },
                 { id: 'compra_recente', label: 'Compraram recentemente' },
                 { id: 'sem_compra_recente', label: 'Sem compra recente' },
               ].map((chip) => (
                 <button
                   key={chip.id}
                   onClick={() => setQuickFilter(chip.id as any)}
                   className={cn(
                     "px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border",
                     quickFilter === chip.id 
                       ? "bg-brand-500 text-white border-brand-600 shadow-sm" 
                       : "bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200"
                   )}
                 >
                   {chip.label}
                 </button>
               ))}
            </div>

            {/* Advanced Filters Panel */}
            <AnimatePresence>
              {showAdvancedFilters && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden no-print"
                >
                  <div className="card p-6 bg-gray-50/50 border-gray-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Status</label>
                       <select 
                         className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-bold outline-none"
                         value={filters.status}
                         onChange={(e) => setFilters({...filters, status: e.target.value})}
                       >
                         <option value="todos">Todos os Status</option>
                         <option value="ativo">Ativos</option>
                         <option value="inativo">Inativos</option>
                       </select>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Saldo Devedor</label>
                       <select 
                         className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-bold outline-none"
                         value={filters.debtStatus}
                         onChange={(e) => setFilters({...filters, debtStatus: e.target.value})}
                       >
                         <option value="todos">Todos</option>
                         <option value="com_divida">Com Dívida</option>
                         <option value="sem_divida">Sem Dívida</option>
                       </select>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Farmácia Popular</label>
                       <select 
                         className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-bold outline-none"
                         value={filters.isFP}
                         onChange={(e) => setFilters({...filters, isFP: e.target.value})}
                       >
                         <option value="todos">Todos</option>
                         <option value="sim">Sim (FP)</option>
                         <option value="nao">Não (Normal)</option>
                       </select>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Ordenar Por</label>
                       <select 
                         className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-bold outline-none"
                         value={filters.sortBy}
                         onChange={(e) => setFilters({...filters, sortBy: e.target.value})}
                       >
                         <option value="name_az">Nome (A-Z)</option>
                         <option value="highest_debt">Maior Dívida</option>
                         <option value="lowest_debt">Menor Dívida</option>
                         <option value="recent_purchase">Última Compra (Recente)</option>
                         <option value="oldest_purchase">Última Compra (Antiga)</option>
                         <option value="newest_registered">Data de Cadastro</option>
                       </select>
                    </div>

                    <div className="md:col-span-2 lg:col-span-4 flex justify-end gap-3 border-t border-gray-100 pt-4 mt-2">
                       <button 
                         onClick={() => {
                           setFilters({ status: 'todos', debtStatus: 'todos', isFP: 'todos', lastPurchase: 'todos', sortBy: 'name_az' });
                           setQuickFilter('todos');
                         }}
                         className="text-xs font-bold text-gray-500 hover:text-gray-700"
                        >Limpar Filtros</button>
                       <button 
                         onClick={() => setShowAdvancedFilters(false)}
                         className="btn-primary py-1.5 px-6 text-xs font-semibold tracking-wide"
                       >Aplicar Filtros</button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-between">
             <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
               Exibindo {filteredCustomers.length} de {customers.length} clientes
               {quickFilter !== 'todos' && ` (filtrado por ${quickFilter.replace(/_/g, ' ')})`}
             </p>
          </div>

          {/* Customer Table */}
          <div className="card shadow-sm border-gray-100">
            <TablePagination {...customerPage} />
            <div className="overflow-x-auto">
               <table className="w-full text-left">
                  <thead>
                    <tr className="bg-gray-50/50 text-gray-400 text-[10px] font-semibold tracking-wide border-b border-gray-100">
                      <th className="px-6 py-4 text-center w-16">Status</th>
                      <th className="px-6 py-4">Cliente / Tipo</th>
                      <th className="px-6 py-4">CPF / Contato</th>
                      <th className="px-6 py-4">Saldo Devedor</th>
                      <th className="px-6 py-4">Última Compra</th>
                      <th className="px-6 py-4 w-20 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-20 text-center text-gray-400 italic">
                           Nenhum cliente localizado com os filtros atuais.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.slice(customerPage.start, customerPage.end).map(customer => {
                        const lastPurchase = lastPurchaseByCustomer.get(customer.id);
                        const daysSinceLastSale = (now - (lastPurchase ?? -Infinity)) / 86400000;

                        return (
                          <tr 
                            key={customer.id} 
                            onClick={() => setSelectedCustomerId(customer.id)}
                            className="hover:bg-gray-50/50 transition-colors group cursor-pointer"
                          >
                             <td className="px-6 py-4 text-center">
                                <div className={cn(
                                  "w-2 h-2 rounded-full mx-auto",
                                  customer.status === 'ativo' ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.4)]" : "bg-gray-300"
                                )} />
                             </td>
                             <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                   <div className="w-9 h-9 rounded-full bg-brand-50 flex items-center justify-center text-brand-700 font-black text-sm border border-brand-100 uppercase">
                                     {customer.name.charAt(0)}
                                   </div>
                                   <div className="flex flex-col">
                                     <span className="font-bold text-gray-900 group-hover:text-brand-600 transition-colors uppercase text-sm leading-tight">{customer.name}</span>
                                     <div className="flex items-center gap-1.5 mt-0.5">
                                        {customer.isFarmaciaPopular ? (
                                          <span className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded flex items-center gap-1 uppercase text-[8px] font-black">
                                            <FarmaciaPopularIcon size={8} /> Farmácia Popular
                                          </span>
                                        ) : (
                                          <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded uppercase text-[8px] font-black">
                                            Cliente Normal
                                          </span>
                                        )}
                                     </div>
                                   </div>
                                </div>
                             </td>
                             <td className="px-6 py-4">
                                <div className="flex flex-col text-xs">
                                   <span className="text-gray-600 font-mono">{customer.cpf}</span>
                                   <span className="text-gray-400 flex items-center gap-1 font-medium mt-0.5"><Phone size={10} /> {customer.phone}</span>
                                </div>
                             </td>
                             <td className="px-6 py-4">
                               <div className="flex flex-col">
                                  <span className={cn(
                                    "font-black text-sm",
                                    customer.pendingAmount > 0 ? "text-red-500" : "text-gray-400"
                                  )}>
                                    {formatCurrency(customer.pendingAmount)}
                                  </span>
                                  {customer.pendingAmount > 0 && (
                                    <span className="text-[8px] font-black text-red-400 uppercase tracking-widest">Em Aberto</span>
                                  )}
                               </div>
                             </td>
                             <td className="px-6 py-4">
                                <div className="flex flex-col">
                                   <span className="text-xs font-bold text-gray-700">
                                      {lastPurchase !== undefined ? new Date(lastPurchase).toLocaleDateString('pt-BR') : 'Sem compras'}
                                   </span>
                                   {daysSinceLastSale > 60 && (
                                     <span className="text-[8px] font-black text-orange-400 uppercase tracking-widest">Sem compra recente</span>
                                   )}
                                   {daysSinceLastSale <= 30 && (
                                     <span className="text-[8px] font-black text-green-500 uppercase tracking-widest mt-0.5">Ativo Recentemente</span>
                                   )}
                                </div>
                             </td>
                             <td className="px-6 py-4">
                                <div className="flex items-center justify-center gap-2">
                                   <button className="p-1.5 text-gray-400 hover:text-brand-500 hover:bg-brand-50 rounded-lg transition-all" title="Ver Perfil">
                                      <ChevronRight size={18} />
                                   </button>
                                </div>
                             </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
               </table>
            </div>
          </div>
        </>
      ) : (
        <React.Fragment key={selectedCustomer.id}>
        <CustomerDetailView
          accountUid={system.accountUid}
          selectedCustomer={selectedCustomer}
          customerSales={customerSales}
          products={products}
          refundSale={refundSale}
          payments={payments}
          signedDebtStatements={(system.signedDebtStatements ?? []).filter((statement: SignedDebtStatement) => statement.customerId === selectedCustomer.id)}
          saveSignedDebtStatement={system.saveSignedDebtStatement}
          recipes={recipes || []}
          customers={customers}
          pharmacyName={pharmacyName}
          settings={system.settings}
          paymentAmount={paymentAmount}
          paymentMethod={paymentMethod}
          paymentError={paymentError}
          showSuccess={showSuccess}
          lastPayment={lastPayment}
          activeProfileTab={activeProfileTab}
          setSelectedCustomerId={setSelectedCustomerId}
          setPaymentAmount={setPaymentAmount}
          setPaymentMethod={setPaymentMethod}
          setShowSuccess={setShowSuccess}
          setLastPayment={setLastPayment}
          setActiveProfileTab={setActiveProfileTab}
          addRecipe={addRecipe}
          updateRecipe={updateRecipe}
          onRegisterPayment={handleRegisterPayment}
          clearPaymentError={() => setPaymentError(null)}
          onEditCustomer={() => { setEditingCustomer(selectedCustomer); setIsAddModalOpen(true); }}
          onDeleteCustomer={() => handleDelete(selectedCustomer.id)}
          onNavigateToSales={onNavigateToSales}
          onNavigateToFarmaciaPopular={onNavigateToFarmaciaPopular}
        />
        </React.Fragment>
      )}


      {/* Add/Edit Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsAddModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <h3 className="text-xl font-bold">{editingCustomer ? 'Editar Cliente' : 'Novo Cliente'}</h3>
                <button 
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleSaveCustomer} className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Nome Completo</label>
                    <input name="name" defaultValue={editingCustomer?.name} required className="input-field" placeholder="Ex: João da Silva" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Apelido</label>
                    <input name="apelido" defaultValue={editingCustomer?.apelido} className="input-field" placeholder="Ex: Joãozinho" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">CPF</label>
                    <input
                      name="cpf"
                      defaultValue={formatCpf(editingCustomer?.cpf || '')}
                      className="input-field"
                      placeholder="000.000.000-00"
                      inputMode="numeric"
                      maxLength={14}
                      onChange={(event) => {
                        event.currentTarget.value = formatCpf(event.currentTarget.value);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Telefone</label>
                    <input
                      name="phone"
                      defaultValue={formatPhone(editingCustomer?.phone || editingCustomer?.whatsapp || '')}
                      className="input-field"
                      placeholder="(00) 00000-0000"
                      inputMode="numeric"
                      maxLength={15}
                      onChange={(event) => {
                        event.currentTarget.value = formatPhone(event.currentTarget.value);
                      }}
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Observação</label>
                    <textarea
                      name="observacao"
                      defaultValue={editingCustomer?.observacao}
                      className="input-field min-h-24 resize-none"
                      placeholder="Observações sobre o cliente"
                    />
                  </div>
                </div>

                <fieldset className="min-w-0">
                  <legend className="mb-3 text-xs font-bold uppercase text-gray-500">Endereço</legend>
                  {editingCustomer?.address && !editingCustomer.addressDetails && (
                    <p className="mb-3 text-xs text-gray-600">O endereço anterior aparece em Rua ou localidade. Você pode distribuí-lo entre os campos.</p>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {addressFields.map((field) => (
                      <label key={field.name} className={cn('min-w-0 space-y-1 text-xs font-bold uppercase text-gray-500', 'width' in field ? field.width : field.name === 'city' || field.name === 'cep' ? 'sm:col-span-2' : '')}>
                        {field.label}
                        <input
                          name={field.name}
                          className="input-field w-full font-normal normal-case"
                          placeholder={field.placeholder}
                          defaultValue={editingCustomer
                            ? editingCustomer.addressDetails?.[field.name] ?? (field.name === 'street' ? editingCustomer.address : '')
                            : 'defaultValue' in field ? field.defaultValue : ''}
                          inputMode={field.name === 'cep' ? 'numeric' : undefined}
                          maxLength={field.name === 'cep' ? 9 : field.name === 'state' ? 2 : undefined}
                          pattern={field.name === 'cep' ? '[0-9]{5}-[0-9]{3}' : undefined}
                          onChange={event => {
                            if (field.name === 'cep') event.currentTarget.value = formatCep(event.currentTarget.value);
                            if (field.name === 'state') event.currentTarget.value = event.currentTarget.value.toUpperCase();
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="p-4 bg-red-50 rounded-xl border border-red-100 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FarmaciaPopularIcon size={20} />
                      <div>
                        <p className="text-sm font-bold text-gray-900">Participa da Farmácia Popular?</p>
                        <p className="text-[10px] text-gray-500 uppercase tracking-widest font-medium">Controle de medicamentos do governo</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        name="isFarmaciaPopular" 
                        defaultChecked={editingCustomer?.isFarmaciaPopular} 
                        className="sr-only peer" 
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-red-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-600"></div>
                    </label>
                  </div>
                  <p className="text-[10px] text-red-600 italic">
                    * Marque esta opção para incluir o cliente no controle da Farmácia Popular e habilitar esta forma de pagamento nas vendas.
                  </p>
                </div>

                <div className="flex gap-3 justify-end pt-4">
                  <button type="button" onClick={() => setIsAddModalOpen(false)} className="btn-secondary">Cancelar</button>
                  <button type="submit" className="btn-primary min-w-32">Salvar Cliente</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {isDeleteModalOpen && selectedCustomer && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsDeleteModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden"
            >
              <div className="p-8 text-center space-y-6">
                <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto ring-8 ring-red-50">
                  <Trash2 size={40} />
                </div>
                
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-gray-900 tracking-tight">Excluir Cliente?</h3>
                  <p className="text-sm text-gray-500 leading-relaxed px-4">
                    Tem certeza que deseja excluir <strong>{selectedCustomer.name}</strong>? Esta ação é irreversível e removerá todo o histórico de compras e débitos.
                  </p>
                </div>

                <div className="pt-4 flex flex-col gap-3">
                  <button 
                    onClick={confirmDelete}
                    className="w-full py-4 bg-red-600 text-white rounded-2xl font-semibold tracking-wide hover:bg-red-700 transition-all shadow-lg shadow-red-200"
                  >
                    Sim, Excluir Agora
                  </button>
                  <button 
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="w-full py-4 text-gray-500 font-bold hover:text-gray-700 transition-colors"
                  >
                    Não, Manter Cliente
                  </button>
                </div>
              </div>
              <div className="p-4 bg-gray-50 border-t border-gray-100 italic text-[10px] text-gray-400 text-center">
                <AlertCircle size={10} className="inline mr-1" /> Recomenda-se apenas desativar o cliente se houver histórico financeiro.
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
