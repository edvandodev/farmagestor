import assert from 'node:assert/strict';
import test from 'node:test';
import type { Recipe, RecipeAttachment } from '../types';
import { attachmentSizeLimit, countRecipeDocuments, hasRecipeAttachment, makeAttachmentDraft, recipeAttachments, saveAttachmentQueue, type AttachmentDraft } from './recipeAttachments';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jg2kAAAAASUVORK5CYII=', 'base64');
const pdf = new File(['%PDF-1.4\n% Cupom fiscal fictício\n%%EOF'], 'cupom.pdf', { type: 'application/pdf' });

test('valida o conteúdo, o limite por arquivo e o tipo de escolha', async () => {
  const image = new File([png], 'receita.png', { type: '' });
  assert.equal((await makeAttachmentDraft(image, 'Receita', 'image')).contentType, 'image/png');
  await assert.rejects(() => makeAttachmentDraft(image, 'Receita', 'pdf'), /arquivo PDF/);
  await assert.rejects(() => makeAttachmentDraft(new File(['<svg/>'], 'falso.png', { type: 'image/png' }), 'Outro'), /Formato inválido/);
  await assert.rejects(() => makeAttachmentDraft(new File([new Uint8Array(attachmentSizeLimit)], 'grande.pdf'), 'Outro'), /menos de 10 MB/);
});

test('preserva arquivos gravados em uma falha, tenta novamente e mantém apenas metadados na receita', async () => {
  let queue: AttachmentDraft[] = [
    await makeAttachmentDraft(new File([png], 'receita.png'), 'Receita'),
    await makeAttachmentDraft(new File([png], 'documento.png'), 'Documento pessoal'),
    await makeAttachmentDraft(pdf, 'Cupom fiscal'),
  ];
  const writes: string[] = [];
  const objects = new Map<string, File>();
  let rejectCoupon = true;
  const save = async (file: File, item: { id: string }) => {
    writes.push(file.name);
    if (file.name === pdf.name && rejectCoupon) throw new Error('disco cheio');
    objects.set(item.id, file);
    return { localLocation: 'desktop' as const };
  };
  const remember = (saved: RecipeAttachment) => {
    queue = queue.map(item => item.id === saved.id ? saved : item);
  };

  await assert.rejects(() => saveAttachmentQueue(queue, save, remember), /cupom\.pdf.*disco cheio/);
  assert.equal(objects.size, 2);
  rejectCoupon = false;
  const saved = await saveAttachmentQueue(queue, save, remember);
  assert.deepEqual(writes, ['receita.png', 'documento.png', 'cupom.pdf', 'cupom.pdf']);

  const reopened = recipeAttachments(JSON.parse(JSON.stringify({ attachments: saved })));
  assert.deepEqual(reopened.map(item => item.category), ['Receita', 'Documento pessoal', 'Cupom fiscal']);
  for (const item of reopened) {
    assert.ok('localLocation' in item && item.localLocation === 'desktop' && objects.has(item.id));
    assert.ok(!('file' in item));
  }
});

test('abre receitas antigas e acrescenta um cupom sem gravar de novo a receita', async () => {
  const old = { fileData: `data:image/png;base64,${png.toString('base64')}`, fileName: 'receita-antiga.png' } as Recipe;
  const oldUrl = { fileUrl: 'https://example.invalid/receita.pdf?token=antigo' } as Recipe;
  assert.equal(recipeAttachments(oldUrl)[0].contentType, 'application/pdf');
  const attachments = recipeAttachments(old);
  assert.ok(hasRecipeAttachment(attachments));
  assert.deepEqual(recipeAttachments({ ...old, attachments: [] }), []);
  const coupon = await makeAttachmentDraft(pdf, 'Cupom fiscal');
  assert.equal(hasRecipeAttachment([coupon]), false);
  const names: string[] = [];
  const edited = await saveAttachmentQueue([...attachments, coupon], async (file) => {
    names.push(file.name);
    return { localLocation: 'browser' };
  }, () => {});
  assert.deepEqual(names, ['cupom.pdf']);
  assert.deepEqual(edited[0], attachments[0]);
  assert.equal(edited[1].category, 'Cupom fiscal');
  assert.equal(countRecipeDocuments([old, { attachments: edited } as Recipe]), 3);
});
