import { batchQuantity, isExpired, isOutOfStock } from './lib/stock';
import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import {
  Bell,
  Search,
  Menu,
  LogOut,
  User as UserIcon,
  CalendarDays,
  Keyboard,
  X,
  LockKeyhole,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useSystem } from './hooks/useSystem';
import { useDailyClosing } from './hooks/useDailyClosing';
import DailySummary from './components/DailySummary';
import { cn } from './lib/utils';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, isEmailPasswordUser } from './lib/firebase';
import { accountStorageKey } from './lib/accountScope';
import AppLogo from './components/AppLogo';
import LoginScreen from './components/LoginScreen';
import SidebarIcon from './components/SidebarIcon';

// Pages Importer
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Inventory = lazy(() => import('./pages/Inventory'));
const POS = lazy(() => import('./pages/POS'));
const Cashier = lazy(() => import('./pages/Cashier'));
const Customers = lazy(() => import('./pages/Customers'));
const Reports = lazy(() => import('./pages/Reports'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const FarmaciaPopular = lazy(() => import('./pages/FarmaciaPopular'));
const Payables = lazy(() => import('./pages/Payables'));

type Page = 'dashboard' | 'estoque' | 'vendas' | 'caixa' | 'clientes' | 'farmacia_popular' | 'contas' | 'relatorios' | 'configuracoes';

const pageShortcutMap: Record<string, Page> = {
  '1': 'dashboard',
  '2': 'estoque',
  '3': 'vendas',
  '4': 'caixa',
  '5': 'clientes',
  '6': 'farmacia_popular',
  '7': 'contas',
  '8': 'relatorios',
  '9': 'configuracoes',
};

const isTypingTarget = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable;
};

export default function App() {
  const [account, setAccount] = useState<User | null>(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, user => setAccount(isEmailPasswordUser(user) ? user : null));
  }, []);

  return account
    ? React.createElement(AccountApp, { key: account.uid, account })
    : <LoginScreen />;
}

