import { paymentLabel } from '../lib/paymentLabel';
import { availableStock, batchQuantity, isExpired, localDate } from '../lib/stock';
import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  Calendar,
  Download,
  ArrowUp,
  ArrowDown,
  ShoppingCart,
  Package,
  DollarSign,
  BarChart3
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area
} from 'recharts';
import { cn, formatCurrency } from '../lib/utils';

const COLORS = ['#2563EB', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

type Range = '7' | '30' | '90';

export default function Reports({ system }: { system: any }) {
  const { sales, products, customers, movements, inventoryMovements = [] } = system;
  const [range, setRange] = useState<Range>('30');

  const rangeLabel: Record<Range, string> = { '7': 'Últimos 7 dias', '30': 'Últimos 30 dias', '90': 'Últimos 90 dias' };

  const cutoff = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - (Number(range) - 1));
    d.setHours(0, 0, 0, 0);
    return d;
  }, [range]);

  const filteredSales = useMemo(
    () => sales.filter((s: any) => new Date(s.date) >= cutoff && s.status !== 'cancelado' && s.status !== 'estorno_parcial'),
    [sales, cutoff]
  );

  // Revenue totals
  const totalRevenue = filteredSales.reduce((a: number, s: any) => a + Number(s.total || 0), 0);
  const totalCost = filteredSales.reduce((a: number, s: any) =>
    a + (s.items || []).reduce((ia: number, item: any) => ia + Number(item.totalCost ?? (Number(item.costPrice || 0) * Number(item.quantity || 0))), 0), 0);
  const totalProfit = totalRevenue - totalCost;
  const avgTicket = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;
  const marginPct = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
  const totalItemsSold = filteredSales.reduce((a: number, s: any) =>
    a + (s.items || []).reduce((ia: number, item: any) => ia + Number(item.quantity || 0), 0), 0);

  // Daily chart data
  const dailyData = useMemo(() => {
    const days = Number(range);
    return Array.from({ length: days }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
      const key = localDate(date);
      const daySales = filteredSales.filter((s: any) => localDate(new Date(s.date)) === key && s.status !== 'cancelado' && s.status !== 'estorno_parcial');
      const revenue = daySales.reduce((a: number, s: any) => a + Number(s.total || 0), 0);
      const cost = daySales.reduce((a: number, s: any) =>
        a + (s.items || []).reduce((ia: number, item: any) => ia + Number(item.totalCost ?? 0), 0), 0);
      return {
        name: `${date.getDate()}/${date.getMonth() + 1}`,
        faturamento: revenue,
        lucro: revenue - cost,
        cmv: cost,
      };
    });
  }, [filteredSales, range]);

  // Payment method breakdown
  const paymentBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    filteredSales.forEach((s: any) => {
      map[s.paymentMethod] = (map[s.paymentMethod] || 0) + Number(s.total || 0);
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name: paymentLabel(name), value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredSales]);

  // Top 10 products by revenue
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; revenue: number; qty: number; profit: number }> = {};
    filteredSales.forEach((s: any) => {
      (s.items || []).forEach((item: any) => {
        const id = item.productId;
        if (!map[id]) map[id] = { name: item.productName, revenue: 0, qty: 0, profit: 0 };
        map[id].revenue += Number(item.totalPrice || 0);
        map[id].qty += Number(item.quantity || 0);
        map[id].profit += Number(item.totalPrice || 0) - Number(item.totalCost ?? (Number(item.costPrice || 0) * Number(item.quantity || 0)));
      });
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [filteredSales]);

  // Manual exits (despesas) from movements
  const totalExpenses = movements
    .filter((m: any) => m.type === 'saída' && (m.origin === 'manual' || m.origin === 'conta') && new Date(m.date) >= cutoff)
    .reduce((a: number, m: any) => a + Number(m.amount || 0), 0);
  const lossesQuantity = inventoryMovements.filter((m: any) => ['Perda', 'Vencimento'].includes(m.type) && new Date(m.date) >= cutoff).reduce((sum: number, m: any) => sum + Number(m.quantity || 0), 0);

  // Previous period for comparison
  const prevCutoff = useMemo(() => {
    const d = new Date(cutoff);
    d.setDate(d.getDate() - Number(range));
    return d;
  }, [cutoff, range]);
  const prevSales = sales.filter((s: any) => {
    const d = new Date(s.date);
    return d >= prevCutoff && d < cutoff && s.status !== 'cancelado' && s.status !== 'estorno_parcial';
  });
  const prevRevenue = prevSales.reduce((a: number, s: any) => a + Number(s.total || 0), 0);
  const revGrowth = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : null;

  const handleExport = () => {
    const rows = [
      ['Data', 'ID', 'Cliente', 'Pagamento', 'Total', 'Status'],
      ...filteredSales.map((s: any) => [
        new Date(s.date).toLocaleDateString('pt-BR'),
        s.id,
        s.customerName || 'Consumidor',
        paymentLabel(s.paymentMethod),
        s.total.toFixed(2).replace('.', ','),
        s.status,
      ]),
    ];
    const csv = rows.map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_${range}dias_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Relatórios Gerenciais</h2>
          <p className="text-sm text-gray-500">Análise real de vendas, CMV e lucratividade</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {(['7', '30', '90'] as Range[]).map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={cn(
                'px-4 py-2 rounded-xl text-sm font-bold transition-all border',
                range === r
                  ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-brand-300'
              )}
            >
              {rangeLabel[r]}
            </button>
          ))}
          <button className="btn-primary text-sm" onClick={handleExport}>
            <Download size={16} /> Exportar CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Faturamento', value: formatCurrency(totalRevenue), icon: DollarSign, color: 'text-blue-600 bg-blue-50 border-blue-100', sub: revGrowth !== null ? `${revGrowth >= 0 ? '+' : ''}${revGrowth.toFixed(1)}% vs período anterior` : '' },
          { label: 'Lucro Bruto', value: formatCurrency(totalProfit), icon: TrendingUp, color: 'text-green-600 bg-green-50 border-green-100', sub: `Margem: ${marginPct.toFixed(1)}%` },
          { label: 'CMV (Custo)', value: formatCurrency(totalCost), icon: Package, color: 'text-red-600 bg-red-50 border-red-100', sub: totalRevenue > 0 ? `${((totalCost / totalRevenue) * 100).toFixed(1)}% do faturamento` : '' },
          { label: 'Despesas', value: formatCurrency(totalExpenses), icon: ArrowDown, color: 'text-orange-600 bg-orange-50 border-orange-100', sub: 'Saídas manuais do caixa' },
          { label: 'Ticket Médio', value: formatCurrency(avgTicket), icon: ShoppingCart, color: 'text-purple-600 bg-purple-50 border-purple-100', sub: `${filteredSales.length} vendas` },
          { label: 'Itens Vendidos', value: totalItemsSold.toString(), icon: BarChart3, color: 'text-teal-600 bg-teal-50 border-teal-100', sub: 'Unidades no período' },
          { label: 'Perdas / vencimentos', value: String(lossesQuantity), icon: ArrowDown, color: 'text-orange-600 bg-orange-50 border-orange-100', sub: 'Unidades baixadas no período' },
        ].map((kpi, i) => (
          <div key={i} className={cn('card p-4 border', kpi.color.split(' ').find(c => c.startsWith('border')))}>
            <div className={cn('p-2 rounded-xl w-fit mb-3', kpi.color.split(' ').filter(c => !c.startsWith('text')).join(' '))}>
              <kpi.icon size={16} className={kpi.color.split(' ')[0]} />
            </div>
            <p className="text-xs text-gray-500 font-medium">{kpi.label}</p>
            <p className="text-lg font-black text-gray-900 mt-0.5">{kpi.value}</p>
            {kpi.sub && <p className="text-[10px] text-gray-400 mt-1">{kpi.sub}</p>}
          </div>
        ))}
      </div>

      {/* Faturamento e Lucro por Dia */}
      <div className="card p-6">
        <h4 className="font-bold mb-1 flex items-center gap-2">
          <TrendingUp size={18} className="text-brand-600" />
          Faturamento e Lucro — {rangeLabel[range]}
        </h4>
        <p className="text-xs text-gray-400 mb-4">Comparativo diário de receita e margem real</p>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyData}>
              <defs>
                <linearGradient id="gradFat" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradLuc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16a34a" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9ca3af' }} interval={Math.ceil(dailyData.length / 10)} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={v => `R$${v}`} />
              <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #E5E7EB' }} formatter={(v: number, n: string) => [formatCurrency(v), n === 'faturamento' ? 'Faturamento' : 'Lucro']} />
              <Area type="monotone" dataKey="faturamento" stroke="#2563EB" strokeWidth={2.5} fill="url(#gradFat)" />
              <Area type="monotone" dataKey="lucro" stroke="#16a34a" strokeWidth={2} strokeDasharray="4 2" fill="url(#gradLuc)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="flex gap-5 mt-2 text-xs text-gray-400">
          <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-blue-600 inline-block rounded"></span>Faturamento</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-green-600 inline-block rounded"></span>Lucro estimado</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Forma de Pagamento */}
        <div className="card p-6">
          <h4 className="font-bold mb-4">Faturamento por Forma de Pagamento</h4>
          {paymentBreakdown.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sem dados no período</p>
          ) : (
            <>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={paymentBreakdown} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4} dataKey="value">
                      {paymentBreakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 mt-2">
                {paymentBreakdown.map((item, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }}></span>
                      <span className="text-gray-600 font-medium">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-400">{totalRevenue > 0 ? ((item.value / totalRevenue) * 100).toFixed(1) : 0}%</span>
                      <span className="font-bold text-gray-800">{formatCurrency(item.value)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Top 10 Produtos */}
        <div className="card p-6">
          <h4 className="font-bold mb-4">Top 10 Produtos por Faturamento</h4>
          {topProducts.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sem dados no período</p>
          ) : (
            <div className="space-y-2.5">
              {topProducts.map((p, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs font-black text-gray-300 w-5 shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800 truncate">{p.name}</p>
                    <div className="h-1.5 bg-gray-100 rounded-full mt-1">
                      <div
                        className="h-1.5 bg-brand-500 rounded-full"
                        style={{ width: `${topProducts[0].revenue > 0 ? (p.revenue / topProducts[0].revenue) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-gray-900">{formatCurrency(p.revenue)}</p>
                    <p className="text-[10px] text-gray-400">{p.qty} un.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
