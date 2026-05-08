import React from 'react';
import { 
  BarChart3, 
  PieChart as PieChartIcon, 
  LineChart as LineChartIcon, 
  TrendingUp, 
  Calendar, 
  Download, 
  FileText,
  Filter,
  ArrowUp,
  ArrowDown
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
  LineChart,
  Line
} from 'recharts';
import { formatCurrency } from '../lib/utils';

export default function Reports({ system }: { system: any }) {
  const { sales, products, movements } = system;

  const COLORS = ['#22c55e', '#ef4444', '#3b82f6', '#f59e0b', '#8b5cf6'];

  const salesByCategory = [
    { name: 'Medicamentos', value: 4500 },
    { name: 'Higiene', value: 1200 },
    { name: 'Beleza', value: 800 },
    { name: 'Suplementos', value: 3000 },
    { name: 'Outros', value: 500 },
  ];

  const profitData = [
    { name: 'Jan', profit: 4500, expenses: 2000 },
    { name: 'Fev', profit: 5200, expenses: 2200 },
    { name: 'Mar', profit: 4800, expenses: 2100 },
    { name: 'Abr', profit: 6100, expenses: 2800 },
    { name: 'Mai', profit: 5900, expenses: 2500 },
  ];

  return (
    <div className="space-y-6">
       <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Relatórios Gerenciais</h2>
            <p className="text-sm text-gray-500">Análise detalhada de vendas, estoque e lucro</p>
          </div>
          <div className="flex gap-2">
            <button className="btn-secondary">
              <Calendar size={18} /> Últimos 30 Dias
            </button>
            <button className="btn-primary">
              <Download size={18} /> Exportar PDF
            </button>
          </div>
       </div>

       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue Source (Pie) */}
          <div className="card p-6">
            <h4 className="font-bold mb-6 flex items-center gap-2">
              <PieChartIcon size={18} className="text-brand-600" />
              Vendas por Categoria
            </h4>
            <div className="h-[300px]">
               <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={salesByCategory}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {salesByCategory.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Legend verticalAlign="bottom" height={36}/>
                  </PieChart>
               </ResponsiveContainer>
            </div>
          </div>

          {/* Profit Growth (Line) */}
          <div className="card p-6">
            <h4 className="font-bold mb-6 flex items-center gap-2">
              <TrendingUp size={18} className="text-brand-600" />
              Evolução Mensal (Lucro vs Despesas)
            </h4>
            <div className="h-[300px]">
               <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={profitData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f1f1" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis axisLine={false} tickLine={false} tickFormatter={(val) => `R$${val}`} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: 'none' }} />
                    <Legend />
                    <Bar dataKey="profit" name="Lucro Líquido" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Despesas Operacionais" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
               </ResponsiveContainer>
            </div>
          </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="card p-6 border-l-4 border-l-green-500">
             <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Ticket Médio</p>
             <h4 className="text-2xl font-bold">R$ 58,90</h4>
             <span className="text-xs text-green-600 flex items-center gap-1 mt-2">
               <ArrowUp size={12} /> 4.2% em relação ao mês passado
             </span>
          </div>
          <div className="card p-6 border-l-4 border-l-blue-500">
             <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Markup Médio</p>
             <h4 className="text-2xl font-bold">124%</h4>
             <span className="text-xs text-blue-600 flex items-center gap-1 mt-2">
               Saldo de metas positivo
             </span>
          </div>
          <div className="card p-6 border-l-4 border-l-purple-500">
             <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Produtos Vendidos</p>
             <h4 className="text-2xl font-bold">1.248 un</h4>
             <span className="text-xs text-gray-400 flex items-center gap-1 mt-2">
               Nas últimas 4 semanas
             </span>
          </div>
       </div>
    </div>
  );
}
