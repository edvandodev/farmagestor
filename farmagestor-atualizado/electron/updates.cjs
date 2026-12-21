function registerUpdates({ app, ipcMain, isAllowed, updater }) {
  let state = { phase: app.isPackaged ? 'idle' : 'disabled' };
  function handle(action, run) {
    ipcMain.handle('updates:' + action, event => {
      if (!isAllowed(event)) throw new Error('Origem inválida');
      run?.();
      return state;
    });
  }
  handle('status');
  if (!app.isPackaged) return;

  updater ??= require('electron-updater').autoUpdater;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  const fail = () => { state = { phase: 'error' }; };
  updater.on('error', fail);
  updater.on('update-available', info => {
    state = { phase: 'available', version: info.version };
  });
  updater.on('update-not-available', () => { state = { phase: 'current' }; });
  updater.on('download-progress', ({ percent }) => {
    if (state.phase === 'downloading') state = { ...state, percent: Math.round(percent) };
  });
  updater.on('update-downloaded', info => {
    state = { phase: 'ready', version: info.version };
  });

  handle('check', () => {
    if (!['idle', 'current', 'error'].includes(state.phase)) return;
    state = { phase: 'checking' };
    updater.checkForUpdates().catch(fail);
  });
  handle('download', () => {
    if (state.phase !== 'available') return;
    state = { ...state, phase: 'downloading', percent: 0 };
    updater.downloadUpdate().catch(fail);
  });
  handle('install', () => {
    if (state.phase !== 'ready') return;
    state = { phase: 'installing' };
    try {
      updater.quitAndInstall(true, true);
    } catch { fail(); }
  });
}

module.exports = { registerUpdates };
