import UpdateSettings from '../components/UpdateSettings';
import { downloadBackup, validateBackup, restoreBackup } from '../lib/backup';
import { useToast } from '../components/ToastProvider';
import React from 'react';
import {
  Building2,
  Bell,
  Database,
  RefreshCw,
  ShieldCheck,
  CreditCard,
  Percent,
  Download,
  FileSpreadsheet,
  FileText,
  Keyboard,
  HardDrive,
} from 'lucide-react';
import { exportAllDataAsCsv, exportAllDataAsXlsx } from '../lib/exportData';
import { accountStorageKey } from '../lib/accountScope';
import DailyClosingSettings from '../components/DailyClosingSettings';
import type { useDailyClosing } from '../hooks/useDailyClosing';

export default function Settings({ system, dailyClosing }: { system: any; dailyClosing: ReturnType<typeof useDailyClosing> }) {
  const settings = system.settings || {};
  const toast = useToast();
  const handleRestore = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try {
      const backup = validateBackup(JSON.parse(await file.text()));
      const count = (backup.data.products as any[]).length;
      if (!window.confirm('Restaurar backup de ' + new Date(backup.createdAt).toLocaleString('pt-BR') + ' com ' + count + ' produtos? Os dados atuais serão substituídos. Exporte um backup antes de continuar.')) return;
      restoreBackup(system.localStore, backup, system.persistence.mode === 'firebase');
      for (const key of ['pdv_cart', 'pdv_customer', 'pdv_held']) {
        sessionStorage.removeItem(accountStorageKey(system.accountUid, key));
      }
      toast.success('Backup restaurado.');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Erro ao restaurar backup.'); }
  };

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

  const [active, setActive] = React.useState('Farmácia');
  const groups = [
    { label: 'Farmácia', icon: Building2 },
    { label: 'Fechamento', icon: Bell },
    { label: 'Dados e acesso', icon: Database },
    { label: 'Sistema', icon: RefreshCw },
  ];

  return (
    <div className="settings-page mx-auto max-w-5xl space-y-5 pb-6">
      <nav aria-label="Configurações" className="card grid grid-cols-2 gap-1 p-1.5 lg:grid-cols-4">
        {groups.map(({ label, icon: Icon }) => (
          <button key={label} type="button" aria-pressed={active === label} onClick={() => setActive(label)}
            className={`flex items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-semibold ${active === label ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-600 hover:bg-brand-50 hover:text-brand-700'}`}>
            <Icon size={17} />{label}
          </button>
        ))}
      </nav>
      <div hidden={active !== 'Farmácia'} className="space-y-5">
        {/* Pharmacy Data */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-gray-900">
            <Building2 size={20} className="text-brand-600" />
            <h3 className="text-lg font-bold">Dados da farmácia</h3>
          </div>
          <div className="card p-5 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label htmlFor="setting-1" className="text-xs font-bold text-gray-500">Nome da farmácia</label>
                <input id="setting-1"
                  className="input-field font-bold"
                  value={settings.pharmacyName || ''}
                  onChange={(event) => updateSetting('pharmacyName', event.target.value)}
                  placeholder="Ex.: Farmácia da Família"
                />
                <p className="text-xs text-gray-500">Esse nome aparece no login, menu e cabeçalho.</p>
              </div>
              <div className="space-y-1">
                <label htmlFor="setting-2" className="text-xs font-bold text-gray-500">CNPJ</label>
                <input id="setting-2"
                  className="input-field"
                  value={settings.cnpj || ''}
                  onChange={(event) => updateSetting('cnpj', event.target.value)}
                  placeholder="00.000.000/0000-00"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label htmlFor="setting-3" className="text-xs font-bold text-gray-500">Endereço completo</label>
                <input id="setting-3"
                  className="input-field"
                  value={settings.address || ''}
                  onChange={(event) => updateSetting('address', event.target.value)}
                  placeholder="Rua, número, bairro, cidade/UF"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="setting-4" className="text-xs font-bold text-gray-500">Telefone</label>
                <input id="setting-4"
                  className="input-field"
                  value={settings.phone || ''}
                  onChange={(event) => updateSetting('phone', event.target.value)}
                  placeholder="(00) 00000-0000"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="setting-5" className="text-xs font-bold text-gray-500">E-mail comercial</label>
                <input id="setting-5"
                  className="input-field"
                  value={settings.email || ''}
                  onChange={(event) => updateSetting('email', event.target.value)}
                  placeholder="contato@farmacia.com"
                />
              </div>
            </div>
            <p className="mt-5 text-xs text-gray-500">As alterações são salvas automaticamente.</p>
          </div>
        </section>

        {/* Card Fees */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-gray-900">
            <CreditCard size={20} className="text-brand-600" />
            <h3 className="text-lg font-bold">Taxas de cartão</h3>
          </div>
          <div className="card p-5 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-gray-700">Percentuais por venda</h4>
                  <p className="text-xs text-gray-500">Ajuste as porcentagens cobradas pelas operadoras por cada transação.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="setting-6" className="text-xs font-semibold text-gray-500">Cartão de Crédito</label>
                    <div className="relative">
                      <input id="setting-6"
                        type="number"
                        step="0.01"
                        className="input-field pr-10 font-bold"
                        value={settings.cardFees?.credit ?? 3.5}
                        onChange={(event) => updateCardFee('credit', Number(event.target.value))}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold">%</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="setting-7" className="text-xs font-semibold text-gray-500">Cartão de Débito</label>
                    <div className="relative">
                      <input id="setting-7"
                        type="number"
                        step="0.01"
                        className="input-field pr-10 font-bold"
                        value={settings.cardFees?.debit ?? 1.5}
                        onChange={(event) => updateCardFee('debit', Number(event.target.value))}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold">%</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-brand-50/50 p-4 rounded-2xl border border-brand-100 flex items-start gap-4">
                <div className="p-2 bg-white rounded-lg text-brand-600 shadow-sm">
                  <Percent size={20} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-brand-900">Repasse ao cliente</p>
                  <p className="text-xs text-brand-700 leading-relaxed">
                    Estas taxas são <strong>repassadas automaticamente ao cliente</strong> no momento da venda ao selecionar Crédito ou Débito como forma de pagamento.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>
      <div hidden={active !== 'Fechamento'} className="space-y-5">
        <DailyClosingSettings automation={dailyClosing} recipient={system.whatsAppRecipient}
          saveRecipient={system.setWhatsAppRecipient} recipientPending={system.recipientSync.hasPending} />

      </div>
      <div hidden={active !== 'Dados e acesso'} className="space-y-5">
        {/* Database */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-gray-900">
            <Database size={20} className="text-brand-600" />
            <h3 className="text-lg font-bold">Armazenamento</h3>
          </div>
          <div className="card p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-gray-900">
                  {system.persistence?.mode === 'firebase' ? 'Firebase conectado' : 'Modo local'}
                </p>
                <p className="text-xs text-gray-500">
                  {system.persistence?.mode === 'firebase'
                    ? `Sincronizando no Firestore da loja: ${system.persistence.firebaseStoreId}`
                    : 'Dados salvos neste computador. A sincronização está desativada.'}
                </p>
              </div>
              <span className={system.persistence?.mode === 'firebase' ? 'px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700' : 'px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600'}>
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
          <div className="card p-5 sm:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5 items-center">
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-gray-900">Exportar dados do sistema</h4>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Gera um arquivo com produtos, lotes, clientes, vendas, caixa, receitas, notas fiscais, movimentos de estoque e configurações. Use antes de atualizações importantes ou para guardar uma cópia mensal.
                </p>
                <div className="flex items-start gap-3 rounded-2xl bg-gray-50 border border-gray-100 p-4 mt-4">
                  <HardDrive size={18} className="text-gray-700 shrink-0 mt-0.5" />
                  <p className="text-xs text-gray-800 leading-relaxed">
                    Use o backup JSON para restaurar o sistema. Excel e CSV servem para consulta. Anexos salvos como links externos dependem de esses arquivos continuarem disponíveis.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3">
                <button type="button" onClick={() => downloadBackup(system.localStore)} className="btn-primary text-sm"><Download size={20} /> Backup completo (.json)</button>
                <label className="btn-secondary text-sm cursor-pointer focus-within:ring-2">Restaurar backup JSON<input type="file" accept=".json" onChange={handleRestore} className="sr-only" /></label>
                <button type="button" onClick={() => exportAllDataAsXlsx(system)} className="btn-secondary text-sm font-semibold tracking-wide">
                  <FileSpreadsheet size={20} /> Exportar .xlsx
                </button>
                <button type="button" onClick={() => exportAllDataAsCsv(system)} className="btn-secondary text-sm font-semibold tracking-wide">
                  <FileText size={20} /> Exportar .csv
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Firebase access */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-gray-900">
            <ShieldCheck size={20} className="text-brand-600" />
            <h3 className="text-lg font-bold">Acesso por e-mail</h3>
          </div>
          <div className="card p-5 sm:p-6">
            <div className="rounded-2xl bg-brand-50 border border-brand-100 p-5 text-brand-900">
              <p className="text-sm font-semibold tracking-wide">Contas gerenciadas pelo administrador</p>
              <p className="text-xs leading-relaxed mt-2 text-brand-700">
                O acesso usa e-mail e senha do Firebase Authentication. Este aplicativo não oferece cadastro aberto; crie e desative contas pelo Firebase Console.
              </p>
            </div>
          </div>
        </section>
      </div>
      <div hidden={active !== 'Sistema'} className="space-y-5">
        <UpdateSettings pending={system.persistence?.mode === 'firebase' && (system.dailySync.pending || system.recipientSync.hasPending)} />
        {/* System Defaults */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-gray-900">
            <Database size={20} className="text-brand-600" />
            <h3 className="text-lg font-bold">Preferências e atalhos</h3>
          </div>
          <div className="card p-5 sm:p-6 space-y-8">
            <div className="pt-2 border-b border-gray-100 pb-6">
              <div className="space-y-2 max-w-sm">
                <label htmlFor="setting-8" className="text-xs font-semibold text-gray-500">Tela inicial do sistema</label>
                <select id="setting-8"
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
                <p className="text-xs text-gray-500">Define qual tela será exibida automaticamente ao abrir o FarmaGestor.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="flex gap-4">
                <div className="p-3 bg-gray-50 rounded-xl h-fit text-gray-500">
                  <Bell size={24} />
                </div>
                <div className="space-y-3 flex-1">
                  <h4 className="font-bold text-sm">Alertas de estoque</h4>
                  <p className="text-sm leading-relaxed text-gray-600">O sino mostra produtos sem estoque, lotes vencidos e lotes que vencem nos próximos 30 dias.</p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="p-3 bg-gray-50 rounded-xl h-fit text-gray-500">
                  <Keyboard size={24} />
                </div>
                <div className="space-y-3 flex-1">
                  <h4 className="font-bold text-sm">Atalhos principais</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                    <span>Ctrl+1 a Ctrl+8: telas</span>
                    <span>F2: buscar no PDV</span>
                    <span>F4: finalizar venda</span>
                    <span>Ctrl+L: bloquear</span>
                  </div>
                  <p className="text-xs text-gray-500">Pressione F1 em qualquer tela para ver todos os atalhos.</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
