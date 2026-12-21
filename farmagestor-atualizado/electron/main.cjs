const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { registerScanner } = require('./scanner.cjs');
const { registerRecipeFiles } = require('./recipe-files.cjs');
const { registerDailyWhatsApp } = require('./daily-whatsapp.cjs');

const isDev = !app.isPackaged;
const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
const appFile = path.join(__dirname, '..', 'dist-operacao', 'index.html');
const appUrl = isDev ? 'http://127.0.0.1:3000/' : pathToFileURL(appFile).href;
let mainContents;

const isAllowed = ({ sender, senderFrame }) =>
  sender === mainContents && senderFrame === sender.mainFrame && senderFrame?.url === appUrl;

if (process.platform === 'win32') {
  require('./updates.cjs').registerUpdates({ app, ipcMain, isAllowed });
  registerDailyWhatsApp({ ipcMain, safeStorage, isAllowed, directory: () => path.join(app.getPath('userData'), 'daily-whatsapp') });
}

const organizeAttachments = registerRecipeFiles({
  ipcMain,
  isAllowed,
  directory: () => path.join(app.getPath('documents'), 'FileGestor', 'Anexos'),
  legacyDirectory: () => path.join(app.getPath('appData'), 'FarmaGestor', 'recipe-attachments'),
});

const cancelScan = registerScanner({
  ipcMain,
  helperPath: path.join(isDev ? __dirname : process.resourcesPath, 'wia.ps1'),
  isAllowed,
});

function createMainWindow() {
  const mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1100,
    minHeight: 700,
    title: 'FarmaGestor',
    icon: iconPath,
    backgroundColor: '#f9fafb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      partition: isDev ? undefined : 'persist:farmagestor-operacao',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      // Keep the closing timer running when the cashier minimizes the window.
      backgroundThrottling: false,
      plugins: true,
    },
  });

  mainWindow.removeMenu();
  const contents = mainWindow.webContents;
  const contentsId = contents.id;
  mainContents = contents;
  const openExternal = url => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url).catch(error => console.warn('Falha ao abrir link externo:', error.code));
    }
  };
  contents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (url === appUrl) return;
    event.preventDefault();
    openExternal(url);
  });
  contents.on('render-process-gone', () => cancelScan(contentsId));
  contents.on('destroyed', () => {
    cancelScan(contentsId);
    if (mainContents === contents) mainContents = undefined;
  });

  if (isDev) {
    mainWindow.loadURL(appUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(appFile);
  }

}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();
else app.whenReady().then(() => {
  void organizeAttachments();
  createMainWindow();

  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows()[0];
    if (existing) { if (existing.isMinimized()) existing.restore(); existing.focus(); }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
