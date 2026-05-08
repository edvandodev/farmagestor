import React from 'react';
import {
  Building2,
  Bell,
  Database,
  Save,
  ShieldCheck,
  CreditCard,
  Percent,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Keyboard,
  HardDrive,
} from 'lucide-react';
import { exportAllDataAsCsv, exportAllDataAsXlsx } from '../lib/exportData';

export default function Settings({ system }: { system: any }) {
  const settings = system.settings || {};

  const updateSetting = (key: string, value: unknown) => {
    system.setSettings((previous: any) => ({ ...previous, [key]: value }));
  };

  const updateCardFee = (key: 'credit' | 'debit', value: number) => {
    system.setSettings((previous: any) => ({
      ...previous,
      cardFees: {
        ...(previous.cardFees || {}),
        [key]: value,
      },
    }));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Pharmacy Data */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <Building2 size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Dados da Farmácia</h3>
        </div>
        <div className="card p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase">Nome da farmácia</label>
              <input
                className="input-field font-bold"
                value={settings.pharmacyName || ''}
                onChange={(event) => updateSetting('pharmacyName', event.target.value)}
                placeholder="Ex.: Farmácia da Família"
              />
              <p className="text-[10px] text-gray-400">Esse nome aparece no login, menu e cabeçalho.</p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase">CNPJ</label>
              <input
                className="input-field"
                value={settings.cnpj || ''}
                onChange={(event) => updateSetting('cnpj', event.target.value)}
                placeholder="00.000.000/0000-00"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-bold text-gray-500 uppercase">Endereço completo</label>
              <input
                className="input-field"
                value={settings.address || ''}
                onChange={(event) => updateSetting('address', event.target.value)}
                placeholder="Rua, número, bairro, cidade/UF"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase">Telefone</label>
              <input
                className="input-field"
                value={settings.phone || ''}
                onChange={(event) => updateSetting('phone', event.target.value)}
                placeholder="(00) 00000-0000"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase">E-mail comercial</label>
              <input
                className="input-field"
                value={settings.email || ''}
                onChange={(event) => updateSetting('email', event.target.value)}
                placeholder="contato@farmacia.com"
              />
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <p className="text-xs text-gray-400">As alterações são salvas automaticamente no armazenamento atual.</p>
            <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-green-50 text-green-700 text-xs font-black uppercase tracking-widest">
              <Save size={14} /> Salvamento automático
            </span>
          </div>
        </div>
      </section>

      {/* Local Access */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <KeyRound size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Acesso local</h3>
        </div>
        <div className="card p-6">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8 items-start">
            <div className="space-y-5">
              <div>
                <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest">Tela de login simples</h4>
                <p className="text-xs text-gray-500 mt-1">
                  Para uso em um único computador, o sistema usa apenas um PIN local. Não foi criado cadastro de usuários.
                </p>
              </div>

              <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 border border-gray-100">
                <div>
                  <p className="text-sm font-bold text-gray-800">Exigir PIN ao abrir o sistema</p>
                  <p className="text-xs text-gray-400">Quando desligado, a tela de login terá apenas o botão Entrar.</p>
                </div>
                <button
                  type="button"
                  onClick={() => updateSetting('requireAccessPin', settings.requireAccessPin === false)}
                  className={settings.requireAccessPin !== false ? 'w-12 h-7 bg-brand-500 rounded-full relative p-1 transition-colors' : 'w-12 h-7 bg-gray-200 rounded-full relative p-1 transition-colors'}
                  title="Ativar/desativar PIN"
                >
                  <span className={settings.requireAccessPin !== false ? 'absolute right-1 top-1 w-5 h-5 bg-white rounded-full shadow-sm transition-all' : 'absolute left-1 top-1 w-5 h-5 bg-white rounded-full shadow-sm transition-all'} />
                </button>
              </div>

              <div className="space-y-1 max-w-sm">
                <label className="text-xs font-bold text-gray-500 uppercase">PIN de acesso</label>
                <input
                  type="password"
                  inputMode="numeric"
                  className="input-field font-black tracking-[0.35em]"
                  value={settings.accessPin || ''}
                  onChange={(event) => updateSetting('accessPin', event.target.value)}
                  placeholder="1234"
                />
                <p className="text-[10px] text-gray-400">PIN padrão do projeto: 1234. Altere para um número fácil para a família lembrar.</p>
              </div>
            </div>

            <div className="rounded-3xl bg-brand-50 border border-brand-100 p-5 text-brand-900">
              <ShieldCheck size={28} className="text-brand-600 mb-4" />
              <p className="text-sm font-black uppercase tracking-widest">Importante</p>
              <p className="text-xs leading-relaxed mt-2 text-brand-700">
                Esse PIN protege o uso do programa no computador. Ele não substitui as regras de segurança do Firebase quando o banco for ativado.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Database */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <Database size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Banco de Dados</h3>
        </div>
        <div className="card p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-gray-900">
                {system.persistence?.mode === 'firebase' ? 'Firebase conectado' : 'Modo local'}
              </p>
              <p className="text-xs text-gray-500">
                {system.persistence?.mode === 'firebase'
                  ? `Sincronizando no Firestore da loja: ${system.persistence.firebaseStoreId}`
                  : 'Configure as variáveis VITE_FIREBASE_* no arquivo .env.local para ativar o Firestore.'}
              </p>
            </div>
            <span className={system.persistence?.mode === 'firebase' ? 'px-3 py-1 rounded-full text-[10px] font-black uppercase bg-green-100 text-green-700' : 'px-3 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600'}>
              {system.persistence?.mode === 'firebase' ? 'Online' : 'LocalStorage'}
            </span>
          </div>
        </div>
      </section>

      {/* Export */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <Download size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Backup e exportação</h3>
        </div>
        <div className="card p-6">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-center">
            <div className="space-y-2">
              <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest">Exportar dados do sistema</h4>
              <p className="text-xs text-gray-500 leading-relaxed">
                Gera um arquivo com produtos, lotes, clientes, vendas, caixa, receitas, notas fiscais, movimentos de estoque e configurações. Use antes de atualizações importantes ou para guardar uma cópia mensal.
              </p>
              <div className="flex items-start gap-3 rounded-2xl bg-yellow-50 border border-yellow-100 p-4 mt-4">
                <HardDrive size={18} className="text-yellow-700 shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-800 leading-relaxed">
                  O arquivo é baixado na pasta padrão de downloads do Windows. O Excel (.xlsx) é o melhor para backup completo porque separa as informações em abas.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <button type="button" onClick={() => exportAllDataAsXlsx(system)} className="btn-primary py-4 font-black uppercase tracking-widest">
                <FileSpreadsheet size={20} /> Exportar .xlsx
              </button>
              <button type="button" onClick={() => exportAllDataAsCsv(system)} className="btn-secondary py-4 font-black uppercase tracking-widest">
                <FileText size={20} /> Exportar .csv
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Card Fees */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <CreditCard size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Taxas de Operadoras</h3>
        </div>
        <div className="card p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-gray-700">Configuração de Taxas</h4>
                <p className="text-xs text-gray-400">Ajuste as porcentagens cobradas pelas operadoras por cada transação.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cartão de Crédito</span>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      className="input-field pr-10 font-bold"
                      value={settings.cardFees?.credit ?? 3.5}
                      onChange={(event) => updateCardFee('credit', Number(event.target.value))}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">%</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cartão de Débito</span>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      className="input-field pr-10 font-bold"
                      value={settings.cardFees?.debit ?? 1.5}
                      onChange={(event) => updateCardFee('debit', Number(event.target.value))}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">%</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-brand-50/50 p-4 rounded-2xl border border-brand-100 flex items-start gap-4">
              <div className="p-2 bg-white rounded-lg text-brand-600 shadow-sm">
                <Percent size={20} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-brand-900">Importante:</p>
                <p className="text-[10px] text-brand-700 leading-relaxed">
                  Estas taxas são <strong>repassadas automaticamente ao cliente</strong> no momento da venda ao selecionar Crédito ou Débito como forma de pagamento.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* System Defaults */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-gray-900">
          <Database size={20} className="text-brand-600" />
          <h3 className="text-lg font-bold">Parâmetros do Sistema</h3>
        </div>
        <div className="card p-6 space-y-8">
          <div className="pt-2 border-b border-gray-100 pb-6">
            <div className="space-y-2 max-w-sm">
              <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Tela inicial do sistema</label>
              <select
                className="input-field font-bold text-sm"
                value={settings.defaultStartPage || 'vendas'}
                onChange={(event) => updateSetting('defaultStartPage', event.target.value)}
              >
                <option value="vendas">Vendas (PDV)</option>
                <option value="dashboard">Dashboard</option>
                <option value="estoque">Estoque</option>
                <option value="clientes">Clientes</option>
                <option value="caixa">Caixa</option>
                <option value="farmacia_popular">Farmácia Popular</option>
                <option value="relatorios">Relatórios</option>
              </select>
              <p className="text-[10px] text-gray-400">Define qual tela será exibida automaticamente ao abrir o FarmaGestor.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="flex gap-4">
              <div className="p-3 bg-gray-50 rounded-xl h-fit text-gray-400">
                <Bell size={24} />
              </div>
              <div className="space-y-3 flex-1">
                <h4 className="font-bold text-sm">Notificações de Estoque</h4>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Alerta de estoque baixo</span>
                  <div className="w-10 h-6 bg-brand-500 rounded-full relative p-1 cursor-pointer">
                    <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full" />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Alerta de validade (30 dias)</span>
                  <div className="w-10 h-6 bg-brand-500 rounded-full relative p-1 cursor-pointer">
                    <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full" />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="p-3 bg-gray-50 rounded-xl h-fit text-gray-400">
                <Keyboard size={24} />
              </div>
              <div className="space-y-3 flex-1">
                <h4 className="font-bold text-sm">Atalhos principais</h4>
                <div className="grid grid-cols-2 gap-2 text-[10px] text-gray-500">
                  <span>Ctrl+1 a Ctrl+8: telas</span>
                  <span>F2: buscar no PDV</span>
                  <span>F4: finalizar venda</span>
                  <span>Ctrl+L: bloquear</span>
                </div>
                <p className="text-[10px] text-gray-400">Pressione F1 em qualquer tela para ver todos os atalhos.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
