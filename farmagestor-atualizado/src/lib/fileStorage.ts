import { getBlob, ref } from 'firebase/storage';
import { auth, storage } from './firebase';
import { accountStoreId } from './accountScope';
import { attachmentSizeLimit, inspectAttachment } from './recipeAttachments';
import type { RecipeAttachmentMetadata } from '../types';
import { readLocalRecipeFile, saveLocalRecipeFile, type RecipeFileDetails } from './localRecipeFiles';

export async function saveRecipeAttachment(
  file: File,
  attachment: RecipeAttachmentMetadata,
  recipeId: string,
  uid: string,
  signal: AbortSignal,
  customer: { id: string; name: string },
): Promise<{ localLocation: 'desktop' | 'browser' }> {
  if (auth?.currentUser?.uid !== uid) throw new Error('Entre novamente para gravar seus anexos.');
  const contentType = await inspectAttachment(file);
  if (contentType !== attachment.contentType || file.size !== attachment.size) throw new Error('Os dados do arquivo mudaram.');
  if (auth?.currentUser?.uid !== uid) throw new Error('A sessão mudou. Entre novamente.');
  if (signal.aborted) throw new Error('Gravação interrompida. Os anexos continuam no formulário.');
  const localLocation = await saveLocalRecipeFile([uid, recipeId, attachment.id], file, {
    clientId: customer.id, clientName: customer.name, name: attachment.name, contentType,
  });
  return { localLocation };
}

export async function readLocalRecipeAttachment(location: 'desktop' | 'browser', attachmentId: string, recipeId: string, uid: string, details?: RecipeFileDetails): Promise<Blob> {
  if (auth?.currentUser?.uid !== uid) throw new Error('Entre novamente para abrir este anexo.');
  const blob = await readLocalRecipeFile([uid, recipeId, attachmentId], location, details);
  const contentType = await inspectAttachment(blob);
  if (auth?.currentUser?.uid !== uid) throw new Error('A sessão mudou. Entre novamente.');
  return blob.slice(0, blob.size, contentType);
}

export async function readRecipeAttachment(storagePath: string, recipeId: string, uid: string): Promise<Blob> {
  const prefix = `stores/${accountStoreId(uid)}/recipes/${recipeId}/`;
  if (!storage || auth?.currentUser?.uid !== uid) throw new Error('Entre novamente para abrir este anexo.');
  if (!storagePath.startsWith(prefix) || !/^[a-zA-Z0-9_-]+$/.test(storagePath.slice(prefix.length))) {
    throw new Error('O caminho do anexo não pertence a esta receita.');
  }
  const blob = await getBlob(ref(storage, storagePath), attachmentSizeLimit - 1);
  if (auth?.currentUser?.uid !== uid) throw new Error('A sessão mudou. Entre novamente.');
  return blob.slice(0, blob.size, await inspectAttachment(blob));
}

export async function savePayableAttachment(
  file: File,
  item: Pick<RecipeAttachmentMetadata, 'id' | 'name' | 'contentType' | 'size'>,
  payableId: string,
  description: string,
  uid: string,
): Promise<{ localLocation: 'desktop' | 'browser' }> {
  const contentType = await inspectAttachment(file);
  if (contentType !== item.contentType || file.size !== item.size) throw new Error('Os dados do arquivo mudaram.');
  if (auth?.currentUser?.uid !== uid) throw new Error('Entre novamente para gravar seus anexos.');
  const localLocation = await saveLocalRecipeFile([uid, payableId, item.id], file, {
    kind: 'conta', payableId, description, name: item.name, contentType,
  });
  return { localLocation };
}