function AccountApp({ account }: { account: User }) {
  const system = useSystem(account);
  const dailyClosing = useDailyClosing(system);
  const alertStorageKey = accountStorageKey(account.uid, 'dismissed_alerts');
  const [currentPage, setCurrentPage] = useState<Page>(() => {
    const savedPage = system.settings.defaultStartPage as Page;
    return Object.values(pageShortcutMap).includes(savedPage) ? savedPage : 'vendas';
  });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<string | null>(null);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(alertStorageKey) || '[]');
      return Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : [];
    } catch {
      return [];
    }
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const pharmacyName = system.settings?.pharmacyName || 'FarmaGestor';


  const alertItems = useMemo(() => {
    const today = new Date();

    return (system.products || []).flatMap((product: any) => {
      const batches = product.batches || [];
      const items: { key: string; label: string; productName: string; className: string; labelClassName: string }[] = [];

      if (batches.some((batch: any) => batchQuantity(batch) > 0 && isExpired(batch))) {
        items.push({
          key: `expired-${product.id}`,
          label: 'VENCIDO',
          productName: product.name,
          className: 'bg-red-50',
          labelClassName: 'text-red-500',
        });
      }

      if (isOutOfStock(product)) {
        items.push({
          key: `out-of-stock-${product.id}`,
          label: 'SEM ESTOQUE',
          productName: product.name,
          className: 'bg-red-50',
          labelClassName: 'text-red-600',
        });
      }

      if (batches.some((batch: any) => {
        if (!batch.expirationDate || batchQuantity(batch) <= 0 || isExpired(batch)) return false;
        const days = Math.ceil((new Date(batch.expirationDate).getTime() - today.getTime()) / 86400000);
        return days > 0 && days <= 30;
      })) {
        items.push({
          key: `near-${product.id}`,
          label: 'VENCENDO',
          productName: product.name,
          className: 'bg-blue-50',
          labelClassName: 'text-blue-500',
        });
      }

      return items;
    });
  }, [system.products]);

  const visibleAlerts = useMemo(
    () => alertItems.filter((item) => !dismissedAlertKeys.includes(item.key)),
    [alertItems, dismissedAlertKeys]
  );

  useEffect(() => {
    const activeKeys = new Set(alertItems.map((item) => item.key));
    setDismissedAlertKeys((current) => current.filter((key) => activeKeys.has(key)));
  }, [alertItems]);

  useEffect(() => {
    try {
      localStorage.setItem(alertStorageKey, JSON.stringify(dismissedAlertKeys));
    } catch {
      // Alert preferences are optional when storage is full or unavailable.
    }
  }, [alertStorageKey, dismissedAlertKeys]);

  const clearVisibleAlerts = () => {
    if (visibleAlerts.length === 0) return;
    setDismissedAlertKeys((current) => Array.from(new Set([...current, ...visibleAlerts.map((item) => item.key)])));
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', shortcut: 'Ctrl+1' },
    { id: 'estoque', label: 'Estoque', shortcut: 'Ctrl+2' },
    { id: 'vendas', label: 'Vendas', shortcut: 'Ctrl+3' },
    { id: 'caixa', label: 'Caixa', shortcut: 'Ctrl+4' },
    { id: 'clientes', label: 'Clientes', shortcut: 'Ctrl+5' },
    { id: 'farmacia_popular', label: 'Farmácia Popular', shortcut: 'Ctrl+6' },
    { id: 'contas', label: 'Contas', shortcut: 'Ctrl+7' },
    { id: 'relatorios', label: 'Relatórios', shortcut: 'Ctrl+8' },
  ] as const;
  const settingsMenuItem = { id: 'configuracoes', label: 'Configurações', shortcut: 'Ctrl+9' } as const;
  const allMenuItems = [...menuItems, settingsMenuItem] as const;
  const globalResults = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    if (query.length < 2) return [];

    const productResults = (system.products || [])
      .filter((product: any) => product.name?.toLowerCase().includes(query) || product.barcode?.includes(query))
      .slice(0, 3)
      .map((product: any) => ({ id: product.id, label: product.name, meta: 'Produto', page: 'estoque' as Page }));

    const customerResults = (system.customers || [])
      .filter((customer: any) => customer.name?.toLowerCase().includes(query) || customer.cpf?.includes(query) || customer.phone?.includes(query))
      .slice(0, 3)
      .map((customer: any) => ({ id: customer.id, label: customer.name, meta: 'Cliente', page: 'clientes' as Page }));

    return [...productResults, ...customerResults].slice(0, 5);
  }, [globalSearch, system.products, system.customers]);

  const lockSystem = async () => {
    if (auth) await signOut(auth);
  };

  useEffect(() => {
    document.title = `${pharmacyName} - FarmaGestor`;
  }, [pharmacyName]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isShortcutsOpen) {
        event.preventDefault();
        setIsShortcutsOpen(false);
        return;
      }

      if (event.key === 'F1' || (event.ctrlKey && event.key === '/')) {
        event.preventDefault();
        setIsShortcutsOpen(true);
        return;
      }

      if (isTypingTarget(event.target)) return;

      if (event.ctrlKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setIsSidebarOpen((value) => !value);
        return;
      }

      if (event.ctrlKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        lockSystem();
        return;
      }

      if (event.ctrlKey && pageShortcutMap[event.key]) {
        event.preventDefault();
        setCurrentPage(pageShortcutMap[event.key]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isShortcutsOpen]);

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard system={system} onNavigateToInventory={(filter) => { setInventoryFilter(filter || null); setCurrentPage('estoque'); }} onNavigateToReports={() => setCurrentPage('relatorios')} />;
      case 'estoque': return <Inventory system={system} initialFilter={inventoryFilter} onFilterConsumed={() => setInventoryFilter(null)} />;
      case 'vendas': return <POS system={system} />;
      case 'caixa': return <Cashier system={system} />;
      case 'clientes': return (
        <Customers 
          system={system} 
          selectedCustomerId={selectedCustomerId} 
          setSelectedCustomerId={setSelectedCustomerId} 
          onNavigateToSales={() => setCurrentPage('vendas')}
          onNavigateToFarmaciaPopular={() => setCurrentPage('farmacia_popular')}
        />
      );
      case 'farmacia_popular': return (
        <FarmaciaPopular 
          system={system} 
          onNavigateToCustomer={(id) => {
            setSelectedCustomerId(id);
            setCurrentPage('clientes');
          }}
        />
      );
      case 'contas': return <Payables system={system} />;
      case 'relatorios': return <Reports system={system} />;
      case 'configuracoes': return <SettingsPage system={system} dailyClosing={dailyClosing} />;
      default: return <Dashboard system={system} />;
    }
  };

  return (
    <div className="flex h-screen bg-[#f8f9fa] overflow-hidden">
      {/* Sidebar */}
      <aside 
        className={cn(
          'bg-white/95 backdrop-blur border-r border-white/80 transition-all duration-300 z-50 flex flex-col no-print shadow-sm',
          isSidebarOpen ? 'w-72' : 'w-20'
        )}
      >
        <div className="px-5 py-6 flex items-center gap-3">
          <AppLogo size="sm" />
          {isSidebarOpen && (
            <div className="min-w-0">
              <span className="block text-lg font-bold text-gray-900 tracking-tight truncate">{pharmacyName}</span>
              <span className="block text-[10px] font-semibold text-brand-600">FarmaGestor · {versionLabel}</span>
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 space-y-1.5">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              title={item.label}
              className={cn(
                'relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ease-out text-sm font-semibold',
                currentPage === item.id 
                  ? 'bg-brand-50 text-brand-700 shadow-sm shadow-brand-100/70' 
                  : 'text-gray-500 hover:bg-gray-50 hover:text-brand-700'
              )}
            >
              {currentPage === item.id && (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-600" />
              )}
              <SidebarIcon name={item.id} />
              {isSidebarOpen && <span className="flex-1 text-left">{item.label}</span>}
              {isSidebarOpen && item.id === 'vendas' && (() => { try { const c = JSON.parse(sessionStorage.getItem(accountStorageKey(account.uid, 'pdv_cart'))||'[]'); return c.length > 0 ? <span className="text-[10px] font-black bg-orange-500 text-white px-1.5 py-0.5 rounded-full">{c.length}</span> : null; } catch { return null; } })()}
              {isSidebarOpen && <span className="text-[10px] font-bold text-gray-300">{item.shortcut.replace('Ctrl+', '')}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-100 space-y-2">
          <button
            onClick={() => setCurrentPage(settingsMenuItem.id)}
            title={settingsMenuItem.label}
            className={cn(
              'relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ease-out text-sm font-semibold',
              currentPage === settingsMenuItem.id
                ? 'bg-brand-50 text-brand-700 shadow-sm shadow-brand-100/70'
                : 'text-gray-500 hover:bg-gray-50 hover:text-brand-700'
            )}
          >
            {currentPage === settingsMenuItem.id && (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-600" />
            )}
            <SidebarIcon name={settingsMenuItem.id} />
            {isSidebarOpen && <span className="flex-1 text-left">{settingsMenuItem.label}</span>}
          </button>

          <button
            onClick={lockSystem}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-red-50 transition-all cursor-pointer group text-left"
            title="Bloquear sistema (Ctrl+L)"
          >
            <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 shrink-0">
              <UserIcon size={18} />
            </div>
            {isSidebarOpen && (
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-semibold truncate">Conta Firebase</p>
                <p className="text-xs text-gray-500 truncate">{account.email || 'Usuário autenticado'}</p>
              </div>
            )}
            {isSidebarOpen && <LogOut size={16} className="text-gray-400 group-hover:text-red-500" />}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Header */}
        <header className="h-[72px] bg-white/95 backdrop-blur border-b border-white/80 flex items-center justify-between gap-5 px-6 shrink-0 no-print">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors text-gray-500"
              title="Abrir/fechar menu (Ctrl+B)"
            >
              <Menu size={20} />
            </button>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 capitalize leading-tight">
                {allMenuItems.find(i => i.id === currentPage)?.label}
              </h2>
              <p className="text-[10px] text-gray-500 font-semibold hidden sm:block">{pharmacyName}</p>
            </div>
          </div>

          <div className="relative hidden lg:block flex-1 max-w-xl">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={globalSearch}
              onChange={(event) => setGlobalSearch(event.target.value)}
              placeholder="Buscar produtos, clientes ou CPF..."
              className="w-full rounded-2xl border border-gray-200 bg-gray-50/80 py-2.5 pl-10 pr-4 text-sm font-medium text-gray-700 placeholder:text-gray-400 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none"
            />
            {globalResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl shadow-gray-200/60 z-[80]">
                {globalResults.map((result) => (
                  <button
                    key={`${result.meta}-${result.id}`}
                    onClick={() => {
                      setCurrentPage(result.page);
                      setGlobalSearch('');
                    }}
                    className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-brand-50/70"
                  >
                    <span className="truncate text-sm font-bold text-gray-800">{result.label}</span>
                    <span className="ml-3 rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold tracking-wide text-gray-500">{result.meta}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsShortcutsOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-xl text-xs font-semibold text-gray-600 border border-gray-200 hover:bg-gray-100 transition-colors"
              title="Ver atalhos de teclado (F1)"
            >
              <Keyboard size={14} className="text-brand-600" />
              <span>F1 Atalhos</span>
            </button>

            <div className="hidden md:flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-xl text-xs font-semibold text-gray-600 border border-gray-200">
              <CalendarDays size={14} className="text-brand-600" />
              <span>{new Date().toLocaleDateString('pt-BR')}</span>
            </div>
            
            <div className="relative">
              <button className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors text-gray-500 relative" title="Alertas" onClick={() => setIsAlertsOpen(v => !v)}>
                <Bell size={20} />
                {visibleAlerts.length > 0 ? (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 bg-red-500 rounded-full border-2 border-white flex items-center justify-center text-[9px] font-black text-white px-0.5">{visibleAlerts.length}</span>
                ) : (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-gray-300 rounded-full border-2 border-white"></span>
                )}
              </button>
              {isAlertsOpen && (
                <div className="absolute right-0 top-full mt-2 w-[420px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-xl shadow-gray-200/60 z-[80] overflow-hidden">
                  <div className="p-4 border-b border-gray-100 flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-sm text-gray-800">Alertas do Sistema</h4>
                      <p className="text-[11px] text-gray-400 font-medium">{visibleAlerts.length} notificações pendentes</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={clearVisibleAlerts}
                        disabled={visibleAlerts.length === 0}
                        className="rounded-xl border border-gray-200 px-3 py-1.5 text-[11px] font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Limpar
                      </button>
                      <button onClick={() => setIsAlertsOpen(false)} className="text-gray-400 hover:text-gray-700 leading-none" title="Fechar"><X size={18} /></button>
                    </div>
                  </div>
                  <div className="p-3 space-y-2 max-h-96 overflow-y-auto">
                    {visibleAlerts.length === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-8">Nenhum alerta no momento.</p>
                    ) : (
                      visibleAlerts.map((item) => (
                        <div key={item.key} className={cn('flex items-center gap-3 p-3 rounded-xl text-xs', item.className)}>
                          <span className={cn('font-bold shrink-0 w-24', item.labelClassName)}>{item.label}</span>
                          <span className="text-gray-800 font-medium truncate flex-1">{item.productName}</span>
                          <button
                            onClick={() => setDismissedAlertKeys((current) => Array.from(new Set([...current, item.key])))}
                            className="text-gray-400 hover:text-gray-700"
                            title="Limpar este alerta"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="p-3 border-t border-gray-100 flex items-center justify-between gap-3">
                    <button className="text-xs font-bold text-brand-600 hover:text-brand-800 py-1" onClick={() => { setInventoryFilter('alertas'); setCurrentPage('estoque'); setIsAlertsOpen(false); }}>Ver todos no Estoque →</button>
                    {dismissedAlertKeys.length > 0 && (
                      <button className="text-[11px] font-bold text-gray-400 hover:text-gray-700" onClick={() => setDismissedAlertKeys([])}>Mostrar limpos</button>
                    )}
                  </div>
                </div>
              )}
            </div>
            <DailySummary
              system={system}
              automation={dailyClosing}
              onOpen={() => setIsAlertsOpen(false)}
              onNavigate={setCurrentPage}
            />
            <button
              onClick={lockSystem}
              className="hidden sm:flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 font-black border border-brand-100 hover:bg-brand-100"
              title="Bloquear sistema (Ctrl+L)"
            >
              {system.currentUser.name?.[0] || 'U'}
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="max-w-[1600px] mx-auto"
            >
              <Suspense fallback={<div className="p-8 text-gray-500">Carregando…</div>}>{renderPage()}</Suspense>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <AnimatePresence>
        {isShortcutsOpen && (
          <div
            className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm no-print"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsShortcutsOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center">
                    <Keyboard size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-gray-900">Atalhos de teclado</h3>
                    <p className="text-xs text-gray-400">Use para navegar mais rápido no balcão.</p>
                  </div>
                </div>
                <button onClick={() => setIsShortcutsOpen(false)} className="p-2 text-gray-400 hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                {allMenuItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                    <span className="font-bold text-gray-700">Abrir {item.label}</span>
                    <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">{item.shortcut}</kbd>
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Buscar no PDV</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">F2</kbd>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Finalizar venda</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">F4</kbd>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Campo de desconto</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">F6</kbd>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Abrir/fechar menu</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">Ctrl+B</kbd>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Bloquear sistema</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">Ctrl+L</kbd>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <span className="font-bold text-gray-700">Mostrar esta janela</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white border border-gray-200 font-black text-xs text-gray-500">F1</kbd>
                </div>
              </div>

              <div className="px-6 pb-6 flex justify-end">
                <button onClick={() => setIsShortcutsOpen(false)} className="btn-secondary">
                  <LockKeyhole size={16} /> Fechar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
import { versionLabel } from './lib/version';
