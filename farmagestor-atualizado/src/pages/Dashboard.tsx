import React from 'react';
import { 
  TrendingUp, 
  ShoppingCart, 
  Package, 
  Users, 
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  LineChart, 
  Line,
  AreaChart,
  Area
} from 'recharts';
import { cn, formatCurrency } from '../lib/utils';
import FarmaciaPopularIcon from '../components/FarmaciaPopularIcon';

export default function Dashboard({ system }: { system: any }) {
  const { sales, products, customers, cashRegister } = system;

  // Calculate metrics
  const today = new Date().toISOString().split('T')[0];
  const salesToday = sales.filter((s: any) => s.date.startsWith(today));
  const totalSalesToday = salesToday.reduce((acc: number, curr: any) => acc + curr.total, 0);
  
  const getTotalStock = (p: any) => (p.batches || []).reduce((acc: number, b: any) => acc + b.quantity, 0);

  const lowStockCount = products.filter((p: any) => getTotalStock(p) <= p.minStock).length;
  const expiredCount = products.filter((p: any) => (p.batches || []).some((b: any) => new Date(b.expirationDate) < new Date())).length;
  const nearExpiryCount = products.filter((p: any) => (p.batches || []).some((b: any) => {
    const days = Math.ceil((new Date(b.expirationDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    return days > 0 && days <= 30;
  })).length;

  const pendingPayments = customers.reduce((acc: number, curr: any) => acc + curr.pendingAmount, 0);

  const pendingFPRepasse = sales
    .filter((s: any) => s.paymentMethod === 'Farmácia Popular' && s.farmaciaPopular?.governmentPaymentStatus === 'pendente')
    .reduce((acc: number, s: any) => acc + s.total, 0);

  // Chart data
  const chartData = [
    { name: 'Seg', sales: 1200 },
    { name: 'Ter', sales: 1900 },
    { name: 'Qua', sales: 1500 },
    { name: 'Qui', sales: 2100 },
    { name: 'Sex', sales: 2500 },
    { name: 'Sab', sales: 1800 },
    { name: 'Dom', sales: 900 },
  ];

  const stats = [
    { 
      label: 'Vendas do Dia', 
      value: formatCurrency(totalSalesToday), 
      icon: ShoppingCart, 
      color: 'bg-blue-500',
      trend: '+12.5%',
      trendUp: true
    },
    { 
      label: 'Vendas do Mês', 
      value: formatCurrency(24500.80), 
      icon: TrendingUp, 
      color: 'bg-green-500',
      trend: '+5.2%',
      trendUp: true
    },
    { 
      label: 'Repasse Pendente (FP)', 
      value: formatCurrency(pendingFPRepasse), 
      icon: FarmaciaPopularIcon, 
      color: 'bg-red-500',
      trend: '+Gov',
      trendUp: true
    },
    { 
      label: 'Valores Pendentes', 
      value: formatCurrency(pendingPayments), 
      icon: Users, 
      color: 'bg-orange-500',
      trend: '-2.1%',
      trendUp: false
    }
  ];

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, idx) => (
          <div key={idx} className="card p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className={cn("p-2 rounded-lg text-white", stat.color)}>
                <stat.icon size={20} />
              </div>
              {stat.trendUp !== null && (
                <div className={cn(
                  "flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full",
                  stat.trendUp ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
                )}>
                  {stat.trendUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                  {stat.trend}
                </div>
              )}
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">{stat.label}</p>
              <h3 className="text-2xl font-bold text-gray-900">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <div className="lg:col-span-2 card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold">Resumo de Vendas</h3>
              <p className="text-sm text-gray-500">Fluxo semanal de faturamento</p>
            </div>
            <select className="bg-gray-50 border border-gray-200 rounded-lg text-sm px-2 py-1 outline-none">
              <option>Esta Semana</option>
              <option>Últimos 30 Dias</option>
            </select>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f1f1" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#6b7280' }} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  tickFormatter={(val) => `R$ ${val}`}
                />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  formatter={(val: number) => [formatCurrency(val), 'Vendas']}
                />
                <Area 
                  type="monotone" 
                  dataKey="sales" 
                  stroke="#22c55e" 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#colorSales)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Alerts & Tasks */}
        <div className="card h-full flex flex-col">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-bold">Alertas Críticos</h3>
            <p className="text-sm text-gray-500">Ações imediatas necessárias</p>
          </div>
          <div className="p-4 space-y-4 flex-1">
            {expiredCount > 0 && (
              <div className="flex gap-4 p-3 bg-red-600 border border-red-700 rounded-xl text-white">
                <div className="p-2 bg-red-500 rounded-lg h-fit">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Produtos Vencidos</h4>
                  <p className="text-xs opacity-90 mt-1">
                    {expiredCount} produtos possuem lotes vencidos e devem ser removidos.
                  </p>
                </div>
              </div>
            )}

            {lowStockCount > 0 && (
              <div className="flex gap-4 p-3 bg-orange-50 border border-orange-100 rounded-xl">
                <div className="p-2 bg-orange-100 text-orange-600 rounded-lg h-fit">
                  <Package size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-orange-900">Estoque Baixo</h4>
                  <p className="text-xs text-orange-700 mt-1">
                    {lowStockCount} produtos atingiram o estoque mínimo.
                  </p>
                </div>
              </div>
            )}
            
            {nearExpiryCount > 0 && (
              <div className="flex gap-4 p-3 bg-blue-50 border border-blue-100 rounded-xl">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-lg h-fit">
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-blue-900">Vencimento Próximo</h4>
                  <p className="text-xs text-blue-700 mt-1">
                    {nearExpiryCount} produtos vencem nos próximos 30 dias.
                  </p>
                </div>
              </div>
            )}
          </div>
          
          <div className="p-4 bg-gray-50 border-t border-gray-100">
            <button className="w-full btn-secondary text-sm">
              Ver Todos os Alertas
            </button>
          </div>
        </div>
      </div>

      {/* Latest Sales Table */}
      <div className="card">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">Últimas Vendas</h3>
            <p className="text-sm text-gray-500">Movimentações recentes no PDV</p>
          </div>
          <button className="btn-secondary text-sm">Ver Relatório Completo</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">Cliente</th>
                <th className="px-6 py-3">Pagamento</th>
                <th className="px-6 py-3">Total</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-400 text-sm">
                    Nenhuma venda realizada hoje.
                  </td>
                </tr>
              ) : (
                sales.slice(0, 5).map((sale: any) => (
                  <tr key={sale.id} className="hover:bg-gray-50 transition-colors group text-sm">
                    <td className="px-6 py-4 font-mono font-medium text-brand-700">#{sale.id}</td>
                    <td className="px-6 py-4">{sale.customerName || 'Consumidor'}</td>
                    <td className="px-6 py-4">
                      {sale.paymentMethod === 'Farmácia Popular' ? (
                        <div className="flex items-center gap-1 text-red-600 font-bold text-[10px] uppercase">
                          <FarmaciaPopularIcon size={12} /> Farm. Popular
                        </div>
                      ) : (
                        sale.paymentMethod
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold">{formatCurrency(sale.total)}</td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        "badge",
                        sale.status === 'pago' ? "badge-success" : "badge-warning"
                      )}>
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-500">
                      {new Date(sale.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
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

// Relatórios no Dashboard Final
