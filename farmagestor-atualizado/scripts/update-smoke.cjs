const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');
const assert = require('node:assert/strict');
const { RUNNER_TEMP, APP_EXE, TARGET, GITHUB_ACTIONS } = process.env;
assert.equal(GITHUB_ACTIONS, 'true');
assert.ok(APP_EXE.startsWith(join(process.env.LOCALAPPDATA, 'Programs') + '\\') && APP_EXE.endsWith('\\FarmaGestor Operacao.exe'));
const { _electron } = require(join(RUNNER_TEMP, 'automation/node_modules/playwright-core'));

async function test() {
  const app = await _electron.launch({ executablePath: APP_EXE });
  const page = await app.firstWindow();
  page.on('pageerror', e => console.error(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  await page.getByText('Atualizar o FarmaGestor').click();
  await page.getByText('FarmaGestor · Versão 1.2.9', { exact: true }).waitFor();
  await button('Verificar atualizações').click();
  await page.getByText('A versão ' + TARGET + ' está disponível.').waitFor({ timeout: 60000 });
  console.log('Versão disponível', TARGET);
  await button('Baixar atualização').click();
  const install = button('Reiniciar e instalar');
  await install.waitFor({ timeout: 180000 });
  console.log('Download concluído');
  page.once('dialog', dialog => dialog.dismiss());
  await install.click();
  await install.waitFor();
  console.log('Cancelamento preservou a sessão');
  page.once('dialog', dialog => dialog.accept());
  const closed = app.waitForEvent('close', { timeout: 60000 });
  await install.click().catch(() => {});
  await closed;
  for (let i = 0; i < 60; i++) {
    await sleep(2000);
    const result = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-Process -Name 'FarmaGestor Operacao' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:APP_EXE -and $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.MainModule.FileVersionInfo.FileVersion }; exit 0"
    ], { encoding: 'utf8' }).trim();
    if (i % 10 === 0 || result) console.log('Versão da janela', result || 'aguardando');
    if (result === TARGET) {
      console.log('Janela reaberta com a versão', result);
      return;
    }
  }
  console.log(execFileSync('powershell.exe', ['-NoProfile', '-Command',
    "Get-Item $env:APP_EXE | Select-Object -ExpandProperty VersionInfo | Select-Object FileVersion,ProductVersion; Get-Process *Farma* | Select-Object Path,MainWindowHandle,MainWindowTitle"
  ], {encoding: 'utf8'}));
  throw Error('Reinício na nova versão não confirmado');
}
test().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
