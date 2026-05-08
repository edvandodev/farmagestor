import React, { useState, useMemo } from 'react';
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
  CheckCircle2,
  X,
  Printer,
  FileSpreadsheet,
  Download,
  Filter,
  Eye,
  Trash2,
  File,
  Paperclip
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency } from '../lib/utils';
import { saveRecipeAttachment } from '../lib/fileStorage';
import { Recipe, Customer, Sale, Product } from '../types';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';
import MoneyInput from '../components/MoneyInput';

export default function FarmaciaPopular({ system, onNavigateToCustomer }: { system: any, onNavigateToCustomer: (id: string) => void }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'customers' | 'recipes' | 'products' | 'reports'>('overview');
  const { customers, recipes, products, sales, updateSale, addRecipe, updateRecipe, deleteRecipe, updateProduct } = system;

  const fpCustomers = customers.filter((c: Customer) => c.isFarmaciaPopular);
  const fpSales = sales.filter((s: Sale) => s.paymentMethod === 'Farmácia Popular');
  const fpProducts = products.filter((p: Product) => p.isFarmaciaPopular);

  const renderTab = () => {
    switch (activeTab) {
      case 'overview': return <Overview fpCustomers={fpCustomers} recipes={recipes} fpSales={fpSales} setActiveTab={setActiveTab} fpProducts={fpProducts} />;
      case 'customers': return <CustomersTab fpCustomers={fpCustomers} fpSales={fpSales} recipes={recipes} system={system} onNavigateToCustomer={onNavigateToCustomer} />;
      case 'recipes': return <RecipesTab recipes={recipes} customers={fpCustomers} addRecipe={addRecipe} updateRecipe={updateRecipe} deleteRecipe={deleteRecipe} />;
      case 'products': return <ProductsTab fpProducts={fpProducts} products={products} updateProduct={updateProduct} />;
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
          { id: 'recipes', label: 'Receitas', icon: FileText },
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
                    {new Date(r.expirationDate).toLocaleDateString('pt-BR')}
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
            {fpCustomers.filter((c: any) => !recipes.some((r: any) => r.customerId === c.id)).length > 0 && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-xl border border-blue-100">
                <FileText className="text-blue-600" size={20} />
                <p className="text-xs font-bold text-blue-700">
                  {fpCustomers.filter((c: any) => !recipes.some((r: any) => r.customerId === c.id)).length} clientes FP estão sem receitas cadastradas.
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
              <tr className="bg-gray-50 text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
              <th className="px-6 py-3">Nome</th>
              <th className="px-6 py-3">CPF / Contato</th>
              <th className="px-6 py-3 text-center">Receitas</th>
              <th className="px-6 py-3">Última Compra FP</th>
              <th className="px-6 py-3">Total Comprado (FP)</th>
              <th className="px-6 py-3 text-center">Status</th>
              <th className="px-6 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((customer: any) => {
              const customerRecipes = recipes.filter((r: any) => r.clientId === customer.id);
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
                      <span className="text-xs font-bold text-gray-900">{customerRecipes.length}</span>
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
                              Receitas do Cliente
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                              {customerRecipes.map((recipe: any) => (
                                <div key={recipe.id} className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                      <p className="text-[9px] font-bold text-gray-400 uppercase">Validade: {new Date(recipe.expirationDate).toLocaleDateString()}</p>
                                      <span className={cn(
                                        "text-[7px] font-black uppercase px-1.5 py-0.5 rounded-full",
                                        recipe.status === 'valida' ? 'bg-green-100 text-green-700' :
                                        recipe.status === 'vencendo' ? 'bg-orange-100 text-orange-700' :
                                        'bg-red-100 text-red-700'
                                      )}>
                                        {recipe.status}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-bold text-gray-900 line-clamp-1">{recipe.medicationDescription || 'Sem descrição'}</p>
                                  </div>
                                  <button 
                                    onClick={() => setPreviewUrl(recipe.fileUrl)}
                                    className="mt-3 w-full py-1.5 bg-brand-50 text-brand-600 rounded-lg text-[9px] font-black uppercase tracking-tight hover:bg-brand-100 transition-colors flex items-center justify-center gap-1.5"
                                  >
                                    <Eye size={12} /> Ver Anexo
                                  </button>
                                </div>
                              ))}
                              {customerRecipes.length === 0 && (
                                <div className="col-span-full py-4 text-center text-gray-400 text-xs italic">
                                  Nenhuma receita vinculada a este cliente.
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

      {/* Preview Modal */}
      <AnimatePresence>
        {previewUrl && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreviewUrl(null);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[90vh] overflow-hidden flex flex-col"
            >
              <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <h3 className="font-bold">Visualização do Anexo</h3>
                <button onClick={() => setPreviewUrl(null)} className="text-gray-400 hover:text-gray-600"><X /></button>
              </div>
              <div className="flex-1 bg-gray-100 relative overflow-auto">
                {previewUrl.includes('data:application/pdf') || previewUrl.toLowerCase().includes('.pdf') ? (
                  <iframe src={previewUrl} className="w-full h-full" />
                ) : (
                  <img src={previewUrl} alt="Receita" className="max-w-none mx-auto p-4" />
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RecipesTab({ recipes, customers, addRecipe, updateRecipe, deleteRecipe }: any) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [file, setFile] = useState<{ name: string; type: string; size: number; url: string; data?: string; rawFile?: File } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const filtered = recipes.filter((r: any) => 
    r.clientName.toLowerCase().includes(searchTerm.toLowerCase()) || 
    r.clientCpf.includes(searchTerm) ||
    r.medicationDescription?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setFile({
          name: selectedFile.name,
          type: selectedFile.type,
          size: selectedFile.size,
          url: URL.createObjectURL(selectedFile),
          data: event.target?.result as string,
          rawFile: selectedFile
        });
      };
      reader.readAsDataURL(selectedFile);
    }
  };

  const handleRemoveFile = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;

    const formData = new FormData(e.currentTarget);
    const clientId = formData.get('clientId') as string;
    const customer = customers.find((c: any) => c.id === clientId);

    if (!customer) {
      alert('Selecione um cliente.');
      return;
    }

    if (!file && !editingRecipe?.fileUrl && !editingRecipe?.fileData) {
      alert('Anexe uma foto ou PDF da receita.');
      return;
    }

    const expirationDate = formData.get('expirationDate') as string;
    if (!expirationDate) {
      alert('Informe a data de validade da receita.');
      return;
    }

    const recipeId = editingRecipe?.id || Math.random().toString(36).substr(2, 9);
    const currentExpiry = new Date(expirationDate);
    const today = new Date();
    const diffDays = Math.ceil((currentExpiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    let status: Recipe['status'] = 'valida';
    if (diffDays < 0) status = 'vencida';
    else if (diffDays <= 30) status = 'vencendo';

    setIsSaving(true);

    try {
      const attachmentUrl = file?.rawFile
        ? await saveRecipeAttachment(file.rawFile, recipeId)
        : editingRecipe?.fileUrl || editingRecipe?.fileData;

      const recipeData = {
        clientId,
        clientName: customer.name,
        clientCpf: customer.cpf,
        fileName: file?.name || editingRecipe?.fileName,
        fileType: file?.type || editingRecipe?.fileType,
        fileSize: file?.size || editingRecipe?.fileSize,
        fileUrl: attachmentUrl,
        fileData: attachmentUrl?.startsWith('data:') ? attachmentUrl : editingRecipe?.fileData,
        doctorName: formData.get('doctorName') as string,
        doctorCrm: formData.get('doctorCrm') as string,
        doctorCrmUf: formData.get('doctorCrmUf') as string,
        issueDate: formData.get('issueDate') as string,
        expirationDate,
        medicationDescription: formData.get('medicationDescription') as string,
        notes: formData.get('notes') as string,
      };

      if (editingRecipe) {
        updateRecipe({ ...editingRecipe, ...recipeData, id: recipeId, status, updatedAt: new Date().toISOString() });
      } else {
        addRecipe({ 
          ...recipeData, 
          status, 
          id: recipeId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }

      setIsModalOpen(false);
      setEditingRecipe(null);
      setFile(null);
    } catch (error) {
      console.error(error);
      alert('Não foi possível salvar o anexo da receita. Verifique sua conexão e as regras do Firebase Storage.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Pesquisar por cliente, CPF ou medicamento..." 
            className="input-field pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button 
          onClick={() => { setEditingRecipe(null); setFile(null); setIsModalOpen(true); }}
          className="btn-primary"
        >
          <Plus size={18} /> Cadastrar Receita
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
              <th className="px-6 py-3">Cliente</th>
              <th className="px-6 py-3">Medicamento / Descrição</th>
              <th className="px-6 py-3">Médico / CRM</th>
              <th className="px-6 py-3">Emissão</th>
              <th className="px-6 py-3">Validade</th>
              <th className="px-6 py-3">Anexo</th>
              <th className="px-6 py-3 text-center">Status</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((recipe: Recipe) => (
              <tr key={recipe.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-6 py-4">
                  <p className="text-xs font-bold text-gray-900">{recipe.clientName}</p>
                  <p className="text-[10px] text-gray-400">{recipe.clientCpf}</p>
                </td>
                <td className="px-6 py-4">
                  <p className="text-xs text-gray-600 truncate max-w-[200px]">{recipe.medicationDescription || '---'}</p>
                </td>
                <td className="px-6 py-4 text-xs text-gray-600">
                  {recipe.doctorName ? `${recipe.doctorName} (${recipe.doctorCrm}/${recipe.doctorCrmUf})` : '---'}
                </td>
                <td className="px-6 py-4 text-xs text-gray-500">
                  {recipe.issueDate ? new Date(recipe.issueDate).toLocaleDateString('pt-BR') : '---'}
                </td>
                <td className="px-6 py-4 text-xs font-bold text-gray-900">
                  {new Date(recipe.expirationDate).toLocaleDateString('pt-BR')}
                </td>
                <td className="px-6 py-4">
                  {recipe.fileUrl ? (
                    <button 
                      onClick={() => setPreviewOpen(recipe.fileUrl || null)}
                      className="flex items-center gap-1.5 text-brand-600 hover:text-brand-700 font-bold text-[10px] uppercase transition-colors"
                    >
                      {recipe.fileType?.includes('pdf') ? <File size={12} /> : <Paperclip size={12} />}
                      Ver Anexo
                    </button>
                  ) : (
                    <span className="text-[10px] text-gray-400 italic">Sem anexo</span>
                  )}
                </td>
                <td className="px-6 py-4 text-center">
                  <span className={cn(
                    "text-[8px] font-black uppercase px-2 py-0.5 rounded-full",
                    recipe.status === 'valida' ? 'bg-green-100 text-green-700' :
                    recipe.status === 'vencendo' ? 'bg-orange-100 text-orange-700' :
                    recipe.status === 'vencida' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'
                  )}>
                    {recipe.status === 'valida' ? 'Válida' : 
                     recipe.status === 'vencendo' ? 'Vencendo' : 
                     recipe.status === 'vencida' ? 'Vencida' : 'Cancelada'}
                  </span>
                </td>
                <td className="px-6 py-4 flex justify-end gap-2">
                  <button 
                    onClick={() => { setEditingRecipe(recipe); setFile(null); setIsModalOpen(true); }}
                    className="p-1.5 text-gray-400 hover:text-brand-600 rounded transition-colors"
                  >
                    <ClipboardList size={16} />
                  </button>
                  <button 
                    onClick={() => {
                      if (window.confirm(`Excluir a receita de ${recipe.clientName}? Esta ação não pode ser desfeita.`)) {
                        deleteRecipe(recipe.id);
                      }
                    }}
                    className="p-1.5 text-gray-400 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-gray-400 italic text-sm">
                  Nenhuma receita cadastrada encontrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isSaving) setIsModalOpen(false);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-xl font-bold">{editingRecipe ? 'Editar Receita' : 'Cadastrar Nova Receita'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Cliente *</label>
                  <select name="clientId" defaultValue={editingRecipe?.clientId} required className="input-field">
                    <option value="">Selecione um cliente...</option>
                    {customers.filter((c: any) => c.isFarmaciaPopular).map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.cpf})</option>
                    ))}
                  </select>
                </div>

                {/* File Attachment Area */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Anexo da Receita *</label>
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all",
                      file || editingRecipe?.fileUrl ? "border-brand-200 bg-brand-50/30" : "border-gray-200 hover:border-brand-400 bg-gray-50 group"
                    )}
                  >
                    {!file && !editingRecipe?.fileUrl ? (
                      <div className="space-y-2">
                        <Download className="mx-auto text-gray-300 group-hover:text-brand-500" size={32} />
                        <div className="text-sm">
                          <p className="font-bold text-gray-600">Anexar receita</p>
                          <p className="text-gray-400 text-xs mt-1">Arraste uma foto ou PDF da receita aqui ou clique para selecionar.</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-4 text-left">
                        {(file?.type?.includes('image') || editingRecipe?.fileType?.includes('image')) ? (
                          <div className="w-16 h-16 rounded-lg bg-white border border-gray-100 overflow-hidden shrink-0">
                            <img src={file?.url || editingRecipe?.fileUrl} alt="Preview" className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-white border border-gray-100 flex items-center justify-center shrink-0">
                            <File className="text-brand-600" size={24} />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">{file?.name || editingRecipe?.fileName}</p>
                          <p className="text-[10px] text-gray-500 uppercase font-black mt-0.5">
                            {file?.type?.split('/')[1] || editingRecipe?.fileType?.split('/')[1]} • {((file?.size || editingRecipe?.fileSize || 0) / 1024).toFixed(1)} KB
                          </p>
                          <div className="flex gap-2 mt-2">
                            {((file?.type?.includes('pdf') || editingRecipe?.fileType?.includes('pdf'))) && (
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setPreviewOpen(file?.url || editingRecipe?.fileUrl || null); }}
                                className="text-[9px] font-black text-brand-600 uppercase hover:underline"
                              >Visualizar PDF</button>
                            )}
                            <button 
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleRemoveFile(); }}
                              className="text-[9px] font-black text-red-600 uppercase hover:underline"
                            >Remover</button>
                          </div>
                        </div>
                        <CheckCircle2 className="text-green-500" size={20} />
                      </div>
                    )}
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      className="hidden" 
                      accept=".jpg,.jpeg,.png,.pdf" 
                      onChange={handleFileChange}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Data de Emissão (Opcional)</label>
                    <input type="date" name="issueDate" defaultValue={editingRecipe?.issueDate} className="input-field" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Data de Validade *</label>
                    <input type="date" name="expirationDate" defaultValue={editingRecipe?.expirationDate} required className="input-field" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Medicamento / Descrição (Opcional)</label>
                  <textarea name="medicationDescription" defaultValue={editingRecipe?.medicationDescription} rows={2} className="input-field" placeholder="Ex: Losartana Potássica 50mg - 60 comprimidos" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-gray-50 pt-4 mt-2">
                  <div className="space-y-1 md:col-span-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Médico (Opcional)</label>
                    <input name="doctorName" defaultValue={editingRecipe?.doctorName} className="input-field" placeholder="Nome" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">CRM (Opcional)</label>
                    <input name="doctorCrm" defaultValue={editingRecipe?.doctorCrm} className="input-field" placeholder="000000" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">UF CRM (Opcional)</label>
                    <input name="doctorCrmUf" defaultValue={editingRecipe?.doctorCrmUf} className="input-field" placeholder="SP" maxLength={2} />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Observações (Opcional)</label>
                  <input name="notes" defaultValue={editingRecipe?.notes} className="input-field" placeholder="Opcional..." />
                </div>

                <div className="flex gap-3 justify-end pt-4">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary" disabled={isSaving}>Cancelar</button>
                  <button type="submit" className="btn-primary disabled:opacity-60" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar Receita'}</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Preview Modal */}
      <AnimatePresence>
        {previewOpen && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreviewOpen(null);
            }}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[90vh] overflow-hidden flex flex-col"
            >
              <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <h3 className="font-bold">Visualização do Anexo</h3>
                <button onClick={() => setPreviewOpen(null)} className="text-gray-400 hover:text-gray-600"><X /></button>
              </div>
              <div className="flex-1 bg-gray-100 relative overflow-auto">
                {previewOpen.includes('data:application/pdf') || previewOpen.toLowerCase().includes('.pdf') ? (
                  <iframe src={previewOpen} className="w-full h-full" />
                ) : (
                  <img src={previewOpen} alt="Receita" className="max-w-none mx-auto p-4" />
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProductsTab({ fpProducts, products, updateProduct }: any) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const filtered = products.filter((p: Product) => 
    (p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.farmaciaPopularData?.officialName?.toLowerCase().includes(searchTerm.toLowerCase())) &&
    (p.isFarmaciaPopular)
  );

  const handleUpdateFPData = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;

    const formData = new FormData(e.currentTarget);
    const repasse = Number(formData.get('governmentRepasseValue'));
    const cost = Number(formData.get('costPrice'));

    const updatedProduct = {
      ...editingProduct,
      farmaciaPopularData: {
        ...editingProduct.farmaciaPopularData!,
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
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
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

      {/* Import Modal Placeholder */}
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
              
              <div className="border-2 border-dashed border-gray-200 rounded-2xl p-12 mb-8 hover:border-brand-500 transition-colors cursor-pointer group">
                <Download className="mx-auto text-gray-300 group-hover:text-brand-500 mb-2" size={32} />
                <p className="text-sm font-bold text-gray-400 group-hover:text-brand-600">Arraste o arquivo aqui ou clique para selecionar</p>
              </div>

              <div className="flex gap-4 justify-center">
                <button onClick={() => setIsImportModalOpen(false)} className="btn-secondary min-w-[120px]">Cancelar</button>
                <button className="btn-primary min-w-[120px]">Processar Arquivo</button>
              </div>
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
              <tr className="bg-gray-50 text-gray-400 text-[9px] font-black uppercase tracking-widest border-b border-gray-100">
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
                          "px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest transition-all",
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
