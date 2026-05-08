import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Banknote,
  Users,
  BarChart3,
  Settings,
  Bell,
  Menu,
  Plus,
  LogOut,
  User as UserIcon,
  Clock,
  Keyboard,
  X,
  LockKeyhole,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useSystem } from './hooks/useSystem';
import { cn } from './lib/utils';
import AppLogo from './components/AppLogo';
import LoginScreen from './components/LoginScreen';
import FarmaciaPopularIcon from './components/FarmaciaPopularIcon';

// Pages Importer
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import POS from './pages/POS';
import Cashier from './pages/Cashier';
import Customers from './pages/Customers';
import Reports from './pages/Reports';
import SettingsPage from './pages/Settings';
import FarmaciaPopular from './pages/FarmaciaPopular';

type Page = 'dashboard' | 'estoque' | 'vendas' | 'caixa' | 'clientes' | 'farmacia_popular' | 'relatorios' | 'configuracoes';

const pageShortcutMap: Record<string, Page> = {
  '1': 'dashboard',
  '2': 'estoque',
  '3': 'vendas',
  '4': 'caixa',
  '5': 'clientes',
  '6': 'farmacia_popular',
  '7': 'relatorios',
  '8': 'configuracoes',
};

const isTypingTarget = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable;
};

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>(() => {
    const saved = localStorage.getItem('farmagestor_settings');
    if (saved) {
      try {
        const settings = JSON.parse(saved);
        const savedPage = settings.defaultStartPage as Page;
        return Object.values(pageShortcutMap).includes(savedPage) ? savedPage : 'vendas';
      } catch (e) {
        return 'vendas';
      }
    }
    return 'vendas';
  });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(() => sessionStorage.getItem('farmagestor_unlocked') === 'true');
  const system = useSystem();

  const pharmacyName = system.settings?.pharmacyName || 'FarmaGestor';

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, shortcut: 'Ctrl+1' },
    { id: 'estoque', label: 'Estoque', icon: Package, shortcut: 'Ctrl+2' },
    { id: 'vendas', label: 'Vendas', icon: ShoppingCart, shortcut: 'Ctrl+3' },
    { id: 'caixa', label: 'Caixa', icon: Banknote, shortcut: 'Ctrl+4' },
    { id: 'clientes', label: 'Clientes', icon: Users, shortcut: 'Ctrl+5' },
    { id: 'farmacia_popular', label: 'Farmácia Popular', icon: FarmaciaPopularIcon, shortcut: 'Ctrl+6' },
    { id: 'relatorios', label: 'Relatórios', icon: BarChart3, shortcut: 'Ctrl+7' },
  ] as const;
  const settingsMenuItem = { id: 'configuracoes', label: 'Configurações', icon: Settings, shortcut: 'Ctrl+8' } as const;
  const allMenuItems = [...menuItems, settingsMenuItem] as const;

  const lockSystem = () => {
    sessionStorage.removeItem('farmagestor_unlocked');
    setIsUnlocked(false);
    setIsShortcutsOpen(false);
  };

  useEffect(() => {
    document.title = `${pharmacyName} - FarmaGestor`;
  }, [pharmacyName]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isUnlocked) return;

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
  }, [isUnlocked, isShortcutsOpen]);

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard system={system} />;
      case 'estoque': return <Inventory system={system} />;
      case 'vendas': return <POS system={system} />;
      case 'caixa': return <Cashier system={system} />;
      case 'clientes': return (
        <Customers 
          system={system} 
          selectedCustomerId={selectedCustomerId} 
          setSelectedCustomerId={setSelectedCustomerId} 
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
      case 'relatorios': return <Reports system={system} />;
      case 'configuracoes': return <SettingsPage system={system} />;
      default: return <Dashboard system={system} />;
    }
  };

  if (!isUnlocked) {
    return (
      <LoginScreen
        settings={system.settings}
        persistence={system.persistence}
        onLogin={() => setIsUnlocked(true)}
      />
    );
  }

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <aside 
        className={cn(
          'bg-white border-r border-gray-200 transition-all duration-300 z-50 flex flex-col no-print',
          isSidebarOpen ? 'w-64' : 'w-20'
        )}
      >
        <div className="p-6 flex items-center gap-3">
          <AppLogo size="sm" />
          {isSidebarOpen && (
            <div className="min-w-0">
              <span className="block text-lg font-black text-gray-900 tracking-tight truncate">{pharmacyName}</span>
              <span className="block text-[10px] font-black uppercase tracking-widest text-brand-600">FarmaGestor</span>
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              title={item.label}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-sm font-medium',
                currentPage === item.id 
                  ? 'bg-brand-50 text-brand-700' 
                  : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <item.icon size={20} />
              {isSidebarOpen && <span className="flex-1 text-left">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-100 space-y-2">
          <button
            onClick={() => setCurrentPage(settingsMenuItem.id)}
            title={settingsMenuItem.label}
            className={cn(
              'w-full flex items-center gap-3 px-2 py-2.5 rounded-lg transition-all text-sm font-medium',
              currentPage === settingsMenuItem.id
                ? 'bg-brand-50 text-brand-700'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
            )}
          >
            <settingsMenuItem.icon size={20} />
            {isSidebarOpen && <span className="flex-1 text-left">{settingsMenuItem.label}</span>}
          </button>

          <button
            onClick={lockSystem}
            className="w-full flex items-center gap-3 px-2 py-3 rounded-lg hover:bg-red-50 transition-colors cursor-pointer group text-left"
            title="Bloquear sistema (Ctrl+L)"
          >
            <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 shrink-0">
              <UserIcon size={18} />
            </div>
            {isSidebarOpen && (
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-semibold truncate">Acesso Local</p>
                <p className="text-xs text-gray-500 truncate">{system.currentUser.role}</p>
              </div>
            )}
            {isSidebarOpen && <LogOut size={16} className="text-gray-400 group-hover:text-red-500" />}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Header */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 shrink-0 no-print">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-500"
              title="Abrir/fechar menu (Ctrl+B)"
            >
              <Menu size={20} />
            </button>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 capitalize leading-tight">
                {allMenuItems.find(i => i.id === currentPage)?.label}
              </h2>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest hidden sm:block">{pharmacyName}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsShortcutsOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full text-xs font-semibold text-gray-600 border border-gray-200 hover:bg-gray-200 transition-colors"
              title="Ver atalhos de teclado (F1)"
            >
              <Keyboard size={14} className="text-brand-600" />
              <span>F1 Atalhos</span>
            </button>

            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full text-xs font-semibold text-gray-600 border border-gray-200">
              <Clock size={14} className="text-brand-600" />
              <span>{new Date().toLocaleDateString('pt-BR')}</span>
            </div>
            
            <div className="relative">
              <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-500 relative" title="Alertas">
                <Bell size={20} />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
              </button>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 scroll-smooth">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="max-w-[1600px] mx-auto"
            >
              {renderPage()}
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
