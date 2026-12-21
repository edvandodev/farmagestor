import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { registerDailyWhatsApp } = createRequire(import.meta.url)('../../electron/daily-whatsapp.cjs');

test('o envio via Meta usa o número configurado, oculta o token e é único por dia', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'farmagestor-wa-test-'));
  const handlers = new Map();
  const account = 'conta-teste';
  const token = 'test_token_que_nao_sera_enviado';
  const recipients: string[] = [];
  registerDailyWhatsApp({
    ipcMain: { handle: (name, callback) => handlers.set(name, callback) },
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: value => Buffer.from(value),
      decryptString: value => value.toString(),
    },
    isAllowed: () => true,
    directory: () => dir,
    request: async (url, options) => {
      assert.equal(url, 'https://graph.facebook.com/v27.0/123456789/messages');
      assert.equal(options.headers.Authorization, 'Bearer ' + token);
      const body = JSON.parse(options.body);
      recipients.push(body.to);
      assert.equal(body.template.language.code, 'pt_BR');
      assert.equal(body.template.components[0].parameters.length, 10);
      if (body.to === '5511888888888') return Response.json({ error: { code: 190 } }, { status: 401 });
      if (body.to === '5511777777777') throw new Error('timeout');
      return Response.json({ messages: [{ id: 'fake_message' }] });
    },
  });
  const call = (name: string, input?: unknown) => handlers.get('daily-whatsapp:' + name)(null, account, input);
  try {
    await call('configure', { enabled: true, config: {
      version: 'v27.0', phoneId: '123456789', recipient: '5511999999999', template: 'farmagestor_fechamento_diario', token,
    } });
    assert.ok(!JSON.stringify(await call('status')).includes(token));
    const payload = { day: '2026-11-25', parameters: Array(10).fill('R$ 0,00') };
    assert.equal((await call('send', payload)).status, 'accepted');
    assert.equal((await call('send', { ...payload, recipient: '5521999999999' })).status, 'accepted');
    assert.equal((await call('send', { ...payload, day: '2026-11-26', recipient: '5521999999999' })).status, 'accepted');
    await assert.rejects(call('send', { ...payload, day: '2026-11-27', recipient: '' }), /número de destino/);
    assert.deepEqual(recipients, ['5511999999999', '5521999999999']);
    const refused = { ...payload, day: '2026-11-28', recipient: '5511888888888' };
    assert.equal((await call('send', refused)).code, 190);
    assert.equal((await call('send', refused)).status, 'failed');
    const timeout = { ...payload, day: '2026-11-29', recipient: '5511777777777' };
    assert.equal((await call('send', timeout)).status, 'uncertain');
    assert.equal((await call('send', timeout)).status, 'uncertain');
    await call('configure', { enabled: false });
    assert.equal(await call('send', { ...payload, day: '2026-11-30' }), null);
    assert.equal(recipients.length, 4);
  } finally {
    await unlink(join(dir, account + '.bin')).catch(() => undefined);
    await rmdir(dir);
  }
});

test('teste manual usa dados fictícios, não ativa o fechamento e preserva o envio diário', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'farmagestor-wa-manual-'));
  const handlers = new Map();
  const bodies = [];
  const uid = 'teste';
  const recipient = '5511999999999';
  registerDailyWhatsApp({
    ipcMain: { handle: (name, callback) => handlers.set(name, callback) },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: value => Buffer.from(value), decryptString: value => value.toString() },
    isAllowed: () => true, directory: () => dir,
    request: async (_, options) => {
      const body = JSON.parse(options.body);
      bodies.push(body);
      if (body.to === '5511888888888') return Response.json({ error: { code: 130497 } }, { status: 400 });
      if (body.to === '5511777777777') throw new Error('timeout');
      return Response.json({ messages: [{ id: 'mock' }] });
    },
  });
  const call = (name: string, input?: unknown) => handlers.get('daily-whatsapp:' + name)(null, uid, input);
  try {
    await assert.rejects(call('test', recipient), /credenciais/);
    const initial = await call('configure', { enabled: false, config: {
      version: 'v27.0', phoneId: '123456789', template: 'farmagestor_fechamento_diario', token: 'test_token_que_nao_sera_enviado',
    } });
    await assert.rejects(call('test', ''), /destino/);
    const first = call('test', recipient);
    assert.equal(await call('test', recipient), null);
    assert.equal((await first).status, 'accepted');
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].to, recipient);
    const params = bodies[0].template.components[0].parameters;
    assert.equal(params.length, 10);
    assert.match(params[0].text, /TESTE/);
    assert.equal((await call('test', '5511888888888')).code, 130497);
    assert.equal((await call('test', '5511777777777')).status, 'uncertain');
    assert.deepEqual(await call('status'), initial);
    await call('configure', { enabled: true });
    const payload = { recipient, day: '2026-12-17', parameters: Array(10).fill('R$ 0,00') };
    assert.equal((await call('send', payload)).status, 'accepted');
    const afterClosing = await call('status');
    assert.equal((await call('test', recipient)).status, 'accepted');
    assert.deepEqual(await call('status'), afterClosing);
    await call('send', payload);
    assert.equal(bodies.length, 5);
  } finally {
    await unlink(join(dir, uid + '.bin')).catch(() => undefined);
    await rmdir(dir);
  }
});
