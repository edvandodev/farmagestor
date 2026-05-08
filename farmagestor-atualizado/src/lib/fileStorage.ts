import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { ensureFirebaseAuth, firebaseStoreId, isFirebaseConfigured, storage } from './firebase';

function sanitizeFileName(fileName: string) {
  return fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .toLowerCase();
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function saveRecipeAttachment(file: File, recipeId: string): Promise<string> {
  if (!isFirebaseConfigured || !storage) {
    return fileToDataUrl(file);
  }

  try {
    await ensureFirebaseAuth();

    const safeName = sanitizeFileName(file.name || 'receita');
    const storageRef = ref(storage, `stores/${firebaseStoreId}/recipes/${recipeId}/${Date.now()}-${safeName}`);
    const uploaded = await uploadBytes(storageRef, file, { contentType: file.type || 'application/octet-stream' });
    return getDownloadURL(uploaded.ref);
  } catch (error) {
    console.warn('Upload no Firebase Storage falhou. Salvando anexo em base64 como fallback local.', error);
    return fileToDataUrl(file);
  }
}
