import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountLocalStore, LocalStore } from './localStore';
import { accountStorageKey } from './accountScope';
const storage = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
};
test('transação publica todos os estados de uma vez e rollback não notifica', () => {
  const disk = storage(); const store = new LocalStore(() => disk);
  let calls = 0;
  store.subscribe('stock', () => { calls++; assert.equal(store.get('sales', 0), 1); });
  store.transaction(() => { store.set('stock', 2, 0); store.set('sales', 1, 0); });
  assert.equal(calls, 1);
  assert.throws(() => store.transaction(() => { store.set('stock', 9, 0); throw new Error('erro'); }));
  assert.equal(store.get('stock', 0), 2); assert.equal(calls, 1);
});
test('falha de quota no journal não confirma nem modifica estado', () => {
  const disk = storage(); const store = new LocalStore(() => disk);
  disk.setItem = () => { throw new Error('quota'); };
  assert.throws(() => store.set('stock', 2, 0), /Não foi possível salvar/);
  assert.equal(store.get('stock', 0), 0);
});
test('interrupção após commit recupera estoque e venda juntos no próximo início', () => {
  const disk = storage(); const originalWrite = disk.setItem;
  disk.setItem = (k, v) => { if (k !== 'farmagestor_transaction_v1') throw new Error('interrupção'); originalWrite(k,v); };
  const store = new LocalStore(() => disk);
  store.transaction(() => { store.set('stock', 2, 0); store.set('sales', 1, 0); });
  const reloaded = new LocalStore(() => disk);
  assert.equal(reloaded.get('stock', 0), 2);
  assert.equal(reloaded.get('sales', 0), 1);
  disk.setItem = originalWrite;
  const recovered = new LocalStore(() => disk);
  assert.equal(recovered.get('stock', 0), 2);
  assert.equal(disk.getItem('farmagestor_transaction_v1'), null);
});
test('operações consecutivas leem o valor atual sem esperar renderização', () => {
  const store = new LocalStore(storage);
  store.transaction(() => { store.set('qty', n => n + 1, 0); store.set('qty', n => n + 1, 0); });
  assert.equal(store.get('qty', 0), 2);
});

test('conta nova começa vazia e cada conta recupera apenas seu próprio journal', () => {
  const disk = storage();
  disk.setItem('farmagestor_products', JSON.stringify(['produto antigo']));
  disk.setItem('farmagestor_transaction_v1', JSON.stringify({ farmagestor_products: ['journal antigo'] }));
  disk.setItem(accountStorageKey('primeira', 'farmagestor_transaction_v1'), JSON.stringify({
    farmagestor_products: ['produto da primeira conta'],
    farmagestor_cash: { currentBalance: 20 },
  }));

  const second = createAccountLocalStore('segunda', () => disk);
  assert.deepEqual(second.get('farmagestor_products', []), []);
  assert.deepEqual(second.get('farmagestor_cash', { currentBalance: 0 }), { currentBalance: 0 });
  second.set('farmagestor_products', ['produto da segunda conta'], []);

  const first = createAccountLocalStore('primeira', () => disk);
  assert.deepEqual(first.get('farmagestor_products', []), ['produto da primeira conta']);
  assert.deepEqual(first.get('farmagestor_cash', {}), { currentBalance: 20 });
  assert.deepEqual(
    createAccountLocalStore('segunda', () => disk).get('farmagestor_products', []),
    ['produto da segunda conta'],
  );
  assert.deepEqual(JSON.parse(disk.getItem('farmagestor_products')!), ['produto antigo']);
});
