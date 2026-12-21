import { paymentLabel } from '../lib/paymentLabel';
import { batchQuantity, isExpired, isOutOfStock, localDate, minimumStock } from '../lib/stock';
import type { Product } from '../types';
import React, { useState } from 'react';
import { 
  TrendingUp, 
  ShoppingCart, 
  Package, 
  Users, 
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  TrendingDown,
  ShoppingBag
} from 'lucide-react';
import { 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart,
  Area,
  XAxis,
  YAxis
} from 'recharts';
import { cn, formatCurrency } from '../lib/utils';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';

export default function Dashboard({ system, onNavigateToInventory, onNavigateToReports }: {
  system: any; 
  onNavigateToInventory?: (filter?: string) => void;
  onNavigateToReports?: () => void;
}) {
  const { sales, products, customers, cashRegister } = system;
  const [chartRange, setChartRange] = useState<'week' | 'month'>('week');

  // Metrics
  const today = localDate();
  const salesToday = sales.filter((s: any) => localDate(new Date(s.date)) === today && s.status !== 'cancelado');
  const totalSalesToday = salesToday.reduce((acc: number, curr: any) => acc + curr.total, 0);

  const outOfStockProducts: Product[] = products.filter((p: Product) => isOutOfStock(p));
  const outOfStockCount = outOfStockProducts.length;
  const expiredCount = products.filter((p: any) =>
    (p.batches || []).some((b: any) => batchQuantity(b) > 0 && isExpired(b))
  ).length;
  const nearExpiryCount = products.filter((p: any) =>
    (p.batches || []).some((b: any) => {
      if (!b.expirationDate || batchQuantity(b) <= 0 || isExpired(b)) return false;
      const days = Math.ceil((new Date(b.expirationDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return days > 0 && days <= 30;
    })
  ).length;

  const pendingPayments = customers.reduce((acc: number, curr: any) => acc + curr.pendingAmount, 0);

  const pendingFPRepasse = sales
    .filter((s: any) => s.paymentMethod === 'Farmácia Popular' && s.farmaciaPopular?.governmentPaymentStatus === 'pendente')
    .reduce((acc: number, s: any) => acc + s.total, 0);

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  const totalSalesMonth = sales
    .filter((s: any) => new Date(s.date) >= startOfMonth && s.status !== 'cancelado')
    .reduce((acc: number, curr: any) => acc + Number(curr.total || 0), 0);

  // Margem de lucro do dia (CMV)
  const todayCost = salesToday.reduce((acc: number, sale: any) => {
    return acc + (sale.items || []).reduce((itemAcc: number, item: any) => {
      return itemAcc + (item.totalCost ?? (Number(item.costPrice || 0) * Number(item.quantity || 0)));
    }, 0);
  }, 0);
  const todayMargin = totalSalesToday > 0 ? ((totalSalesToday - todayCost) / totalSalesToday) * 100 : 0;

  // Chart data
  const weekLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const weekData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = localDate(date);
    const daySales = sales.filter((s: any) => localDate(new Date(s.date)) === key && s.status !== 'cancelado');
    const revenue = daySales.reduce((acc: number, curr: any) => acc + Number(curr.total || 0), 0);
    const cost = daySales.reduce((acc: number, sale: any) =>
      acc + (sale.items || []).reduce((ia: number, item: any) => ia + (item.totalCost ?? (Number(item.costPrice || 0) * Number(item.quantity || 0))), 0), 0);
    return { name: weekLabels[date.getDay()], vendas: revenue, lucro: revenue - cost };
  });

  const monthData = Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - index));
    const key = localDate(date);
    const daySales = sales.filter((s: any) => localDate(new Date(s.date)) === key && s.status !== 'cancelado');
    const revenue = daySales.reduce((acc: number, curr: any) => acc + Number(curr.total || 0), 0);
    const cost = daySales.reduce((acc: number, sale: any) =>
      acc + (sale.items || []).reduce((ia: number, item: any) => ia + (item.totalCost ?? (Number(item.costPrice || 0) * Number(item.quantity || 0))), 0), 0);
    return { name: `${date.getDate()}/${date.getMonth() + 1}`, vendas: revenue, lucro: revenue - cost };
  });

  const chartData = chartRange === 'week' ? weekData : monthData;

  // Últimas 5 vendas (mais recentes primeiro)
  const recentSales = [...sales].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

  const stats = [
    {
      label: 'Vendas do Dia',
      value: formatCurrency(totalSalesToday),
      icon: ShoppingCart,
      color: 'bg-brand-50 text-brand-600 border-brand-100',
      badge: `${salesToday.length} vendas`,
      badgeColor: 'bg-green-50 text-green-600',
      accent: 'border-l-brand-500',
    },
    {
      label: 'Margem do Dia',
      value: `${todayMargin.toFixed(1)}%`,
      icon: TrendingUp,
      color: 'bg-green-50 text-green-600 border-green-100',
      badge: todayCost > 0 ? `CMV: ${formatCurrency(todayCost)}` : 'Sem vendas hoje',
      badgeColor: 'bg-green-50 text-green-600',
      accent: 'border-l-green-500',
    },
    {
      label: 'Repasse Pendente (FP)',
      value: formatCurrency(pendingFPRepasse),
      icon: FarmaciaPopularIcon,
      color: 'bg-red-50 text-red-600 border-red-100',
      badge: 'A receber gov.',
      badgeColor: 'bg-red-50 text-red-600',
      accent: 'border-l-red-500',
    },
    {
      label: 'Valores Pendentes',
      value: formatCurrency(pendingPayments),
      icon: Users,
      color: 'bg-orange-50 text-orange-600 border-orange-100',
      badge: 'Vendas a prazo',
      badgeColor: 'bg-orange-50 text-orange-600',
      accent: 'border-l-orange-500',
    },
  ];

  const hasAlerts = expiredCount > 0 || outOfStockCount > 0 || nearExpiryCount > 0;

  return (
    <div className="page-shell">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, idx) => (
          <div key={idx} className={cn('card card-hover p-5 flex flex-col gap-4 border-l-4', stat.accent)}>
            <div className="flex items-center justify-between">
              <div className={cn('p-2.5 rounded-2xl border', stat.color)}>
                <stat.icon size={20} />
              </div>
              <div className={cn('flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full', stat.badgeColor)}>
                {stat.badge}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">{stat.label}</p>
              <h3 className="text-2xl font-extrabold text-gray-900 tracking-tight">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart — com filtro de período funcionando */}
        <div className="lg:col-span-2 card card-hover p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="section-heading">Resumo de Vendas</h3>
              <p className="section-subtitle">Faturamento e lucro estimado</p>
            </div>
            <select
              className="input-field w-auto text-sm py-2"
              value={chartRange}
              onChange={(e) => setChartRange(e.target.value as 'week' | 'month')}
            >
              <option value="week">Esta Semana</option>
              <option value="month">Últimos 30 Dias</option>
            </select>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  dy={10}
                  interval={chartRange === 'month' ? 4 : 0}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  tickFormatter={(val) => `R$${val}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: '0 12px 30px rgba(15,23,42,0.08)' }}
                  formatter={(val: number, name: string) => [formatCurrency(val), name === 'vendas' ? 'Faturamento' : 'Lucro Estimado']}
                />
                <Area type="monotone" dataKey="vendas" stroke="#2563EB" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSales)" />
                <Area type="monotone" dataKey="lucro" stroke="#16a34a" strokeWidth={2} strokeDasharray="4 2" fillOpacity={1} fill="url(#colorProfit)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-5 mt-3 text-xs text-gray-400 font-medium">
            <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-blue-500 inline-block rounded"></span>Faturamento</span>
            <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-green-500 inline-block rounded border-dashed"></span>Lucro estimado</span>
          </div>
        </div>

        {/* Alertas Críticos — com botão funcionando */}
        <div className="card card-hover h-full flex flex-col">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-bold">Alertas Críticos</h3>
            <p className="text-sm text-gray-500">Ações imediatas necessárias</p>
          </div>
          <div className="p-4 space-y-4 flex-1">
            {!hasAlerts && (
              <div className="flex gap-4 p-3 bg-green-50 border border-green-100 rounded-2xl">
                <div className="p-2 bg-green-100 text-green-600 rounded-xl h-fit">
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-green-900">Tudo em ordem!</h4>
                  <p className="text-xs text-green-700 mt-1">Nenhum alerta crítico no momento.</p>
                </div>
              </div>
            )}
            {expiredCount > 0 && (
              <div
                className="flex gap-4 p-3 bg-red-50 border border-red-100 rounded-2xl text-red-900 cursor-pointer hover:bg-red-100 transition-colors"
                onClick={() => onNavigateToInventory?.('vencido')}
                title="Clique para ver produtos vencidos no estoque"
              >
                <div className="p-2 bg-red-100 text-red-600 rounded-xl h-fit">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Produtos Vencidos</h4>
                  <p className="text-xs text-red-700 mt-1">
                    {expiredCount} produto{expiredCount > 1 ? 's' : ''} com lotes vencidos. Clique para ver.
                  </p>
                </div>
              </div>
            )}
            {outOfStockCount > 0 && (
              <div
                className="flex gap-4 p-3 bg-red-50 border border-red-100 rounded-2xl cursor-pointer hover:bg-red-100 transition-colors"
                onClick={() => onNavigateToInventory?.('sem_estoque')}
                title="Clique para ver produtos sem estoque"
              >
                <div className="p-2 bg-red-100 text-red-600 rounded-xl h-fit">
                  <Package size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-red-900">Sem Estoque</h4>
                  <p className="text-xs text-red-700 mt-1">
                    {outOfStockCount} produto{outOfStockCount > 1 ? 's' : ''} sem estoque disponível. Clique para ver.
                  </p>
                </div>
              </div>
            )}
            {nearExpiryCount > 0 && (
              <div
                className="flex gap-4 p-3 bg-brand-50 border border-brand-100 rounded-2xl cursor-pointer hover:bg-brand-100 transition-colors"
                onClick={() => onNavigateToInventory?.('vencendo')}
                title="Clique para ver produtos vencendo em breve"
              >
                <div className="p-2 bg-brand-100 text-brand-600 rounded-xl h-fit">
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-blue-900">Vencimento Próximo</h4>
                  <p className="text-xs text-blue-700 mt-1">
                    {nearExpiryCount} produto{nearExpiryCount > 1 ? 's' : ''} vencem nos próximos 30 dias.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 bg-gray-50/70 border-t border-gray-100">
            <button
              className="w-full btn-secondary text-sm"
              onClick={() => onNavigateToInventory?.('alertas')}
            >
              Ver Todos os Alertas no Estoque
            </button>
          </div>
        </div>
      </div>

      {/* Lista de Compras Automática */}
      {outOfStockCount > 0 && (
        <div className="card card-hover">
          <div className="p-6 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold flex items-center gap-2">
                <ShoppingBag size={18} className="text-orange-500" />
                Lista de Compras Sugerida
              </h3>
              <p className="text-sm text-gray-500">Produtos sem estoque disponível que precisam de reposição</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="px-6 py-3">Produto</th>
                  <th className="px-6 py-3">Fornecedor Padrão</th>
                  <th className="px-6 py-3">Estoque Atual</th>
                  <th className="px-6 py-3">Estoque Mínimo</th>
                  <th className="px-6 py-3">Qtd. Sugerida</th>
                </tr>
              </thead>
              <tbody>
                {outOfStockProducts
                  .slice(0, 8)
                  .map(p => {
                    const minimum = minimumStock(p);
                    const suggested = Math.max(1, minimum * 2);
                    return (
                      <tr key={p.id} className="group text-sm">
                        <td className="px-6 py-3 font-semibold text-gray-800">{p.name}</td>
                        <td className="px-6 py-3 text-gray-500">{p.defaultSupplier || '—'}</td>
                        <td className="px-6 py-3">
                          <span className="font-bold text-red-600">
                            0 {p.saleUnit || 'un'}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-gray-500">{minimum} {p.saleUnit || 'un'}</td>
                        <td className="px-6 py-3">
                          <span className="font-black text-brand-700">{suggested} {p.saleUnit || 'un'}</span>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Últimas Vendas — ordenadas por data decrescente */}
      <div className="card card-hover">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">Últimas Vendas</h3>
            <p className="text-sm text-gray-500">Movimentações mais recentes no PDV</p>
          </div>
          <button className="btn-secondary text-sm" onClick={() => onNavigateToReports?.()}>
            Ver Relatório Completo
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">Cliente</th>
                <th className="px-6 py-3">Pagamento</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Data/Hora</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-400 text-sm">
                    Nenhuma venda registrada.
                  </td>
                </tr>
              ) : (
                recentSales.map((sale: any) => (
                  <tr key={sale.id} className="group text-sm">
                    <td className="px-6 py-4 font-mono font-medium text-brand-700">#{sale.id.slice(-6)}</td>
                    <td className="px-6 py-4">{sale.customerName || 'Consumidor'}</td>
                    <td className="px-6 py-4">
                      {sale.paymentMethod === 'Farmácia Popular' ? (
                        <div className="flex items-center gap-1 text-red-600 font-bold text-[10px] uppercase">
                          <FarmaciaPopularIcon size={12} /> Farm. Popular
                        </div>
                      ) : (
                        paymentLabel(sale.paymentMethod)
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold">{formatCurrency(sale.total)}</td>
                    <td className="px-6 py-4">
                      <span className={cn('badge', sale.status === 'pago' ? 'badge-success' : 'badge-warning')}>
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-500">
                      {new Date(sale.date).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
