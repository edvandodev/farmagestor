const { mkdir, readFile, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const validRecipient = number => typeof number === 'string' && /^[1-9]\d{7,14}$/.test(number);

function whatsappPayload(config, parameters) {
  return {
    messaging_product: 'whatsapp',
    to: config.recipient,
    type: 'template',
    template: {
      name: config.template,
      language: { code: 'pt_BR' },
      components: [{ type: 'body', parameters: parameters.map(text => ({ type: 'text', text })) }],
    },
  };
}

function registerDailyWhatsApp({ ipcMain, safeStorage, isAllowed, directory, request = fetch }) {
  const busy = new Set();

  const fileFor = uid => path.join(directory(), uid + '.bin');
  const load = async uid => {
    try {
      return JSON.parse(safeStorage.decryptString(await readFile(fileFor(uid))));
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Não foi possível ler a configuração local do WhatsApp.');
      return { enabledAt: '', config: null, attempts: {} };
    }
  };
  const save = async (uid, state) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('O Windows não disponibilizou a proteção das credenciais.');
    await mkdir(directory(), { recursive: true });
    const temporary = fileFor(uid) + '.' + randomUUID() + '.tmp';
    await writeFile(temporary, safeStorage.encryptString(JSON.stringify(state)), { flag: 'wx' });
    await rename(temporary, fileFor(uid));
  };
  const publicState = state => ({
    enabledAt: state.enabledAt,
    config: state.config
      ? { recipient: state.config.recipient, phoneId: state.config.phoneId, template: state.config.template, version: state.config.version }
      : null,
    attempts: state.attempts,
  });

  const handle = (name, action) => ipcMain.handle('daily-whatsapp:' + name, (event, uid, input) => {
    if (!isAllowed(event) || typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) throw new Error('Acesso inválido ao fechamento automático.');
    return action(uid, input);
  });
  const exclusive = action => async (uid, input) => {
    if (busy.has(uid)) return null;
    busy.add(uid);
    try { return await action(uid, input); }
    finally { busy.delete(uid); }
  };

  handle('status', async uid => publicState(await load(uid)));
  handle('configure', exclusive(async (uid, input) => {
    const state = await load(uid);
    if (typeof input?.enabled !== 'boolean') throw new Error('Configuração inválida.');
    if (input.removeWhatsApp === true) state.config = null;
    if (input.config) {
      const { phoneId, recipient = state.config?.recipient, version, template, token } = input.config;
      const accessToken = token || state.config?.token;
      if (!/^\d{5,24}$/.test(phoneId) || (recipient !== undefined && !validRecipient(recipient))
          || !/^v\d{1,3}\.\d{1,2}$/.test(version) || !/^[a-z0-9_]{1,100}$/.test(template)
          || typeof accessToken !== 'string' || !/^[A-Za-z0-9._~-]{20,2048}$/.test(accessToken)) {
        throw new Error('Confira o ID do telefone, a versão, o modelo e o token da Meta.');
      }
      state.config = { phoneId, recipient, version, template, token: accessToken };
    }
    state.enabledAt = input.enabled ? state.enabledAt || new Date().toISOString() : '';
    await save(uid, state);
    return publicState(state);
  }));

  async function submit(config, recipient, parameters, attempt) {
    try {
      const { version, phoneId, token } = config;
      const response = await request(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(whatsappPayload({ ...config, recipient }, parameters)),
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) {
        const body = await response.json();
        if (body.messages?.[0]?.id) attempt.status = 'accepted';
      } else if (response.status >= 400 && response.status < 500 && response.status !== 408) {
        const body = await response.json().catch(() => null);
        attempt.status = 'failed';
        attempt.code = Number.isInteger(body?.error?.code) ? body.error.code : response.status;
      }
    } catch (error) {
      // A DNS or connection failure happens before Meta can accept the request.
      if (['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'ECONNREFUSED'].includes(error?.cause?.code)) {
        attempt.status = 'failed';
      }
    }
    return attempt;
  }

  // A test never writes to the closing ledger or takes the scheduled send's lock.
  const testing = new Set();
  handle('test', async (uid, recipient) => {
    if (testing.has(uid)) return null;
    if (!validRecipient(recipient)) throw new Error('Confira o número de destino com DDI.');
    testing.add(uid);
    try {
      const { config } = await load(uid);
      if (!config) throw new Error('Salve as credenciais do WhatsApp Business antes do teste.');
      const now = new Date();
      const date = now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const sample = [
        'TESTE • ' + date + ' • valores fictícios', 'R$ 100,00', 'R$ 0,00',
        'Pix R$ 60,00 · Dinheiro R$ 40,00', 'R$ 10,00', 'R$ 0,00',
        '1 · R$ 20,00', 'R$ 0,00', 'R$ 0,00', 'Simulação sem fechamento de caixa',
      ];
      return await submit(config, recipient, sample, { status: 'uncertain', at: now.toISOString() });
    } finally {
      testing.delete(uid);
    }
  });

  handle('send', exclusive(async (uid, input) => {
    const { day, parameters } = input ?? {};
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)
        || !Array.isArray(parameters) || parameters.length !== 10
        || parameters.some(value => typeof value !== 'string' || !value.length || value.length > 600 || /[\r\n\t]/.test(value))) {
      throw new Error('Resumo inválido para envio.');
    }
    const state = await load(uid);
    if (!state.enabledAt || !state.config) return null;
    const recipient = input.recipient ?? state.config.recipient;
    if (!validRecipient(recipient)) throw new Error('Configure um número de destino com DDI.');
    const previous = state.attempts[day];
    if (previous && (previous.status !== 'failed' || Date.now() - Date.parse(previous.at) < 15 * 60_000)) return previous;

    // Persist before contacting Meta. If the response is lost, only Meta can tell whether it accepted the message.
    state.attempts[day] = { status: 'uncertain', at: new Date().toISOString() };
    state.attempts = Object.fromEntries(Object.entries(state.attempts).sort(([a], [b]) => b.localeCompare(a)).slice(0, 366));
    await save(uid, state);
    await submit(state.config, recipient, parameters, state.attempts[day]);
    await save(uid, state);
    return state.attempts[day];
  }));
}

module.exports = { registerDailyWhatsApp, whatsappPayload };
