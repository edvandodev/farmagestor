import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, restoreBackup, validateBackup } from './backup';
import { LocalStore } from './localStore';
import { pendingSyncKey } from './pendingSync';

const statementsKey = 'farmagestor_signed_debt_statements';

function createStore() {
  const storage = new Map<string, string>();
  return new LocalStore(() => ({
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, value); },
    removeItem: key => { storage.delete(key); },
  }));
}

test('backup vazio é restaurável e restauração sincroniza os dados no mesmo commit', () => {
  const source = createStore();
  const statements = [{ id: 'declaracao-1' }];
  source.set(statementsKey, statements, []);
  const backup = validateBackup(createBackup(source));
  const destination = createStore();
  destination.subscribe(statementsKey, () => {
    assert.ok(destination.get(pendingSyncKey(statementsKey), ''));
    assert.ok(destination.get(pendingSyncKey('farmagestor_cash'), ''));
  });
  restoreBackup(destination, backup, true);
  assert.deepEqual(destination.get(statementsKey, []), statements);
  assert.deepEqual(destination.get('farmagestor_cash', null), { isOpen: false, initialBalance: 0, currentBalance: 0 });
});

test('backup antigo preserva declarações ausentes e restauração sem Firebase não cria pendências', () => {
  const backup = createBackup(createStore());
  delete backup.data.signed_debt_statements;
  const destination = createStore();
  const statements = [{ id: 'declaracao-existente' }];
  destination.set(statementsKey, statements, []);
  restoreBackup(destination, validateBackup(backup), false);
  assert.deepEqual(destination.get(statementsKey, []), statements);
  assert.equal(destination.get(pendingSyncKey('farmagestor_cash'), ''), '');
});
