import type { LocalStore } from './localStore';
import { markSyncPending } from './pendingSync';
const statementsKey = 'signed_debt_statements';
const optionalCollections = [statementsKey, 'daily_closings'];
const collections = ['products', 'customers', 'sales', 'customer_payments', 'movements', 'inventory_movements', 'invoices', 'recipes', 'payables', ...optionalCollections];
const keys = [...collections, 'cash', 'settings'];
const defaultCash = { isOpen: false, initialBalance: 0, currentBalance: 0 };
export function createBackup(localStore: LocalStore) {
  return { application: 'FarmaGestor', version: 1, createdAt: new Date().toISOString(),
    data: Object.fromEntries(keys.map(key => [key, localStore.get<unknown>(
      'farmagestor_' + key, key === 'cash' ? defaultCash : key === 'settings' ? {} : [],
    )])) };
}
export function validateBackup(raw: unknown): ReturnType<typeof createBackup> {
  const backup = raw as ReturnType<typeof createBackup>;
  if (backup?.application !== 'FarmaGestor' || backup.version !== 1 || !backup.data) throw new Error('Arquivo incompatível. Selecione um backup JSON do FarmaGestor.');
  for (const key of collections) {
    const rows = backup.data[key];
    if (optionalCollections.includes(key) && rows === undefined) continue;
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r !== 'object' || typeof r.id !== 'string')) throw new Error(`Backup inválido: ${key}.`);
    if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error(`IDs duplicados no backup: ${key}.`);
  }
  const data: any = backup.data;
  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings) || !Number.isFinite(data.cash?.currentBalance)) throw new Error('Configurações ou caixa inválidos no backup.');
  for (const p of data.products) {
    if (typeof p.name !== 'string' || !Number.isFinite(p.salePrice) || p.salePrice < 0 || !Array.isArray(p.batches)) throw new Error('Cadastro de produto inválido no backup.');
    for (const b of p.batches) if (!b || !Number.isFinite(b.availableQuantity ?? b.quantity) || (b.availableQuantity ?? b.quantity) < 0) throw new Error('Saldo de lote inválido no backup.');
  }
  for (const c of data.customers) if (typeof c.name !== 'string' || !Number.isFinite(c.pendingAmount) || c.pendingAmount < 0) throw new Error('Cliente inválido no backup.');
  for (const sale of data.sales) if (!Array.isArray(sale.items) || !Number.isFinite(sale.total) || sale.total < 0) throw new Error('Venda inválida no backup.');
  return backup;
}
export function restoreBackup(localStore: LocalStore, backup: ReturnType<typeof validateBackup>, syncEnabled: boolean) {
  localStore.transaction(() => {
    for (const key of keys) {
      if (optionalCollections.includes(key) && backup.data[key] === undefined) continue;
      const storageKey = 'farmagestor_' + key;
      localStore.set(storageKey, backup.data[key], null);
      if (syncEnabled) markSyncPending(localStore, storageKey);
    }
  });
}
export function downloadBackup(localStore: LocalStore) {
  const blob = new Blob([JSON.stringify(createBackup(localStore), null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `FarmaGestor-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
