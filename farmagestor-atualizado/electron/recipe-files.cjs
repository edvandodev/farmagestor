const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const sizeLimit = 10 * 1024 * 1024;

const extensions = new Map([
  ['application/pdf', '.pdf'], ['image/jpeg', '.jpg'], ['image/png', '.png'],
  ['image/webp', '.webp'], ['image/gif', '.gif'], ['image/bmp', '.bmp'],
]);

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeLabel = (value, fallback) => String(value ?? '').normalize('NFC')
  .replace(/[^\p{L}\p{M}\p{N} ._()-]/gu, '-').slice(0, 64).replace(/^[ .]+|[ .]+$/g, '') || fallback;

async function readIfExists(file) {
  try {
    return await fs.readFile(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function atomicWrite(target, bytes) {
  const temporary = target + '.' + randomUUID() + '.tmp';
  try {
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.writeFile(temporary, bytes, { flag: 'wx', mode: 0o600, flush: true });
    await fs.rename(temporary, target);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
}

function registerRecipeFiles({ ipcMain, isAllowed, directory, legacyDirectory }) {
  const identify = (event, scope) => {
    if (!isAllowed(event) || !Array.isArray(scope) || scope.length !== 3 ||
      !scope.every(part => typeof part === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(part))) {
      throw new Error('Solicitação de anexo inválida.');
    }
    return digest(scope);
  };

  const indexPath = key => path.join(directory(), '.indice', key + '.json');
  const indexedPaths = async key => {
    const record = await readIfExists(indexPath(key));
    if (!record) return [];
    const parts = JSON.parse(record.toString('utf8'));
    if (!Array.isArray(parts) || (parts.length !== 2 &&
      !(parts.length === 3 && ['Clientes', 'Contas'].includes(parts[0]))) ||
      !parts.every(part => typeof part === 'string' && safeLabel(part, '') === part) ||
      ![...extensions.values()].some(ext => parts.at(-1).endsWith(ext))) {
      throw new Error('Índice de anexo inválido.');
    }
    const target = path.join(directory(), ...parts);
    return parts.length === 2 ? [path.join(directory(), 'Clientes', ...parts), target] : [target];
  };

  const listFolders = root => fs.readdir(root, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });

  const organizeClientFolders = async () => {
    const root = directory();
    const folders = (await listFolders(root)).filter(folder => folder.isDirectory()
      && / - [a-f0-9]{12}$/.test(folder.name) && safeLabel(folder.name, '') === folder.name);
    if (!folders.length) return;
    const clients = path.join(root, 'Clientes');
    await fs.mkdir(clients, { recursive: true });
    for (const folder of folders) {
      await fs.rename(path.join(root, folder.name), path.join(clients, folder.name)).catch(error => {
        if (error.code !== 'ENOENT') console.warn('Pasta de anexos mantida no local anterior:', error.code);
      });
    }
  };

  let organizing;
  const ensureOrganized = () => organizing ??= organizeClientFolders().catch(error => {
    console.warn('Não foi possível reorganizar as pastas de anexos:', error.code);
  });

  const saveOrganized = async (key, scope, bytes, details) => {
    const extension = extensions.get(details?.contentType);
    const isPayable = details.kind === 'conta';
    const groupId = isPayable ? details.payableId : details.clientId;
    if (!extension || typeof groupId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(groupId)
      || (isPayable && groupId !== scope[1])) {
      throw new Error('Dados do vínculo ou do arquivo inválidos.');
    }
    const group = isPayable ? 'Contas' : 'Clientes';
    const suffix = ' - ' + digest([scope[0], groupId]).slice(0, 12);
    const folders = await listFolders(path.join(directory(), group));
    const directoryName = folders.find(folder => folder.isDirectory() && folder.name.endsWith(suffix)
      && safeLabel(folder.name, '') === folder.name)?.name
      || safeLabel(isPayable ? details.description : details.clientName, isPayable ? 'Conta' : 'Cliente').slice(0, 48) + suffix;
    const baseName = safeLabel(path.parse(String(details.name ?? '')).name, 'Anexo').slice(0, 40);
    const parts = [group, directoryName, baseName + ' - ' + key.slice(0, 12) + extension];
    const [existing] = await indexedPaths(key);
    await atomicWrite(existing || path.join(directory(), ...parts), bytes);
    if (!existing) await atomicWrite(indexPath(key), JSON.stringify(parts));
  };

  ipcMain.handle('recipe-files:save', async (event, scope, bytes, details) => {
    const key = identify(event, scope);
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength === 0 || bytes.byteLength >= sizeLimit) {
      throw new Error('O anexo precisa ter conteúdo e menos de 10 MB.');
    }
    try {
      await ensureOrganized();
      if (details) await saveOrganized(key, scope, Buffer.from(bytes), details);
      else await atomicWrite(path.join(legacyDirectory(), key + '.bin'), Buffer.from(bytes));
    } catch (error) {
      throw new Error(error.code === 'ENOSPC' ? 'O computador está sem espaço para gravar este anexo.' : 'Não foi possível gravar este anexo no computador.');
    }
  });

  ipcMain.handle('recipe-files:read', async (event, scope, details) => {
    const key = identify(event, scope);
    let file;
    try {
      await ensureOrganized();
      for (const target of await indexedPaths(key)) {
        try {
          file = await fs.open(target, 'r');
          break;
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
      const legacy = !file;
      file ??= await fs.open(path.join(legacyDirectory(), key + '.bin'), 'r');
      const { size } = await file.stat();
      if (size === 0 || size >= sizeLimit) throw new Error('Invalid file size.');
      const bytes = Buffer.alloc(size);
      const { bytesRead } = await file.read(bytes, 0, size, 0);
      if (bytesRead !== size) throw new Error('Incomplete file.');
      if (legacy && details) {
        await saveOrganized(key, scope, bytes, details).catch(() => {});
      }
      return bytes.buffer;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new Error('Não foi possível ler este anexo no computador.');
    } finally {
      await file?.close();
    }
  });
  return ensureOrganized;
}

module.exports = { registerRecipeFiles };
