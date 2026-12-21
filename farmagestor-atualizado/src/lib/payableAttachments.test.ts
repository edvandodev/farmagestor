import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerRecipeFiles } from '../../electron/recipe-files.cjs';
import type { PayableAccount } from '../types';
import { payableAttachments, payableDocument, paymentReceipt } from './payableAttachments';
import { makeAttachmentDraft, saveAttachmentQueue } from './recipeAttachments';

test('mantém o anexo legado ao acrescentar boleto e comprovante em uma fila', async () => {
  const legacy = {
    id: 'anexo-antigo', name: 'conta.pdf', url: 'data:application/pdf;base64,JVBERi0=', uploadedAt: '2026-11-24',
  };
  const account = { attachment: legacy } as PayableAccount;
  const [original] = payableAttachments(account);
  assert.equal(original.contentType, 'application/pdf');
  assert.equal(original.category, 'Sem categoria');

  const bill = new File(['%PDF-1.4'], 'boleto.pdf');
  const receipt = new File(['%PDF-1.4'], 'comprovante.pdf');
  const saved = await saveAttachmentQueue([
    original,
    await makeAttachmentDraft(bill, payableDocument),
    await makeAttachmentDraft(receipt, paymentReceipt),
  ], async () => ({ localLocation: 'desktop' }));

  assert.equal(saved[0], original);
  assert.deepEqual(saved.map(item => item.category), ['Sem categoria', payableDocument, paymentReceipt]);
  assert.equal(saved.some(item => 'file' in item), false);
  assert.deepEqual(payableAttachments({ ...account, attachments: [] }), []);
});

test('reorganiza o índice antigo de clientes e grava os anexos de uma conta na mesma pasta', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'farmagestor-anexos-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const directory = () => path.join(temp, 'Anexos');
  const legacyDirectory = () => path.join(temp, 'legado');
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();
  const organize = registerRecipeFiles({
    ipcMain: { handle: (channel: string, handler: (...args: any[]) => Promise<any>) => handlers.set(channel, handler) },
    isAllowed: () => true,
    directory,
    legacyDirectory,
  });
  const read = handlers.get('recipe-files:read')!;
  const save = handlers.get('recipe-files:save')!;
  const digest = (value: string[]) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const recipeScope = ['usuario', 'receita', 'antigo'];
  const folder = `Ana - ${digest(['usuario', 'cliente']).slice(0, 12)}`;
  const bytes = new TextEncoder().encode('%PDF-1.4');
  await mkdir(path.join(directory(), folder), { recursive: true });
  await mkdir(path.join(directory(), '.indice'));
  await writeFile(path.join(directory(), folder, 'Receita.pdf'), bytes);
  await writeFile(path.join(directory(), '.indice', digest(recipeScope) + '.json'), JSON.stringify([folder, 'Receita.pdf']));
  await mkdir(legacyDirectory());
  const unindexedScope = ['usuario', 'receita', 'binario'];
  await writeFile(path.join(legacyDirectory(), digest(unindexedScope) + '.bin'), bytes);

  await organize();
  assert.deepEqual(new Uint8Array(await read({}, recipeScope)), bytes);
  assert.deepEqual(await readdir(path.join(directory(), 'Clientes')), [folder]);
  assert.deepEqual(new Uint8Array(await read({}, unindexedScope, {
    clientId: 'cliente', clientName: 'Ana', name: 'Outro.pdf', contentType: 'application/pdf',
  })), bytes);
  assert.equal((await readdir(path.join(directory(), 'Clientes', folder))).length, 2);

  await save({}, ['usuario', 'conta', 'boleto'], bytes.buffer, {
    kind: 'conta', payableId: 'conta', description: 'Fornecedor', name: 'Boleto.pdf', contentType: 'application/pdf',
  });
  await save({}, ['usuario', 'conta', 'comprovante'], bytes.buffer, {
    kind: 'conta', payableId: 'conta', description: 'Fornecedor', name: 'Comprovante.pdf', contentType: 'application/pdf',
  });
  const [accountFolder] = await readdir(path.join(directory(), 'Contas'));
  assert.match(accountFolder, /^Fornecedor - /);
  const files = await readdir(path.join(directory(), 'Contas', accountFolder));
  assert.equal(files.length, 2);
  assert.match(files[0], /^Boleto - /);
  assert.match(files[1], /^Comprovante - /);
  assert.deepEqual(new Uint8Array(await read({}, ['usuario', 'conta', 'comprovante'])), bytes);
  assert.deepEqual(await readFile(path.join(directory(), 'Contas', accountFolder, files[0])), Buffer.from(bytes));
});
