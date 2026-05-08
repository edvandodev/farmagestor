import React, { useState } from 'react';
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
  ArrowUpRight,
  TrendingUp,
  X,
  ShoppingCart,
  CheckCircle2,
  Filter,
  ArrowDownCircle,
  Coins,
  Printer,
  FileText,
  Eye,
  Download,
  AlertCircle,
  FileBadge,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency, parseBRLCashInput } from '../lib/utils';
import { Customer, CustomerPayment } from '../types';
import PixIcon from '../components/PixIcon';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';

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

export default function Customers({ 
  system, 
  selectedCustomerId, 
  setSelectedCustomerId 
}: { 
  system: any, 
  selectedCustomerId: string | null, 
  setSelectedCustomerId: (id: string | null) => void 
}) {
  const { customers, sales, customerPayments, recipes, registerCustomerPayment, addCustomer, updateCustomer, deleteCustomer } = system;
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
  const [historyFilter, setHistoryFilter] = useState<'Todos' | 'Compras' | 'Pagamentos' | 'Pendentes'>('Pendentes');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeProfileTab, setActiveProfileTab] = useState<'geral' | 'farmacia_popular'>('geral');

  const selectedCustomer = selectedCustomerId ? customers.find((c: any) => c.id === selectedCustomerId) : null;

  const filteredCustomers = customers.filter((c: Customer) => {
    // Basic search
    const matchesSearch = 
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      (c.apelido?.toLowerCase().includes(searchTerm.toLowerCase())) ||
      c.cpf.includes(searchTerm) || 
      c.phone.includes(searchTerm) ||
      (c.observacao?.toLowerCase().includes(searchTerm.toLowerCase()));

    if (!matchesSearch) return false;

    // Quick filters
    const lastSale = sales.filter((s: any) => s.customerId === c.id).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    const daysSinceLastSale = lastSale ? (new Date().getTime() - new Date(lastSale.date).getTime()) / (1000 * 3600 * 24) : Infinity;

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
      if (filters.lastPurchase === 'none' && lastSale) return false;
    }

    return true;
  }).sort((a: Customer, b: Customer) => {
    switch (filters.sortBy) {
      case 'name_az': return a.name.localeCompare(b.name);
      case 'highest_debt': return b.pendingAmount - a.pendingAmount;
      case 'lowest_debt': return a.pendingAmount - b.pendingAmount;
      case 'recent_purchase': {
        const lastA = sales.filter((s: any) => s.customerId === a.id).sort((x: any, y: any) => new Date(y.date).getTime() - new Date(x.date).getTime())[0];
        const lastB = sales.filter((s: any) => s.customerId === b.id).sort((x: any, y: any) => new Date(y.date).getTime() - new Date(x.date).getTime())[0];
        return (new Date(lastB?.date || 0).getTime()) - (new Date(lastA?.date || 0).getTime());
      }
      case 'oldest_purchase': {
        const lastA = sales.filter((s: any) => s.customerId === a.id).sort((x: any, y: any) => new Date(y.date).getTime() - new Date(x.date).getTime())[0];
        const lastB = sales.filter((s: any) => s.customerId === b.id).sort((x: any, y: any) => new Date(y.date).getTime() - new Date(x.date).getTime())[0];
        return (new Date(lastA?.date || 0).getTime()) - (new Date(lastB?.date || 0).getTime());
      }
      case 'newest_registered': return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      default: return 0;
    }
  });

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
    if (!selectedCustomer) return;
    
    if (!paymentMethod) {
      setPaymentError('Selecione a forma de pagamento');
      return;
    }

    const paymentAmountValue = parseBRLCashInput(paymentAmount);

    if (!paymentAmount || paymentAmountValue <= 0) {
      setPaymentError('Informe um valor válido');
      return;
    }

    const payment = registerCustomerPayment(selectedCustomer.id, paymentAmountValue, paymentMethod);
    if (payment) {
      setPaymentAmount('');
      setPaymentMethod(null);
      setLastPayment(payment);
      setShowSuccess(true);
    }
  };

  const handleSaveCustomer = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const customerData = {
      name: formData.get('name') as string,
      apelido: formData.get('apelido') as string,
      cpf: formatCpf(formData.get('cpf') as string),
      phone: formatPhone(formData.get('phone') as string),
      observacao: formData.get('observacao') as string,
      address: formData.get('address') as string,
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
    if (selectedCustomer) {
      deleteCustomer(selectedCustomer.id);
      setSelectedCustomerId(null);
      setIsDeleteModalOpen(false);
    }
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
                         className="btn-primary py-1.5 px-6 text-xs font-black uppercase tracking-widest"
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
            <div className="overflow-x-auto">
               <table className="w-full text-left">
                  <thead>
                    <tr className="bg-gray-50/50 text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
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
                      filteredCustomers.map((customer: Customer) => {
                        const lastSale = sales.filter((s: any) => s.customerId === customer.id).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                        const daysSinceLastSale = lastSale ? (new Date().getTime() - new Date(lastSale.date).getTime()) / (1000 * 3600 * 24) : Infinity;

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
                                      {lastSale ? new Date(lastSale.date).toLocaleDateString('pt-BR') : 'Sem compras'}
                                   </span>
                                   {daysSinceLastSale > 60 && (
                                     <span className="text-[8px] font-black text-orange-400 uppercase tracking-widest">Sem compra recente</span>
                                   )}
                                   {lastSale && daysSinceLastSale <= 30 && (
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
        /* Profile Detail View */
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          {/* Profile Header */}
          <div className="flex items-center justify-between">
            <button 
              onClick={() => setSelectedCustomerId(null)}
              className="flex items-center gap-2 text-gray-500 hover:text-brand-600 transition-colors"
            >
              <ChevronRight className="rotate-180" size={18} /> Voltar para Lista
            </button>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => { setEditingCustomer(selectedCustomer); setIsAddModalOpen(true); }}
                className="btn-secondary"
              >
                Editar Perfil
              </button>
              <button 
                onClick={() => handleDelete(selectedCustomer.id)}
                className="btn-secondary text-red-600 hover:bg-red-50"
              >
                Excluir Cliente
              </button>
            </div>
          </div>

            {/* Profile Navigation Tabs (Unified Header) */}
            <div className="flex border-b border-gray-100 bg-white sticky top-0 z-10">
              <button 
                onClick={() => setActiveProfileTab('geral')}
                className={cn(
                  "px-6 py-4 text-xs font-bold transition-all border-b-2",
                  activeProfileTab === 'geral' ? "border-brand-600 text-brand-600" : "border-transparent text-gray-400 hover:text-gray-600"
                )}
              >
                Geral & Histórico
              </button>
              {selectedCustomer.isFarmaciaPopular && (
                <button 
                  onClick={() => setActiveProfileTab('farmacia_popular')}
                  className={cn(
                    "px-6 py-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2",
                    activeProfileTab === 'farmacia_popular' ? "border-red-600 text-red-600" : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <FarmaciaPopularIcon size={14} />
                  Farmácia Popular
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6 overflow-y-auto max-h-[calc(100vh-200px)]">
              {activeProfileTab === 'geral' ? (
                <>
                  {/* Left Column (Info) */}
                  <div className="space-y-6">
               <div className="card p-4 flex flex-col items-center text-center">
                  <div className="w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 text-2xl font-bold mb-3 ring-4 ring-white shadow-sm shrink-0">
                    {selectedCustomer.name.charAt(0)}
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 leading-tight">{selectedCustomer.name}</h3>
                  {selectedCustomer.apelido && (
                    <p className="text-xs font-bold text-brand-600 mt-1">{selectedCustomer.apelido}</p>
                  )}
                  <p className="text-[10px] text-gray-400 uppercase tracking-widest mt-1 mb-4">Desde {new Date(selectedCustomer.createdAt).toLocaleDateString('pt-BR')}</p>
                  
                  <div className="w-full pt-4 border-t border-gray-100 space-y-2">
                     <div className="flex items-center gap-2 text-xs text-gray-600">
                        <Phone size={14} className="text-brand-600 shrink-0" /> {selectedCustomer.phone}
                     </div>
                     <div className="flex items-start gap-2 text-xs text-gray-600 text-left">
                        <MapPin size={14} className="text-brand-600 shrink-0 mt-0.5" /> <span className="leading-tight">{selectedCustomer.address}</span>
                     </div>
                     {selectedCustomer.observacao && (
                       <div className="rounded-lg bg-gray-50 p-2 text-left text-xs text-gray-600 leading-relaxed">
                         {selectedCustomer.observacao}
                       </div>
                     )}
                  </div>

                  {selectedCustomer.isFarmaciaPopular && (
                    <div className="mt-4 pt-4 border-t border-gray-100 w-full space-y-4">
                       <div className="flex items-center gap-2">
                          <FarmaciaPopularIcon size={16} />
                          <h4 className="text-[10px] font-black uppercase text-red-700 tracking-wider">Farmácia Popular</h4>
                       </div>
                       <div className="space-y-2 text-left">
                          <div className="flex justify-between text-[10px]">
                             <span className="text-gray-500 font-bold uppercase">Status FP:</span>
                             <span className="font-black text-green-600 uppercase">Ativo</span>
                          </div>
                          <div className="flex justify-between text-[10px]">
                             <span className="text-gray-500 font-bold uppercase">Receitas:</span>
                             <span className="font-black text-gray-900">{system.recipes?.filter((r: any) => r.customerId === selectedCustomer.id).length || 0}</span>
                          </div>
                       </div>
                    </div>
                  )}
               </div>

               <div className="card overflow-hidden">
                  <div className="p-4 bg-orange-600 text-white">
                      <p className="text-orange-100 text-[10px] font-black uppercase tracking-widest mb-1">Dívida Atual</p>
                      <h4 className="text-2xl font-black">
                        {formatCurrency(
                          customerSales
                            .filter((s: any) => s.paymentMethod === 'Fiado' && s.status !== 'pago')
                            .reduce((acc: number, s: any) => acc + (s.remainingAmount !== undefined ? s.remainingAmount : s.total), 0)
                        )}
                      </h4>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Formas de Pagamento</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2">
                        {[
                          { id: 'Dinheiro', icon: Coins, label: 'Dinheiro' },
                          { id: 'Pix', icon: PixIcon, label: 'Pix' },
                          { id: 'Débito', icon: CreditCard, label: 'Débito' },
                          { id: 'Crédito', icon: CreditCard, label: 'Crédito' }
                        ].map((method) => (
                          <button
                            key={method.id}
                            onClick={() => setPaymentMethod(method.id as any)}
                            className={cn(
                              "flex flex-col items-center justify-center py-2 px-1 rounded-xl border-2 transition-all gap-1",
                              paymentMethod === method.id 
                                ? "bg-green-50 border-green-600 text-green-700 shadow-sm" 
                                : "bg-white border-gray-100 text-gray-500 hover:border-gray-200"
                            )}
                          >
                            <method.icon size={16} />
                            <span className="text-[9px] font-bold uppercase">{method.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 pt-2 border-t border-gray-50">
                      <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Registrar Recebimento</label>
                      <div className="flex gap-2">
                        <MoneyInput
                          value={paymentAmount}
                          onValueChange={(digits) => setPaymentAmount(digits)}
                          wrapperClassName="flex-1"
                          symbolClassName="left-3 text-gray-400 text-xs font-bold font-mono"
                          className="input-field pl-8 py-2 text-sm font-bold"
                          placeholder="0,00"
                        />
                        <button 
                          onClick={handleRegisterPayment}
                          className="btn-primary py-2 px-4 text-xs font-black uppercase tracking-widest"
                        >Receber</button>
                      </div>
                      {paymentError && (
                        <p className="text-[10px] text-red-600 font-bold mt-2 animate-in fade-in slide-in-from-top-1">
                          {paymentError}
                        </p>
                      )}
                    </div>
                  </div>
               </div>
            </div>

            {/* Payment Receipt Modal */}
            <AnimatePresence>
              {showSuccess && lastPayment && (
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md no-print"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setShowSuccess(false);
                  }}
                >
                  <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden text-center"
                  >
                    <div className="p-8 space-y-6">
                      <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle2 size={48} />
                      </div>
                      
                      <div className="space-y-2">
                        <h2 className="text-2xl font-black text-gray-900 tracking-tight">Pagamento Recebido!</h2>
                        <p className="text-xs text-gray-500">Comprovante gerado com sucesso para o recebimento <strong>#{lastPayment.id}</strong></p>
                      </div>

                      {/* Receipt Layout */}
                      <div className="card p-6 bg-white border-dashed border-2 shadow-none font-mono text-[10px] text-left space-y-2">
                        <div className="text-center border-b border-gray-100 pb-3 mb-3">
                          <h3 className="text-sm font-black tracking-tight">{pharmacyName}</h3>
                          <p className="text-[8px] text-gray-400 uppercase tracking-widest mt-1 italic">Comprovante de Recebimento</p>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-gray-500">CLIENTE:</span>
                            <span className="font-bold">{lastPayment.clientName}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">VALOR RECEBIDO:</span>
                            <span className="font-bold">{formatCurrency(lastPayment.amount)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">FORMA PAGTO:</span>
                            <span className="font-bold uppercase">{lastPayment.paymentMethod}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">DATA/HORA:</span>
                            <span className="font-bold">{new Date(lastPayment.date).toLocaleString('pt-BR')}</span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-gray-100 space-y-1">
                          <div className="flex justify-between">
                            <span className="text-gray-500">DÍVIDA ANTERIOR:</span>
                            <span className="font-bold">{formatCurrency(lastPayment.previousDebt)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">DÍVIDA RESTANTE:</span>
                            <span className="font-bold text-brand-600">{formatCurrency(lastPayment.remainingDebt)}</span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-gray-100 space-y-1 text-[8px] text-gray-500 italic">
                          {lastPayment.affectedSales && lastPayment.affectedSales.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-bold border-b border-gray-50 mb-1">Dívidas Abatidas:</p>
                              {lastPayment.affectedSales.map(sale => (
                                <div key={sale.saleId} className="flex justify-between">
                                  <span>Venda #{sale.saleId}</span>
                                  <span>{formatCurrency(sale.amountApplied)} ({sale.newStatus})</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 mt-3 border-t border-dotted border-gray-200 text-center">
                          <span className={cn(
                            "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest",
                            lastPayment.remainingDebt === 0 ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
                          )}>
                            {lastPayment.remainingDebt === 0 ? 'Dívida Quitada' : 'Pagamento Parcial'}
                          </span>
                        </div>

                        <div className="pt-4 text-center text-[8px] text-gray-400 uppercase leading-tight">
                           Operador: {lastPayment.operator}<br/>
                           ESTE DOCUMENTO NÃO POSSUI VALOR FISCAL
                        </div>
                      </div>

                      <div className="flex flex-col gap-3">
                        <button 
                          onClick={() => window.print()}
                          className="btn-primary py-4 flex items-center justify-center gap-2"
                        >
                          <Printer size={18} /> Imprimir Comprovante
                        </button>
                        <div className="grid grid-cols-2 gap-3">
                          <button 
                            onClick={() => setShowSuccess(false)}
                            className="btn-secondary text-xs"
                          >Novo Recebimento</button>
                          <button 
                            onClick={() => setShowSuccess(false)}
                            className="btn-secondary text-xs"
                          >Voltar</button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* Print-only Customer Payment Receipt */}
            {lastPayment && (
              <div className="hidden print-only fixed inset-0 bg-white z-[9999] p-8 font-mono text-[10px] leading-relaxed">
                 <div className="max-w-[80mm] mx-auto space-y-4">
                    <div className="text-center border-b border-gray-300 pb-4 mb-4">
                      <h2 className="text-base font-black tracking-tight uppercase">{pharmacyName}</h2>
                      <p className="text-[8px] text-gray-500">{system.settings?.cnpj ? `CNPJ: ${system.settings.cnpj}` : 'Farmácia familiar'}</p>
                      <p className="text-[8px] text-gray-500">{system.settings?.address || 'Endereço não configurado'}</p>
                      <p className="text-[8px] text-gray-500">{system.settings?.phone ? `Tel: ${system.settings.phone}` : 'Telefone não configurado'}</p>
                      
                      <div className="mt-4 pt-2 border-t border-gray-200">
                        <p className="font-black text-sm uppercase tracking-widest">Comprovante de Recebimento</p>
                        <p className="text-[8px] text-gray-400">Recibo #{lastPayment.id}</p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between gap-4">
                        <span className="shrink-0 uppercase">Data/Hora:</span>
                        <span className="font-bold text-right">{new Date(lastPayment.date).toLocaleString('pt-BR')}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="shrink-0 uppercase">Operador:</span>
                        <span className="font-bold text-right">{lastPayment.operator}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="shrink-0 uppercase">Cliente:</span>
                        <span className="font-bold text-right">{lastPayment.clientName}</span>
                      </div>
                    </div>

                    <div className="py-2 border-y border-dashed border-gray-300 space-y-1">
                      <div className="flex justify-between text-xs font-black">
                        <span className="uppercase">Valor Recebido:</span>
                        <span>{formatCurrency(lastPayment.amount)}</span>
                      </div>
                      <div className="flex justify-between uppercase">
                        <span>Forma Pagto:</span>
                        <span className="font-bold">{lastPayment.paymentMethod}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between uppercase">
                        <span>Dívida Anterior:</span>
                        <span>{formatCurrency(lastPayment.previousDebt)}</span>
                      </div>
                      <div className="flex justify-between font-black uppercase">
                        <span>Dívida Restante:</span>
                        <span>{formatCurrency(lastPayment.remainingDebt)}</span>
                      </div>
                    </div>

                    {lastPayment.affectedSales && lastPayment.affectedSales.length > 0 && (
                      <div className="pt-2 border-t border-gray-300 space-y-1 text-[8px]">
                        <p className="font-bold border-b border-gray-200 pb-0.5 mb-1 uppercase">Dívidas Abatidas:</p>
                        {lastPayment.affectedSales.map(sale => (
                          <div key={sale.saleId} className="flex justify-between">
                            <span>Venda #{sale.saleId}</span>
                            <span>{formatCurrency(sale.amountApplied)} ({sale.newStatus})</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="py-4 text-center border-t border-dotted border-gray-300">
                      <p className="font-black text-[11px] uppercase tracking-widest border border-black inline-block px-4 py-1">
                        {lastPayment.remainingDebt === 0 ? 'Dívida Quitada' : 'Pagamento Parcial'}
                      </p>
                    </div>

                    <div className="pt-6 text-center text-[7px] text-gray-500 uppercase space-y-1">
                      <p>Obrigado pela preferência!</p>
                      <p className="font-black">Este documento não possui valor fiscal</p>
                      <p>Comprovante interno de recebimento</p>
                    </div>
                 </div>
              </div>
            )}

            {/* Main Content Area (History) */}
            <div className="lg:col-span-2 space-y-6">
               <div className="grid grid-cols-2 gap-4">
                 <div className="card p-4">
                    <p className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1">Total Comprado</p>
                    <h4 className="text-xl font-bold">{formatCurrency(customerSales.reduce((acc: number, s: any) => acc + s.total, 0))}</h4>
                 </div>
                 <div className="card p-4">
                    <p className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1">Total Pago</p>
                    <h4 className="text-xl font-bold text-green-600">{formatCurrency(payments.reduce((acc: number, p: any) => acc + p.amount, 0))}</h4>
                 </div>
               </div>

               <div className="card">
                  <div className="p-6 border-b border-gray-100 space-y-4">
                     <div className="flex items-center justify-between">
                        <h4 className="font-bold">Histórico Unificado</h4>
                        <Filter size={16} className="text-gray-400" />
                     </div>
                     <div className="flex gap-2 pb-1 overflow-x-auto no-scrollbar">
                        {['Pendentes', 'Todos', 'Compras', 'Pagamentos'].map((filter: any) => (
                          <button
                            key={filter}
                            onClick={() => setHistoryFilter(filter)}
                            className={cn(
                              "px-3 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap",
                              historyFilter === filter 
                                ? "bg-brand-600 text-white shadow-md shadow-brand-200" 
                                : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                            )}
                          >
                            {filter}
                          </button>
                        ))}
                     </div>
                  </div>
                  <div className="divide-y divide-gray-100 overflow-y-auto max-h-[600px]">
                    {(() => {
                      const historyItems = [
                        ...customerSales.map((s: any) => ({ ...s, type: 'compra' })),
                        ...payments.map((p: any) => ({ ...p, type: 'pagamento' }))
                      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

                      const filteredItems = historyItems.filter(item => {
                        if (historyFilter === 'Todos') return true;
                        if (historyFilter === 'Compras') return item.type === 'compra';
                        if (historyFilter === 'Pagamentos') return item.type === 'pagamento';
                        if (historyFilter === 'Pendentes') {
                          return item.type === 'compra' && 
                                 item.paymentMethod === 'Fiado' && 
                                 (item.remainingAmount === undefined ? (item.status === 'pendente' || item.status === 'pago_parcial') : item.remainingAmount > 0);
                        }
                        return true;
                      });

                      if (filteredItems.length === 0) {
                        return (
                          <div className="p-12 text-center text-gray-400 italic">
                            {historyFilter === 'Pendentes' ? 'Nenhuma dívida pendente.' : 'Nenhum registro encontrado para este filtro.'}
                          </div>
                        );
                      }

                      return filteredItems.map((item: any) => (
                        <div key={item.id} className="p-6 hover:bg-gray-50 transition-colors">
                          {item.type === 'compra' ? (
                            <div className="flex items-start justify-between gap-4">
                               <div className="flex gap-4">
                                  <div className={cn(
                                    "p-3 rounded-xl h-fit",
                                    item.paymentMethod === 'Farmácia Popular' ? "bg-red-50 text-red-600" :
                                    item.status === 'pago' ? "bg-green-50 text-green-600" : "bg-orange-50 text-orange-600"
                                  )}>
                                    {item.paymentMethod === 'Farmácia Popular' ? <FarmaciaPopularIcon size={24} /> : <ShoppingCart size={24} />}
                                  </div>
                                  <div>
                                    <h5 className="font-bold text-gray-900 text-lg leading-tight">
                                      {item.items[0]?.productName}
                                      {item.items.length > 1 && ` + ${item.items.length - 1} ${item.items.length - 1 === 1 ? 'item' : 'itens'}`}
                                    </h5>
                                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5 flex-wrap">
                                      <span className="font-medium text-gray-700">
                                        {item.items.reduce((acc: number, entry: any) => acc + entry.quantity, 0)} {item.items.reduce((acc: number, entry: any) => acc + entry.quantity, 0) === 1 ? 'unidade' : 'unidades'}
                                      </span>
                                      <span className="text-gray-300">•</span>
                                      <span>Venda #{item.id}</span>
                                      <span className="text-gray-300">•</span>
                                      <span>{new Date(item.date).toLocaleDateString('pt-BR')}</span>
                                      <span className="text-gray-300">•</span>
                                      <span>{item.responsible}</span>
                                      <span className="text-gray-300">•</span>
                                      {item.paymentMethod === 'Farmácia Popular' ? (
                                        <span className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded font-black flex items-center gap-1 uppercase text-[8px]">
                                          <FarmaciaPopularIcon size={8} /> Farmácia Popular
                                        </span>
                                      ) : (
                                        <span className="capitalize">{item.paymentMethod}</span>
                                      )}
                                    </p>
                                  </div>
                               </div>
                               <div className="text-right flex flex-col items-end">
                                  {historyFilter === 'Pendentes' ? (
                                    <div className="flex flex-col items-end gap-1">
                                      <p className="text-xl font-black text-gray-900 leading-none mb-1">
                                        {formatCurrency(item.remainingAmount !== undefined ? item.remainingAmount : (item.total - (item.paidAmount || 0)))}
                                      </p>
                                      <span className={cn(
                                        "px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest",
                                        item.status === 'pago_parcial' ? "bg-blue-100 text-blue-700" : "bg-orange-100 text-orange-700"
                                      )}>
                                        {item.status === 'pago_parcial' ? 'Parcial' : 'Pendente'}
                                      </span>
                                    </div>
                                  ) : (
                                    <>
                                      <p className="text-xl font-black text-gray-900 leading-none mb-2">{formatCurrency(item.total)}</p>
                                      <span className={cn(
                                        "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                                        item.status === 'pago' ? "bg-green-100 text-green-700" : 
                                        item.status === 'pago_parcial' ? "bg-blue-100 text-blue-700" :
                                        item.status === 'cancelado' ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"
                                      )}>
                                        {item.status === 'pago_parcial' ? 'Pago Parcial' : 
                                         item.status === 'pendente' ? 'Pendente' : item.status}
                                      </span>
                                    </>
                                  )}
                               </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-4">
                               <div className="flex gap-4">
                                  <div className="p-3 bg-green-50 text-green-600 rounded-xl h-fit">
                                    <ArrowDownCircle size={24} />
                                  </div>
                                  <div>
                                    <h5 className="font-bold text-gray-900 text-lg leading-tight">Pagamento recebido</h5>
                                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
                                      <span>{new Date(item.date).toLocaleDateString('pt-BR')}</span>
                                      <span className="text-gray-300">•</span>
                                      <span>{item.paymentMethod}</span>
                                      {item.notes && (
                                        <>
                                          <span className="text-gray-300">•</span>
                                          <span>{item.notes}</span>
                                        </>
                                      )}
                                    </p>
                                    <div className="mt-2 flex items-center gap-2">
                                       <span className={cn(
                                         "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border",
                                         item.status === 'pago' 
                                           ? "bg-green-50 text-green-600 border-green-100" 
                                           : "bg-blue-50 text-blue-600 border-blue-100"
                                       )}>
                                          <CheckCircle2 size={10} /> {item.status === 'pago' ? 'Dívida quitada' : 'Pagamento parcial'}
                                       </span>
                                       <button 
                                          onClick={() => {
                                            setLastPayment(item);
                                            setTimeout(() => window.print(), 100);
                                          }}
                                          className="text-[10px] font-bold text-brand-600 hover:underline flex items-center gap-1"
                                       >
                                          <Printer size={10} /> Re-imprimir
                                       </button>
                                    </div>
                                  </div>
                               </div>
                               <div className="text-right flex flex-col items-end">
                                  <p className="text-xl font-black text-green-600 leading-none mb-2">+{formatCurrency(item.amount)}</p>
                                  <span className={cn(
                                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                                    item.status === 'pago' ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
                                  )}>
                                    {item.status === 'pago' ? 'Pago' : 'Parcial'}
                                  </span>
                               </div>
                            </div>
                          )}
                        </div>
                      ));
                    })()}
                  </div>
               </div>
            </div>
               </>
              ) : (
                /* Farmacia Popular View */
                <div className="lg:col-span-3 space-y-6">
                  {/* FP Header Stats */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="card p-4 border-l-4 border-l-red-500">
                      <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Status Programa</p>
                      <span className="text-xs font-bold flex items-center gap-1.5 text-red-600">
                        <FarmaciaPopularIcon size={12} /> Ativo no Programa
                      </span>
                    </div>
                    <div className="card p-4">
                      <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Total Receitas</p>
                      <h4 className="text-xl font-black text-gray-900">{recipes?.filter((r: any) => r.clientId === selectedCustomer.id).length || 0}</h4>
                    </div>
                    <div className="card p-4 text-brand-600">
                      <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Receitas Válidas</p>
                      <h4 className="text-xl font-black">{recipes?.filter((r: any) => r.clientId === selectedCustomer.id && r.status === 'valida').length || 0}</h4>
                    </div>
                    <div className="card p-4 text-orange-600">
                      <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Vencendo / Vencidas</p>
                      <h4 className="text-xl font-black">
                        {recipes?.filter((r: any) => r.clientId === selectedCustomer.id && (r.status === 'vencendo' || r.status === 'vencida')).length || 0}
                      </h4>
                    </div>
                  </div>

                  {/* Attachment Section */}
                  <div className="card overflow-hidden">
                    <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                      <div className="flex items-center gap-2">
                        <FileBadge className="text-brand-600" size={18} />
                        <h4 className="font-bold text-sm">Receitas Anexadas</h4>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {recipes?.filter((r: any) => r.clientId === selectedCustomer.id).length > 0 ? (
                        recipes.filter((r: any) => r.clientId === selectedCustomer.id).map((recipe: any) => (
                          <div key={recipe.id} className="p-4 hover:bg-gray-50 transition-colors">
                            <div className="flex items-center justify-between">
                              <div className="flex gap-4 items-start">
                                <div className="p-3 bg-brand-50 text-brand-600 rounded-xl">
                                  <FileText size={20} />
                                </div>
                                <div className="space-y-1">
                                  <p className="text-xs font-bold text-gray-900">{recipe.medication}</p>
                                  <div className="flex items-center gap-3 text-[10px] text-gray-500">
                                    <span className="flex items-center gap-1"><Calendar size={10} /> Emissão: {new Date(recipe.emissionDate).toLocaleDateString('pt-BR')}</span>
                                    <span className="flex items-center gap-1 font-bold text-gray-700"><AlertCircle size={10} /> Validade: {new Date(recipe.expirationDate).toLocaleDateString('pt-BR')}</span>
                                  </div>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className={cn(
                                      "text-[8px] font-black uppercase px-2 py-0.5 rounded-full",
                                      recipe.status === 'valida' ? "bg-green-100 text-green-700" :
                                      recipe.status === 'vencendo' ? "bg-orange-100 text-orange-700" :
                                      recipe.status === 'vencida' ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-700"
                                    )}>
                                      {recipe.status === 'valida' ? 'Válida' : recipe.status}
                                    </span>
                                    <span className="text-[10px] text-gray-400 italic">Arquivo: {recipe.attachmentName || 'sem_nome.jpg'}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {recipe.attachmentUrl && (
                                  <button 
                                    onClick={() => setPreviewUrl(recipe.attachmentUrl)}
                                    className="btn-secondary py-1 text-[10px] px-3 gap-1.5 h-8"
                                  >
                                    <Eye size={12} /> Ver Anexo
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-12 text-center text-gray-400 bg-gray-50/20">
                          <AlertCircle size={32} className="mx-auto mb-2 opacity-20" />
                          <p className="text-xs font-medium italic">Nenhuma receita anexada para este cliente.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* FP Purchase History */}
                  <div className="card overflow-hidden">
                    <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                      <div className="flex items-center gap-2">
                        <History className="text-red-500" size={18} />
                        <h4 className="font-bold text-sm">Histórico Farmácia Popular</h4>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {sales.filter((s: any) => s.customerId === selectedCustomer.id && s.paymentMethod === 'Farmácia Popular').length > 0 ? (
                        sales.filter((s: any) => s.customerId === selectedCustomer.id && s.paymentMethod === 'Farmácia Popular').map((sale: any) => (
                          <div key={sale.id} className="p-4 hover:bg-gray-50 transition-colors">
                            <div className="flex items-center justify-between">
                              <div className="flex gap-4">
                                <div className="p-2 bg-red-50 text-red-500 rounded-lg h-fit">
                                  <FarmaciaPopularIcon size={16} />
                                </div>
                                <div className="space-y-1">
                                  <p className="text-xs font-bold text-gray-900">
                                    {sale.items.map((i: any) => `${i.quantity}x ${i.productName}`).join(', ')}
                                  </p>
                                  <div className="flex items-center gap-3 text-[10px] text-gray-500">
                                    <span className="flex items-center gap-1"><Calendar size={10} /> {new Date(sale.date).toLocaleDateString('pt-BR')} • {new Date(sale.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                                    <span className="text-gray-300">|</span>
                                    <span>Resp: {sale.responsible}</span>
                                    {sale.recipeId && (
                                      <>
                                        <span className="text-gray-300">|</span>
                                        <span className="text-red-600 font-bold flex items-center gap-1"><FileText size={10} /> Receita Vinculada</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-sm font-black text-gray-900">{formatCurrency(sale.total)}</p>
                                <p className="text-[10px] text-gray-400 font-medium">Processado via MS</p>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-12 text-center text-gray-400 bg-gray-50/20">
                          <p className="text-xs font-medium italic">Nenhuma compra via Farmácia Popular registrada.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
      )}

      {/* Attachment Preview Modal */}
      <AnimatePresence>
        {previewUrl && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreviewUrl(null);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden"
            >
              <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <FileText className="text-brand-600" size={24} />
                  <h3 className="text-lg font-bold">Visualizar Anexo</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => window.open(previewUrl, '_blank')}
                    className="p-2 text-gray-400 hover:text-brand-600 transition-colors"
                    title="Abrir em Nova Aba"
                  >
                    <ArrowUpRight size={20} />
                  </button>
                  <a 
                    href={previewUrl} 
                    download 
                    className="p-2 text-gray-400 hover:text-brand-600 transition-colors"
                  >
                    <Download size={20} />
                  </a>
                  <button 
                    onClick={() => setPreviewUrl(null)}
                    className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>
              
              <div className="p-6 overflow-y-auto max-h-[80vh] flex items-center justify-center bg-gray-50">
                {previewUrl.toLowerCase().endsWith('.pdf') ? (
                  <iframe src={previewUrl} className="w-full h-[600px] rounded-xl shadow-lg border border-gray-200" />
                ) : (
                  <img src={previewUrl} alt="Anexo" className="max-w-full h-auto rounded-xl shadow-lg border border-gray-200 cursor-zoom-in" />
                )}
              </div>
              <div className="p-4 bg-gray-50 text-center">
                <p className="text-xs text-gray-500 italic flex items-center justify-center gap-1">
                  <AlertCircle size={12} /> Use os botões acima para baixar ou abrir em alta resolução.
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
                    <input name="apelido" defaultValue={editingCustomer?.apelido} className="input-field" placeholder="Ex: JoÃ£ozinho" />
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
                    <label className="text-xs font-bold text-gray-500 uppercase">ObservaÃ§Ã£o</label>
                    <textarea
                      name="observacao"
                      defaultValue={editingCustomer?.observacao}
                      className="input-field min-h-24 resize-none"
                      placeholder="ObservaÃ§Ãµes sobre o cliente"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Endereço</label>
                    <input name="address" defaultValue={editingCustomer?.address} className="input-field" placeholder="Rua, Número, Bairro, Cidade" />
                  </div>
                </div>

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
                  <h3 className="text-2xl font-black text-gray-900 tracking-tight">Excluir Cliente?</h3>
                  <p className="text-sm text-gray-500 leading-relaxed px-4">
                    Tem certeza que deseja excluir <strong>{selectedCustomer.name}</strong>? Esta ação é irreversível e removerá todo o histórico de compras e débitos.
                  </p>
                </div>

                <div className="pt-4 flex flex-col gap-3">
                  <button 
                    onClick={confirmDelete}
                    className="w-full py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg shadow-red-200"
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
