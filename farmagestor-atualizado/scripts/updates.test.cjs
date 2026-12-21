const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { registerUpdates } = require('../electron/updates.cjs');

function setup(packaged = true) {
  const calls = [];
  const handlers = {};
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: async () => calls.push('check'),
    downloadUpdate: async () => calls.push('download'),
    quitAndInstall: (...args) => calls.push(args),
  });
  registerUpdates({
    app: { isPackaged: packaged }, updater,
    ipcMain: { handle: (channel, fn) => { handlers[channel] = fn; } },
    isAllowed: event => event === 'main',
  });
  const run = (action = 'status', origin = 'main') => handlers['updates:' + action](origin);
  return { updater, calls, run };
}

test('somente a janela principal pode solicitar atualizações no aplicativo instalado', () => {
  assert.equal(setup(false).run().phase, 'disabled');
  const { run, calls } = setup();
  assert.throws(() => run('check', 'other'));
  run('install');
  run('download');
  assert.deepEqual(calls, []);
});

test('download e instalação exigem ações separadas, sem duplicação', () => {
  const { updater, calls, run } = setup();
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, false);
  run('check');
  run('check');
  updater.emit('update-available', { version: '1.3.0' });
  assert.deepEqual(calls, ['check']);
  run('download');
  run('download');
  updater.emit('download-progress', { percent: 42.2 });
  assert.equal(run().percent, 42);
  run('install');
  updater.emit('update-downloaded', { version: '1.3.0' });
  assert.equal(run().phase, 'ready');
  assert.deepEqual(calls, ['check', 'download']);
  run('install');
  run('install');
  assert.deepEqual(calls, ['check', 'download', [true, true]]);
});

test('falha de conexão permite nova consulta', async () => {
  const { updater, run } = setup();
  updater.checkForUpdates = async () => { throw new Error('offline'); };
  run('check');
  await new Promise(setImmediate);
  assert.equal(run().phase, 'error');
  updater.checkForUpdates = async () => updater.emit('update-not-available');
  assert.equal(run('check').phase, 'current');
});
