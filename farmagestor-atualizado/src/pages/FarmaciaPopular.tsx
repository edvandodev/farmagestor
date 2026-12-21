import React, { useRef, useState, useMemo } from 'react';
import { DEFAULT_MIN_STOCK } from '../lib/stock';
import * as XLSX from 'xlsx';
import { 
  Users, 
  FileText, 
  BarChart3, 
  Plus, 
  Search, 
  Calendar, 
  AlertCircle, 
  ChevronRight,
  TrendingUp,
  UserCheck,
  ClipboardList,
  Clock,
  X,
  Printer,
  FileSpreadsheet,
  Download,
  Filter,
  Eye,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency } from '../lib/utils';
import { Recipe, Customer, Sale, Product } from '../types';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';
import RecipeFormModal from '../components/RecipeFormModal';
import { RecipeAttachmentLinks } from '../components/RecipeAttachmentPreview';
import PrescriptionDetails from '../components/PrescriptionDetails';
import { countRecipeDocuments } from '../lib/recipeAttachments';
import { useToast } from '../components/ToastProvider';
import { useFocusManagement, useEscapeKey } from '../hooks/useFocusManagement';

const getRecipeClientId = (recipe: any) => recipe.clientId || recipe.customerId || '';

export default function FarmaciaPopular({ system, onNavigateToCustomer }: { system: any, onNavigateToCustomer: (id: string) => void }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'customers' | 'recipes' | 'products' | 'reports'>('overview');
  const { customers, products, sales, updateSale, addRecipe, updateRecipe, deleteRecipe, updateProduct, addProduct } = system;
  const recipes = system.recipes.filter(recipe => !recipe.customerDocuments);

  const fpCustomers = customers.filter((c: Customer) => c.isFarmaciaPopular);
  const fpSales = sales.filter((s: Sale) => s.paymentMethod === 'Farmácia Popular');
  const fpProducts = products.filter((p: Product) => p.isFarmaciaPopular);

  const renderTab = () => {
    switch (activeTab) {
      case 'overview': return <Overview fpCustomers={fpCustomers} recipes={recipes} fpSales={fpSales} setActiveTab={setActiveTab} fpProducts={fpProducts} />;
      case 'customers': return <CustomersTab fpCustomers={fpCustomers} fpSales={fpSales} recipes={recipes} system={system} onNavigateToCustomer={onNavigateToCustomer} />;
      case 'recipes': return <RecipesTab accountUid={system.accountUid} recipes={recipes} customers={fpCustomers} addRecipe={addRecipe} updateRecipe={updateRecipe} deleteRecipe={deleteRecipe} />;
      case 'products': return <ProductsTab fpProducts={fpProducts} products={products} updateProduct={updateProduct} addProduct={addProduct} />;
      case 'reports': return <ReportsTab fpSales={fpSales} updateSale={updateSale} />;
      default: return <Overview fpCustomers={fpCustomers} recipes={recipes} fpSales={fpSales} setActiveTab={setActiveTab} fpProducts={fpProducts} />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FarmaciaPopularIcon className="text-red-500" size={24} />
            Farmácia Popular
          </h2>
          <p className="text-sm text-gray-500">Controle interno de dispensações e benefícios do governo</p>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto no-scrollbar">
        {[
          { id: 'overview', label: 'Visão Geral', icon: BarChart3 },
          { id: 'customers', label: 'Clientes', icon: Users },
          { id: 'recipes', label: 'Documentos', icon: FileText },
          { id: 'products', label: 'Produtos', icon: ClipboardList },
          { id: 'reports', label: 'Relatórios', icon: ClipboardList },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "flex items-center gap-2 px-6 py-3 border-b-2 transition-all text-sm font-bold uppercase tracking-tight",
              activeTab === tab.id 
                ? "border-red-500 text-red-600 bg-red-50/50" 
                : "border-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-50"
            )}
          >
            <tab.icon size={18} />
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {renderTab()}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Overview({ fpCustomers, recipes, fpSales, setActiveTab, fpProducts }: any) {
  const financialStats = useMemo(() => {
    const totalRepasse = fpSales.reduce((acc: number, s: any) => acc + (s.total || 0), 0);
    const totalCost = fpSales.reduce((acc: number, s: any) => {
      return acc + s.items.reduce((sum: number, item: any) => sum + (item.totalCost || 0), 0);
    }, 0);
    const estimatedProfit = totalRepasse - totalCost;
    const pendingRepasse = fpSales
      .filter((s: any) => s.farmaciaPopular?.governmentPaymentStatus === 'pendente')
      .reduce((acc: number, s: any) => acc + (s.total || 0), 0);

    return {
      totalRepasse,
      totalCost,
      estimatedProfit,
      pendingRepasse
    };
  }, [fpSales]);

  const stats = [
    { label: 'Clientes FP', value: fpCustomers.length, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Produtos Ativos', value: fpProducts.length, icon: ClipboardList, color: 'text-brand-600', bg: 'bg-brand-50' },
    { label: 'Repasse Previsto', value: formatCurrency(financialStats.totalRepasse), icon: TrendingUp, color: 'text-brand-600', bg: 'bg-brand-50' },
    { label: 'Custo Total', value: formatCurrency(financialStats.totalCost), icon: AlertCircle, color: 'text-orange-600', bg: 'bg-orange-50' },
    { label: 'Lucro Estimado', value: formatCurrency(financialStats.estimatedProfit), icon: TrendingUp, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Repasse Pendente', value: formatCurrency(financialStats.pendingRepasse), icon: Clock, color: 'text-red-600', bg: 'bg-red-50' },
  ];

  const nearExpiryRecipes = recipes
    .filter((r: any) => r.status === 'vencendo' || r.status === 'vencida')
    .sort((a: any) => new Date(a.expirationDate).getTime())
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((stat, i) => (
          <div key={i} className="card p-4 flex flex-col items-center text-center">
            <div className={cn("p-2 rounded-lg mb-2", stat.bg, stat.color)}>
              <stat.icon size={20} />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest leading-tight">{stat.label}</p>
            <h4 className="text-xl font-black mt-1">{stat.value}</h4>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h4 className="font-bold flex items-center gap-2">
              <Clock size={18} className="text-orange-500" />
              Próximas Receitas a Vencer
            </h4>
            <button 
              onClick={() => setActiveTab('recipes')}
              className="text-xs font-bold text-brand-600 hover:underline"
            >Ver todas</button>
          </div>
          <div className="divide-y divide-gray-100">
            {nearExpiryRecipes.length > 0 ? nearExpiryRecipes.map((r: any) => (
              <div key={r.id} className="p-4 flex items-center justify-between hover:bg-gray-50 transition-colors">
                <div>
                  <p className="font-bold text-sm text-gray-900">{r.clientName}</p>
                  <p className="text-xs text-gray-500">{r.medicationDescription?.slice(0, 40)}...</p>
                </div>
                <div className="text-right">
                  <p className={cn(
                    "text-xs font-bold",
                    r.status === 'vencida' ? 'text-red-600' : 'text-orange-600'
                  )}>
                    {r.expirationDate ? new Date(`${r.expirationDate}T12:00:00`).toLocaleDateString('pt-BR') : 'Sem validade informada'}
                  </p>
                  <span className={cn(
                    "text-[8px] font-black uppercase px-2 py-0.5 rounded-full",
                    r.status === 'vencida' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                  )}>
                    {r.status === 'vencida' ? 'Vencida' : 'Vencendo'}
                  </span>
                </div>
              </div>
            )) : (
              <div className="p-8 text-center text-gray-400 italic text-sm">
                Nenhuma receita próxima do vencimento.
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="p-4 border-b border-gray-100 flex items-center gap-2">
            <AlertCircle size={18} className="text-red-500" />
            <h4 className="font-bold">Alertas</h4>
          </div>
          <div className="p-4 space-y-3">
            {recipes.filter((r: any) => r.status === 'vencida').length > 0 && (
              <div className="flex items-center gap-3 p-3 bg-red-50 rounded-xl border border-red-100">
                <AlertCircle className="text-red-600" size={20} />
                <p className="text-xs font-bold text-red-700">
                  Existem {recipes.filter((r: any) => r.status === 'vencida').length} receitas vencidas que precisam de renovação.
                </p>
              </div>
            )}
            {fpCustomers.filter((c: any) => !recipes.some((r: any) => getRecipeClientId(r) === c.id)).length > 0 && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-xl border border-blue-100">
                <FileText className="text-blue-600" size={20} />
                <p className="text-xs font-bold text-blue-700">
                  {fpCustomers.filter((c: any) => !recipes.some((r: any) => getRecipeClientId(r) === c.id)).length} clientes FP estão sem receitas cadastradas.
                </p>
              </div>
            )}
            <div className="flex items-center gap-3 p-3 bg-green-50 rounded-xl border border-green-100">
              <TrendingUp className="text-green-600" size={20} />
              <p className="text-xs font-bold text-green-700">
                {fpSales.length} dispensações realizadas via Farmácia Popular este mês.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h4 className="font-bold flex items-center gap-2">
            <TrendingUp size={18} className="text-purple-500" />
            Últimas Movimentações Farmácia Popular
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-400 text-[10px] font-semibold tracking-wide border-b border-gray-100">
                <th className="px-6 py-3">Data</th>
                <th className="px-6 py-3">Cliente</th>
                <th className="px-6 py-3">Produto</th>
                <th className="px-6 py-3">Quantidade</th>
                <th className="px-6 py-3">Valor</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {fpSales.slice(0, 5).map((sale: any) => (
                <tr key={sale.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 text-xs font-medium text-gray-600">
                    {new Date(sale.date).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-xs font-bold text-gray-900">{sale.customerName || sale.farmaciaPopular?.clientName || 'Consumidor'}</p>
                    <p className="text-[10px] text-gray-400">{sale.farmaciaPopular?.clientCpf || '---'}</p>
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-600">
                    {sale.items[0]?.productName} {sale.items.length > 1 && `+${sale.items.length - 1} itens`}
                  </td>
                  <td className="px-6 py-4 text-xs font-bold text-gray-900">
                    {sale.items.reduce((acc: number, item: any) => acc + item.quantity, 0)}
                  </td>
                  <td className="px-6 py-4 text-xs font-bold text-gray-900">
                    {formatCurrency(sale.total)}
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-green-100 text-green-700 text-[8px] font-black uppercase px-2 py-0.5 rounded-full">
                      PAGO
                    </span>
                  </td>
                </tr>
              ))}
              {fpSales.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-400 italic text-sm">
                    Nenhuma venda realizada via Farmácia Popular ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CustomersTab({ fpCustomers, fpSales, recipes, system, onNavigateToCustomer }: any) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = fpCustomers.filter((c: any) => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.cpf.includes(searchTerm)
  );

  return (
    <div className="space-y-6">
      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Pesquisar por nome ou CPF..." 
            className="input-field pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-semibold tracking-wide border-b border-gray-100">
              <th className="px-6 py-3">Nome</th>
              <th className="px-6 py-3">CPF / Contato</th>
              <th className="px-6 py-3 text-center">Documentos</th>
              <th className="px-6 py-3">Última Compra FP</th>
              <th className="px-6 py-3">Total Comprado (FP)</th>
              <th className="px-6 py-3 text-center">Status</th>
              <th className="px-6 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((customer: any) => {
              const customerRecipes = recipes.filter((r: any) => getRecipeClientId(r) === customer.id);
              const customerSales = fpSales.filter((s: any) => s.customerId === customer.id);
              const isExpanded = expandedId === customer.id;
              const lastSale = customerSales[0];
              const totalAmount = customerSales.reduce((acc: number, s: any) => acc + s.total, 0);

              let status: any = { label: 'Ativo', class: 'bg-green-100 text-green-700' };
              if (customerRecipes.length === 0) status = { label: 'Sem Receita', class: 'bg-blue-100 text-blue-700' };
              else if (customerRecipes.some((r: any) => r.status === 'vencida')) status = { label: 'Receita Vencida', class: 'bg-red-100 text-red-700' };
              else if (customerRecipes.some((r: any) => r.status === 'vencendo')) status = { label: 'Receita Vencendo', class: 'bg-orange-100 text-orange-700' };

              return (
                <React.Fragment key={customer.id}>
                  <tr 
                    className={cn("transition-colors cursor-pointer", isExpanded ? "bg-gray-50" : "hover:bg-gray-50")}
                    onClick={() => onNavigateToCustomer(customer.id)}
                  >
                    <td className="px-6 py-4">
                      <p className="text-xs font-bold text-gray-900 group-hover:text-brand-600">{customer.name}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs text-gray-900">{customer.cpf}</p>
                      <p className="text-[10px] text-gray-400">{customer.phone}</p>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="text-xs font-bold text-gray-900">{countRecipeDocuments(customerRecipes)}</span>
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-500 italic">
                      {lastSale ? new Date(lastSale.date).toLocaleDateString('pt-BR') : '---'}
                    </td>
                    <td className="px-6 py-4 text-xs font-bold text-gray-900">
                      {formatCurrency(totalAmount)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={cn("text-[8px] font-black uppercase px-2 py-0.5 rounded-full", status.class)}>
                        {status.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateToCustomer(customer.id);
                          }}
                          className="p-1.5 text-gray-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-all"
                          title="Ver Perfil Completo"
                        >
                          <Eye size={16} />
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedId(isExpanded ? null : customer.id);
                          }}
                          aria-label={isExpanded ? 'Recolher documentos do cliente' : 'Mostrar documentos do cliente'}
                          aria-expanded={isExpanded}
                          className="p-1.5 text-gray-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-all"
                        >
                          <ChevronRight className={cn("transition-transform", isExpanded && "rotate-90")} size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  <AnimatePresence>
                    {isExpanded && (
                      <tr className="bg-gray-50/50">
                        <td colSpan={7} className="px-6 py-4">
                          <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden space-y-3"
                          >
                            <h5 className="text-[9px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                              <FileText size={12} className="text-brand-600" />
                              Documentos do cliente
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                              {customerRecipes.map((recipe: any) => (
                                <div key={recipe.id} className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
                                  <div className="space-y-3">
                                    <RecipeAttachmentLinks recipe={recipe} accountUid={system.accountUid} />
                                    <PrescriptionDetails recipe={recipe} />
                                  </div>
                                </div>
                              ))}
                              {customerRecipes.length === 0 && (
                                <div className="col-span-full py-4 text-center text-gray-400 text-xs italic">
                                  Nenhum documento vinculado a este cliente.
                                </div>
                              )}
                            </div>
                          </motion.div>
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
}

function RecipesTab({ accountUid, recipes, customers, addRecipe, updateRecipe, deleteRecipe }: any) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const query = searchTerm.trim().toLocaleLowerCase('pt-BR');
  const customersById = new Map<string, Customer>(customers.map((customer: Customer) => [customer.id, customer]));
  const groupedRecipes = new Map<string, { name: string; cpf: string; recipes: Recipe[] }>();
  for (const recipe of recipes as Recipe[]) {
    const clientId = getRecipeClientId(recipe);
    const customer = customersById.get(clientId);
    const name = customer?.name || recipe.clientName || 'Cliente não identificado';
    const cpf = customer?.cpf || recipe.clientCpf || '';
    const matchesSearch = [name, cpf, recipe.clientName, recipe.clientCpf, recipe.medicationDescription]
      .some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(query));
    if (!matchesSearch) continue;

    const key = clientId ? `cliente:${clientId}` : `receita:${recipe.id}`;
    const group = groupedRecipes.get(key);
    if (group) group.recipes.push(recipe);
    else groupedRecipes.set(key, { name, cpf, recipes: [recipe] });
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            aria-label="Buscar documentos por cliente, CPF ou medicamento"
            placeholder="Buscar documentos por cliente, CPF ou medicamento"
            className="input-field pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button 
          onClick={() => { setEditingRecipe(null); setIsModalOpen(true); }}
          className="btn-primary"
        >
          <Plus size={18} /> Anexar documentos
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-semibold tracking-wide border-b border-gray-100">
              <th className="px-6 py-3">Cliente</th>
              <th className="px-6 py-3">Documentos</th>
              <th className="px-6 py-3">Prescrição médica</th>
              <th className="px-6 py-3 text-right">Ações</th>
            </tr>
          </thead>
          {Array.from(groupedRecipes, ([key, group]) => {
            const documentCount = countRecipeDocuments(group.recipes);
            return (
              <tbody key={key} className="divide-y divide-gray-100 border-t border-gray-200">
                {group.recipes.map((recipe, index) => (
                  <tr key={recipe.id} className="hover:bg-gray-50 transition-colors">
                    {index === 0 && (
                      <th scope="rowgroup" rowSpan={group.recipes.length} className="border-r border-gray-100 bg-gray-50/60 px-6 py-4 text-left align-top font-normal">
                        <p className="text-xs font-bold text-gray-900">{group.name}</p>
                        {group.cpf && <p className="mt-0.5 text-[10px] text-gray-500">{group.cpf}</p>}
                        <p className="mt-2 text-[10px] font-medium normal-case text-gray-600">{documentCount} {documentCount === 1 ? 'documento' : 'documentos'}</p>
                      </th>
                    )}
                    <td className="w-[44%] px-6 py-4 align-top">
                      <RecipeAttachmentLinks recipe={recipe} accountUid={accountUid} />
                    </td>
                    <td className="px-6 py-4 align-top">
                      <PrescriptionDetails recipe={recipe} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          aria-label={`Editar documentos de ${group.name}`}
                          title="Editar documentos"
                          onClick={() => { setEditingRecipe(recipe); setIsModalOpen(true); }}
                          className="p-1.5 text-gray-400 hover:text-brand-600 rounded transition-colors"
                        >
                          <ClipboardList size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir documentos de ${group.name}`}
                          title="Excluir documentos"
                          onClick={() => {
                            if (window.confirm(`Excluir os documentos deste registro de ${group.name}? Esta ação não pode ser desfeita.`)) {
                              deleteRecipe(recipe.id);
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-red-600 rounded transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
          {groupedRecipes.size === 0 && (
            <tbody>
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-gray-500 text-sm">
                  {query ? 'Nenhum documento encontrado para esta busca.' : 'Nenhum documento anexado.'}
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>

      <RecipeFormModal
        accountUid={accountUid}
        isOpen={isModalOpen}
        customers={customers}
        addRecipe={addRecipe}
        updateRecipe={updateRecipe}
        editingRecipe={editingRecipe}
        customerFilter={(customer) => Boolean(customer.isFarmaciaPopular)}
        onClose={() => {
          setIsModalOpen(false);
          setEditingRecipe(null);
        }}
        onSaved={() => {
          setIsModalOpen(false);
          setEditingRecipe(null);
        }}
      />

    </div>
  );
}

type FarmaciaPopularProductInput = {
  name: string;
  officialName: string;
  activeIngredient: string;
  presentation: string;
  category: string;
  ean: string;
  governmentRepasseValue: number;
  costPrice: number;
  maxQuantity: number;
  periodicityDays: number;
  requiresPrescription: boolean;
};

const normalizeImportKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const normalizeSearchText = (value: string) =>
  normalizeImportKey(value).replace(/\d+$/, '');

const parseNumberValue = (value: unknown) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const text = String(value ?? '').trim();
  if (!text) return 0;
  const clean = text.replace(/[^\d,.-]/g, '');
  if (!clean) return 0;
  const normalized = clean.includes(',')
    ? clean.replace(/\./g, '').replace(',', '.')
    : clean;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseBooleanValue = (value: unknown, fallback = true) => {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return fallback;
  return ['1', 'sim', 's', 'yes', 'true', 'obrigatoria', 'obrigatorio'].includes(text);
};

const getImportValue = (row: Record<string, unknown>, aliases: string[]) => {
  const normalizedAliases = aliases.map(normalizeImportKey);
  const entry = Object.entries(row).find(([key]) => normalizedAliases.includes(normalizeImportKey(key)));
  return entry?.[1] ?? '';
};

const mapFarmaciaPopularRow = (row: Record<string, unknown>): FarmaciaPopularProductInput | null => {
  const officialName = String(getImportValue(row, ['nome oficial', 'produto', 'nome', 'medicamento', 'descricao', 'descricao produto'])).trim();
  const activeIngredient = String(getImportValue(row, ['principio ativo', 'principio', 'substancia', 'substancia ativa'])).trim();
  const presentation = String(getImportValue(row, ['apresentacao', 'forma farmaceutica', 'embalagem', 'concentracao'])).trim();
  const ean = String(getImportValue(row, ['ean', 'gtin', 'codigo ean', 'codigo de barras', 'cod barras', 'codigo'])).replace(/\D/g, '');
  const name = officialName || [activeIngredient, presentation].filter(Boolean).join(' ').trim();

  if (!name) return null;

  const costPrice = parseNumberValue(getImportValue(row, ['custo', 'preco custo', 'custo medio', 'valor custo']));
  const governmentRepasseValue = parseNumberValue(getImportValue(row, ['repasse', 'valor repasse', 'valor governo', 'preco governo', 'valor']));

  return {
    name,
    officialName: officialName || name,
    activeIngredient,
    presentation,
    category: String(getImportValue(row, ['categoria', 'indicacao', 'patologia', 'programa'])).trim() || 'Farmacia Popular',
    ean,
    governmentRepasseValue,
    costPrice,
    maxQuantity: parseNumberValue(getImportValue(row, ['quantidade maxima', 'qtd maxima', 'limite', 'qtd max'])),
    periodicityDays: parseNumberValue(getImportValue(row, ['periodicidade', 'dias', 'periodicidade dias'])),
    requiresPrescription: parseBooleanValue(getImportValue(row, ['exige receita', 'receita', 'prescricao']), true)
  };
};

const createFarmaciaPopularProduct = (data: FarmaciaPopularProductInput): Omit<Product, 'id'> => ({
  name: data.name,
  barcode: data.ean,
  ean: data.ean,
  manufacturer: '',
  defaultSupplier: '',
  costPrice: data.costPrice,
  precoCusto: data.costPrice,
  salePrice: data.governmentRepasseValue,
  price: data.governmentRepasseValue,
  cost: data.costPrice,
  minStock: DEFAULT_MIN_STOCK,
  status: 'atencao',
  saleType: 'normal',
  productType: 'normal',
  saleMode: 'normal',
  purchaseUnit: 'Unidade',
  saleUnit: 'Unidade',
  conversionFactor: 1,
  unitsPerPackage: 1,
  batches: [],
  unit: 'un',
  active: true,
  isFarmaciaPopular: true,
  fpGovernmentRepasse: data.governmentRepasseValue,
  fpReference: data.ean,
  farmaciaPopularData: {
    active: true,
    officialName: data.officialName,
    activeIngredient: data.activeIngredient,
    presentation: data.presentation,
    category: data.category,
    ean: data.ean,
    governmentRepasseValue: data.governmentRepasseValue,
    costPrice: data.costPrice,
    estimatedMargin: data.governmentRepasseValue - data.costPrice,
    maxQuantity: data.maxQuantity || undefined,
    periodicityDays: data.periodicityDays || undefined,
    requiresPrescription: data.requiresPrescription,
    officialListYear: new Date().getFullYear().toString(),
    officialListVersion: 'importada',
    status: 'ativo'
  }
});

function ProductsTab({ fpProducts, products, updateProduct, addProduct }: any) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{ created: number; updated: number; ignored: number } | null>(null);

  const filtered = products.filter((p: Product) => 
    (p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.farmaciaPopularData?.officialName?.toLowerCase().includes(searchTerm.toLowerCase())) &&
    (p.isFarmaciaPopular)
  );

  const findMatchingProduct = (data: FarmaciaPopularProductInput, currentProducts: Product[]) => {
    const ean = data.ean.replace(/\D/g, '');
    const officialName = normalizeSearchText(data.officialName || data.name);

    return currentProducts.find((product) => {
      const productCodes = [product.barcode, product.ean, product.fpReference]
        .map((value) => String(value || '').replace(/\D/g, ''))
        .filter(Boolean);

      if (ean && productCodes.includes(ean)) return true;

      const productName = normalizeSearchText(product.name || '');
      const productOfficialName = normalizeSearchText(product.farmaciaPopularData?.officialName || '');
      return Boolean(officialName && (productName === officialName || productOfficialName === officialName));
    });
  };

  const applyFarmaciaPopularData = (product: Product, data: FarmaciaPopularProductInput): Product => ({
    ...product,
    barcode: product.barcode || data.ean,
    ean: product.ean || data.ean,
    costPrice: data.costPrice || product.costPrice || 0,
    precoCusto: data.costPrice || product.precoCusto || product.costPrice || 0,
    salePrice: data.governmentRepasseValue || product.salePrice || 0,
    price: data.governmentRepasseValue || product.price || product.salePrice || 0,
    cost: data.costPrice || product.cost || 0,
    active: true,
    isFarmaciaPopular: true,
    fpGovernmentRepasse: data.governmentRepasseValue || product.fpGovernmentRepasse || 0,
    fpReference: data.ean || product.fpReference,
    farmaciaPopularData: {
      active: true,
      officialName: data.officialName || product.farmaciaPopularData?.officialName || product.name,
      activeIngredient: data.activeIngredient || product.farmaciaPopularData?.activeIngredient || '',
      presentation: data.presentation || product.farmaciaPopularData?.presentation || '',
      category: data.category || product.farmaciaPopularData?.category || 'Farmacia Popular',
      ean: data.ean || product.farmaciaPopularData?.ean,
      governmentRepasseValue: data.governmentRepasseValue || product.farmaciaPopularData?.governmentRepasseValue || product.fpGovernmentRepasse || 0,
      costPrice: data.costPrice || product.farmaciaPopularData?.costPrice || product.costPrice || 0,
      estimatedMargin: (data.governmentRepasseValue || 0) - (data.costPrice || 0),
      maxQuantity: data.maxQuantity || product.farmaciaPopularData?.maxQuantity,
      periodicityDays: data.periodicityDays || product.farmaciaPopularData?.periodicityDays,
      requiresPrescription: data.requiresPrescription,
      officialListYear: product.farmaciaPopularData?.officialListYear || new Date().getFullYear().toString(),
      officialListVersion: product.farmaciaPopularData?.officialListVersion || 'importada',
      status: 'ativo'
    }
  });

  const handleUpdateFPData = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;

    const formData = new FormData(e.currentTarget);
    const repasse = Number(formData.get('governmentRepasseValue'));
    const cost = Number(formData.get('costPrice'));

    const updatedProduct = {
      ...editingProduct,
      isFarmaciaPopular: true,
      fpGovernmentRepasse: repasse,
      fpReference: (formData.get('ean') as string) || editingProduct.fpReference,
      costPrice: cost,
      precoCusto: cost,
      cost,
      salePrice: repasse || editingProduct.salePrice,
      price: repasse || editingProduct.price || editingProduct.salePrice,
      farmaciaPopularData: {
        ...editingProduct.farmaciaPopularData!,
        active: true,
        officialName: formData.get('officialName') as string,
        activeIngredient: formData.get('activeIngredient') as string,
        presentation: formData.get('presentation') as string,
        category: formData.get('category') as string,
        ean: formData.get('ean') as string,
        governmentRepasseValue: repasse,
        costPrice: cost,
        estimatedMargin: repasse - cost,
        maxQuantity: Number(formData.get('maxQuantity')),
        periodicityDays: Number(formData.get('periodicityDays')),
        requiresPrescription: formData.get('requiresPrescription') === 'on',
        status: (formData.get('status') as any) || 'ativo'
      }
    };

    updateProduct(updatedProduct);
    setIsEditModalOpen(false);
    setEditingProduct(null);
  };

  const handleImportFile = async (file: File) => {
    setSelectedFileName(file.name);
    setIsImporting(true);
    setImportSummary(null);

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const firstSheet = workbook.SheetNames[0];

      if (!firstSheet) {
        toast.warning('O arquivo selecionado nao possui planilhas.');
        return;
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], { defval: '' });
      const parsedRows = rows.map(mapFarmaciaPopularRow).filter((row): row is FarmaciaPopularProductInput => Boolean(row));

      if (parsedRows.length === 0) {
        toast.warning('Nenhum produto valido foi encontrado no arquivo.');
        return;
      }

      let created = 0;
      let updated = 0;
      let ignored = 0;
      const currentProducts = [...products];

      parsedRows.forEach((row) => {
        const match = findMatchingProduct(row, currentProducts);

        if (match) {
          const updatedProduct = applyFarmaciaPopularData(match, row);
          updateProduct(updatedProduct);
          const index = currentProducts.findIndex((product) => product.id === match.id);
          if (index >= 0) currentProducts[index] = updatedProduct;
          updated += 1;
          return;
        }

        if (!row.name) {
          ignored += 1;
          return;
        }

        const newProduct = addProduct(createFarmaciaPopularProduct(row));
        currentProducts.push(newProduct);
        created += 1;
      });

      setImportSummary({ created, updated, ignored });
      toast.success(`Lista importada: ${created} novos, ${updated} atualizados.`);
    } catch (error) {
      console.error(error);
      toast.error('Nao foi possivel importar o arquivo. Confira se ele e CSV, XLS ou XLSX.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualProductSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    const data: FarmaciaPopularProductInput = {
      name: String(formData.get('name') || '').trim(),
      officialName: String(formData.get('officialName') || formData.get('name') || '').trim(),
      activeIngredient: String(formData.get('activeIngredient') || '').trim(),
      presentation: String(formData.get('presentation') || '').trim(),
      category: String(formData.get('category') || 'Farmacia Popular').trim(),
      ean: String(formData.get('ean') || formData.get('barcode') || '').replace(/\D/g, ''),
      governmentRepasseValue: Number(formData.get('governmentRepasseValue')) || 0,
      costPrice: Number(formData.get('costPrice')) || 0,
      maxQuantity: Number(formData.get('maxQuantity')) || 0,
      periodicityDays: Number(formData.get('periodicityDays')) || 0,
      requiresPrescription: formData.get('requiresPrescription') === 'on'
    };

    if (!data.name) {
      toast.warning('Informe o nome do produto.');
      return;
    }

    const match = findMatchingProduct(data, products);
    if (match) {
      updateProduct(applyFarmaciaPopularData(match, data));
      toast.success('Produto existente atualizado na Farmacia Popular.');
    } else {
      addProduct(createFarmaciaPopularProduct(data));
      toast.success('Produto cadastrado na Farmacia Popular.');
    }

    setIsManualModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Pesquisar produtos no programa..." 
            className="input-field pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button 
          onClick={() => setIsImportModalOpen(true)}
          className="btn-secondary flex items-center gap-2"
        >
          <FileSpreadsheet size={18} /> Importar Lista Oficial
        </button>
        <button
          onClick={() => setIsManualModalOpen(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus size={18} /> Cadastrar Produto
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-semibold tracking-wide border-b border-gray-100">
              <th className="px-6 py-4">Produto / Nome Oficial</th>
              <th className="px-6 py-4">Princípio Ativo</th>
              <th className="px-6 py-4">Apresentação</th>
              <th className="px-4 py-4 text-right">Custo</th>
              <th className="px-4 py-4 text-right">Repasse Gov.</th>
              <th className="px-4 py-4 text-right">Estoque</th>
              <th className="px-6 py-4 text-center">Status</th>
              <th className="px-6 py-4"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((product: Product) => {
              const fp = product.farmaciaPopularData;
              const totalStock = (product.batches || []).reduce((acc, b) => acc + b.quantity, 0);

              let statusClass = "bg-green-100 text-green-700";
              let statusLabel = fp?.active ? "Ativo no Programa" : "Inativo";

              if (totalStock === 0) {
                statusClass = "bg-red-100 text-red-700";
                statusLabel = "Sem Estoque";
              }

              return (
                <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="text-xs font-bold text-gray-900">{product.name}</p>
                    <p className="text-[10px] text-gray-400 italic">{fp?.officialName || '---'}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-xs text-gray-600">{fp?.activeIngredient || '---'}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-xs text-gray-600">{fp?.presentation || '---'}</p>
                  </td>
                  <td className="px-4 py-4 text-right text-xs text-gray-500">
                    {formatCurrency(fp?.costPrice || 0)}
                  </td>
                  <td className="px-4 py-4 text-right text-xs font-bold text-brand-600">
                    {formatCurrency(fp?.governmentRepasseValue || 0)}
                  </td>
                  <td className="px-4 py-4 text-right text-xs font-bold text-gray-900">
                    {totalStock} {product.unit || 'un'}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className={cn("text-[8px] font-black uppercase px-2 py-0.5 rounded-full", statusClass)}>
                      {statusLabel}
                    </span>
                  </td>
                  <td className="px-6 py-4 flex justify-end gap-2">
                    <button 
                      onClick={() => { setEditingProduct(product); setIsEditModalOpen(true); }}
                      className="p-1 px-3 text-[10px] font-bold text-brand-600 bg-brand-50 rounded hover:bg-brand-100 transition-colors"
                    >
                      EDITAR REGRAS
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Edit FP Data Modal */}
      <AnimatePresence>
        {isEditModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsEditModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-red-50/30">
                <div className="flex items-center gap-2">
                  <FarmaciaPopularIcon className="text-red-500" size={20} />
                  <h3 className="text-xl font-bold">Regras Farmácia Popular</h3>
                </div>
                <button onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X /></button>
              </div>
              <form onSubmit={handleUpdateFPData} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Nome Oficial</label>
                    <input name="officialName" defaultValue={editingProduct?.farmaciaPopularData?.officialName} required className="input-field" placeholder="Ex: Losartana Potássica 50mg" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Princípio Ativo</label>
                    <input name="activeIngredient" defaultValue={editingProduct?.farmaciaPopularData?.activeIngredient} required className="input-field" placeholder="Ex: Losartana" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Apresentação</label>
                    <input name="presentation" defaultValue={editingProduct?.farmaciaPopularData?.presentation} required className="input-field" placeholder="30 comprimidos" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Categoria</label>
                    <input name="category" defaultValue={editingProduct?.farmaciaPopularData?.category} required className="input-field" placeholder="Hipertensão" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">EAN</label>
                    <input name="ean" defaultValue={editingProduct?.farmaciaPopularData?.ean} className="input-field" placeholder="789..." />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-gray-50 rounded-2xl">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Custo Médio</label>
                    <MoneyInput name="costPrice" defaultValue={editingProduct?.farmaciaPopularData?.costPrice} required className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Valor Repasse Governo</label>
                    <MoneyInput name="governmentRepasseValue" defaultValue={editingProduct?.farmaciaPopularData?.governmentRepasseValue} required className="input-field" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Qtd Máxima Retirada</label>
                    <input type="number" name="maxQuantity" defaultValue={editingProduct?.farmaciaPopularData?.maxQuantity} className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Periodicidade (Dias)</label>
                    <input type="number" name="periodicityDays" defaultValue={editingProduct?.farmaciaPopularData?.periodicityDays} className="input-field" />
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <input type="checkbox" name="requiresPrescription" id="req_pres" defaultChecked={editingProduct?.farmaciaPopularData?.requiresPrescription} />
                    <label htmlFor="req_pres" className="text-xs font-bold text-gray-700">Exige Receita?</label>
                  </div>
                </div>

                <div className="flex gap-3 justify-end pt-4">
                  <button type="button" onClick={() => setIsEditModalOpen(false)} className="btn-secondary">Cancelar</button>
                  <button type="submit" className="btn-primary">Salvar Regras</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Modal */}
      <AnimatePresence>
        {isImportModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsImportModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-8 text-center"
            >
              <div className="w-20 h-20 bg-brand-50 text-brand-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <FileSpreadsheet size={40} />
              </div>
              <h3 className="text-2xl font-bold mb-2">Importar Lista Oficial</h3>
              <p className="text-gray-500 mb-8">Selecione o arquivo Excel ou CSV da lista oficial do programa Farmácia Popular enviada pelo governo.</p>
              
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xls,.xlsx"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleImportFile(file);
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                className="w-full border-2 border-dashed border-gray-200 rounded-2xl p-12 mb-6 hover:border-brand-500 transition-colors cursor-pointer group disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Download className="mx-auto text-gray-300 group-hover:text-brand-500 mb-2" size={32} />
                <p className="text-sm font-bold text-gray-400 group-hover:text-brand-600">
                  {isImporting ? 'Processando arquivo...' : selectedFileName || 'Clique para selecionar CSV, XLS ou XLSX'}
                </p>
              </button>

              {importSummary && (
                <div className="grid grid-cols-3 gap-3 mb-8 text-center">
                  <div className="rounded-2xl bg-green-50 p-3">
                    <p className="text-lg font-black text-green-700">{importSummary.created}</p>
                    <p className="text-[9px] font-black uppercase text-green-700">Novos</p>
                  </div>
                  <div className="rounded-2xl bg-blue-50 p-3">
                    <p className="text-lg font-black text-blue-700">{importSummary.updated}</p>
                    <p className="text-[9px] font-black uppercase text-blue-700">Atualizados</p>
                  </div>
                  <div className="rounded-2xl bg-gray-50 p-3">
                    <p className="text-lg font-black text-gray-700">{importSummary.ignored}</p>
                    <p className="text-[9px] font-black uppercase text-gray-500">Ignorados</p>
                  </div>
                </div>
              )}

              <div className="flex gap-4 justify-center">
                <button onClick={() => setIsImportModalOpen(false)} className="btn-secondary min-w-[120px]">Cancelar</button>
                <button onClick={() => fileInputRef.current?.click()} disabled={isImporting} className="btn-primary min-w-[120px]">
                  Selecionar Arquivo
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Manual Product Modal */}
      <AnimatePresence>
        {isManualModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsManualModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-red-50/30">
                <div className="flex items-center gap-2">
                  <Plus className="text-red-500" size={20} />
                  <h3 className="text-xl font-bold">Cadastrar Produto Farmacia Popular</h3>
                </div>
                <button onClick={() => setIsManualModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X /></button>
              </div>

              <form onSubmit={handleManualProductSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Nome do Produto</label>
                    <input name="name" required className="input-field" placeholder="Ex: Losartana 50mg" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Nome Oficial</label>
                    <input name="officialName" className="input-field" placeholder="Nome na lista oficial" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Principio Ativo</label>
                    <input name="activeIngredient" className="input-field" placeholder="Ex: Losartana Potassica" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Apresentacao</label>
                    <input name="presentation" className="input-field" placeholder="30 comprimidos" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">EAN</label>
                    <input name="ean" className="input-field" placeholder="789..." />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Categoria</label>
                    <input name="category" defaultValue="Farmacia Popular" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Custo Medio</label>
                    <MoneyInput name="costPrice" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Repasse Governo</label>
                    <MoneyInput name="governmentRepasseValue" className="input-field" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Qtd Maxima</label>
                    <input type="number" min="0" name="maxQuantity" className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Periodicidade Dias</label>
                    <input type="number" min="0" name="periodicityDays" className="input-field" />
                  </div>
                  <label className="flex items-center gap-2 pt-6 text-xs font-bold text-gray-700">
                    <input type="checkbox" name="requiresPrescription" defaultChecked />
                    Exige Receita?
                  </label>
                </div>

                <div className="flex gap-3 justify-end pt-4">
                  <button type="button" onClick={() => setIsManualModalOpen(false)} className="btn-secondary">Cancelar</button>
                  <button type="submit" className="btn-primary">Cadastrar Produto</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReportsTab({ fpSales, updateSale }: any) {
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendente' | 'recebido'>('all');

  const filteredSales = useMemo(() => {
    return fpSales.filter((s: any) => {
      const dateMatch = (!dateRange.start || !dateRange.end) || (new Date(s.date) >= new Date(dateRange.start) && new Date(s.date) <= new Date(dateRange.end));
      const statusMatch = statusFilter === 'all' || s.farmaciaPopular?.governmentPaymentStatus === statusFilter;
      return dateMatch && statusMatch;
    });
  }, [fpSales, dateRange, statusFilter]);

  const totals = useMemo(() => {
    const repasse = filteredSales.reduce((acc: number, s: any) => acc + s.total, 0);
    const cost = filteredSales.reduce((acc: number, s: any) => {
      return acc + s.items.reduce((sum: number, item: any) => sum + (item.totalCost || 0), 0);
    }, 0);
    return {
      repasse,
      cost,
      profit: repasse - cost,
      count: filteredSales.length,
      items: filteredSales.reduce((acc: number, s: any) => acc + s.items.reduce((sum: number, i: any) => sum + i.quantity, 0), 0)
    };
  }, [filteredSales]);

  const togglePaymentStatus = (sale: Sale) => {
    const newStatus = sale.farmaciaPopular?.governmentPaymentStatus === 'pendente' ? 'recebido' : 'pendente';
    updateSale({
      ...sale,
      farmaciaPopular: {
        ...sale.farmaciaPopular!,
        governmentPaymentStatus: newStatus
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="card p-6 grid grid-cols-1 md:grid-cols-4 items-end gap-4">
        <div className="space-y-1 col-span-1">
          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Data Inicial</label>
          <input type="date" className="input-field" value={dateRange.start} onChange={e => setDateRange({...dateRange, start: e.target.value})} />
        </div>
        <div className="space-y-1 col-span-1">
          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Data Final</label>
          <input type="date" className="input-field" value={dateRange.end} onChange={e => setDateRange({...dateRange, end: e.target.value})} />
        </div>
        <div className="space-y-1 col-span-1">
          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Status Repasse</label>
          <select className="input-field" value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)}>
            <option value="all">Todos</option>
            <option value="pendente">Pendente</option>
            <option value="recebido">Recebido</option>
          </select>
        </div>
        <div className="flex gap-2 justify-end">
          <button className="btn-secondary p-2.5" title="Baixar PDF"><Download size={18} /></button>
          <button className="btn-secondary p-2.5" title="Baixar Excel"><FileSpreadsheet size={18} /></button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card p-5 bg-white border-l-4 border-l-brand-500">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Total Repasse Previsto</p>
            <h4 className="text-xl font-black text-gray-900">{formatCurrency(totals.repasse)}</h4>
        </div>
        <div className="card p-5 bg-white border-l-4 border-l-orange-500">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Custo Total Produtos</p>
            <h4 className="text-xl font-black text-gray-900">{formatCurrency(totals.cost)}</h4>
        </div>
        <div className="card p-5 bg-white border-l-4 border-l-green-500">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Resultado Estimado</p>
            <h4 className="text-xl font-black text-green-600">{formatCurrency(totals.profit)}</h4>
        </div>
        <div className="card p-5 bg-white border-l-4 border-l-purple-500">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Total Atendimentos</p>
            <h4 className="text-xl font-black text-gray-900">{totals.count} ({totals.items} un)</h4>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <h4 className="text-xs font-black text-gray-900 uppercase tracking-widest flex items-center gap-2">
            <ClipboardList size={16} className="text-brand-600" />
            Vendas Farmácia Popular por Período
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-400 text-[9px] font-semibold tracking-wide border-b border-gray-100">
                <th className="px-6 py-4">Data</th>
                <th className="px-6 py-4">Cliente / CPF</th>
                <th className="px-6 py-4">Produtos</th>
                <th className="px-4 py-4 text-right">Custo Total</th>
                <th className="px-4 py-4 text-right">Repasse Total</th>
                <th className="px-4 py-4 text-right">Lucro Est.</th>
                <th className="px-6 py-4 text-center">Status Repasse</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSales.map((sale: any) => {
                const saleCost = sale.items.reduce((acc: number, i: any) => acc + (i.totalCost || 0), 0);
                const saleProfit = sale.total - saleCost;
                const isPaid = sale.farmaciaPopular?.governmentPaymentStatus === 'recebido';

                return (
                  <tr key={sale.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 text-[11px] font-medium text-gray-500">
                      {new Date(sale.date).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs font-bold text-gray-900">{sale.customerName || sale.farmaciaPopular?.clientName}</p>
                      <p className="text-[10px] text-gray-400 font-mono">{sale.farmaciaPopular?.clientCpf}</p>
                    </td>
                    <td className="px-6 py-4">
                      {sale.items.map((item: any, i: number) => (
                        <div key={i} className="text-[10px] text-gray-600 leading-tight">
                          {item.quantity}x {item.productName}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-4 text-right text-xs font-medium text-gray-600">
                      {formatCurrency(saleCost)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs font-bold text-brand-600">
                      {formatCurrency(sale.total)}
                    </td>
                    <td className="px-4 py-4 text-right text-xs font-bold text-green-600">
                      {formatCurrency(saleProfit)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={() => togglePaymentStatus(sale)}
                        className={cn(
                          "px-3 py-1 rounded-full text-[8px] font-semibold tracking-wide transition-all",
                          isPaid 
                            ? "bg-green-100 text-green-700 border border-green-200" 
                            : "bg-red-50 text-red-600 border border-red-100 hover:bg-red-100"
                        )}
                      >
                        {isPaid ? 'RECEBIDO' : 'PENDENTE'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredSales.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-400 italic text-sm">
                    Nenhuma venda encontrada no filtro selecionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
