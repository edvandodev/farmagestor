const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const scanSizeLimit = 10 * 1024 * 1024;
const failures = new Set(['unavailable', 'no-scanner', 'busy', 'disconnected', 'driver-error', 'cancelled', 'empty', 'too-large', 'timeout']);

function validDeviceId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 && !/[\u0000-\u001f\u007f]/.test(value);
}

async function runWia(helperPath, request, signal) {
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = await fs.readFile(helperPath, 'utf8');
  const command = Buffer.from(script, 'utf16le').toString('base64');
  if (signal.aborted) return { status: 'cancelled' };
  return new Promise(resolve => {
    const child = execFile(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', command], {
      windowsHide: true,
      signal,
      timeout: request.action === 'list' ? 15_000 : 120_000,
      maxBuffer: 128 * 1024,
    }, (error, stdout) => {
      if (signal.aborted) return resolve({ status: 'cancelled' });
      if (error) return resolve({ status: error.killed ? 'timeout' : 'driver-error' });
      try {
        const result = JSON.parse(stdout.trim());
        resolve(result?.status === 'ok' || failures.has(result?.status) ? result : { status: 'driver-error' });
      } catch {
        resolve({ status: 'driver-error' });
      }
    });
    child.stdin.on('error', () => {}); // A cancelled helper can close its pipe early.
    child.stdin.end(JSON.stringify(request), 'utf8');
  });
}

function registerScanner({ ipcMain, isAllowed, helperPath }) {
  let activeJob;

  const cancel = owner => {
    if (activeJob?.owner === owner) activeJob.controller.abort();
  };

  const run = async (owner, request) => {
    if (process.platform !== 'win32') return { status: 'unavailable' };
    if (activeJob) return { status: 'busy' };
    const controller = new AbortController();
    activeJob = { owner, controller };
    let directory;
    try {
      if (request.action === 'list') {
        const result = await runWia(helperPath, request, controller.signal);
        if (result.status !== 'ok') return result;
        if (!Array.isArray(result.scanners)) return { status: 'driver-error' };
        const scanners = result.scanners.filter(device => validDeviceId(device?.id) && typeof device.name === 'string')
          .map(({ id, name }) => ({ id, name: name.trim().slice(0, 120) || 'Scanner WIA' }));
        return scanners.length ? { status: 'ok', scanners } : { status: 'no-scanner' };
      }

      directory = await fs.mkdtemp(path.join(os.tmpdir(), 'farmagestor-scan-'));
      const output = path.join(directory, 'page.jpg');
      const result = await runWia(helperPath, { ...request, output }, controller.signal);
      if (result.status !== 'ok') return result;
      const info = await fs.stat(output);
      if (info.size >= scanSizeLimit) return { status: 'too-large' };
      const jpeg = await fs.readFile(output);
      if (controller.signal.aborted) return { status: 'cancelled' };
      if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) return { status: 'driver-error' };
      return { status: 'ok', jpegBase64: jpeg.toString('base64') };
    } catch {
      return { status: controller.signal.aborted ? 'cancelled' : 'driver-error' };
    } finally {
      if (directory) {
        await fs.unlink(path.join(directory, 'page.jpg')).catch(error => {
          if (error.code !== 'ENOENT') console.warn('Falha ao remover digitalização temporária:', error.code);
        });
        await fs.rmdir(directory).catch(error => console.warn('Falha ao remover pasta temporária de digitalização:', error.code));
      }
      activeJob = undefined;
    }
  };

  ipcMain.handle('scanner:list', (event, ...args) => {
    if (!isAllowed(event) || args.length !== 0) throw new Error('Solicitação de scanner inválida.');
    return run(event.sender.id, { action: 'list' });
  });
  ipcMain.handle('scanner:capture', (event, ...args) => {
    if (!isAllowed(event) || args.length !== 1 || !validDeviceId(args[0])) throw new Error('Solicitação de scanner inválida.');
    return run(event.sender.id, { action: 'capture', deviceId: args[0] });
  });
  ipcMain.handle('scanner:cancel', (event, ...args) => {
    if (!isAllowed(event) || args.length !== 0) throw new Error('Solicitação de scanner inválida.');
    cancel(event.sender.id);
  });
  return cancel;
}

module.exports = { registerScanner };
