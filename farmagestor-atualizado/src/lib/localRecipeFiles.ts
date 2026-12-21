export type RecipeFileScope = [uid: string, recipeId: string, attachmentId: string];
export type RecipeFileDetails = { name: string; contentType: string } & (
  { kind?: 'cliente'; clientId: string; clientName: string }
  | { kind: 'conta'; payableId: string; description: string }
);

export interface DesktopRecipeFiles {
  save: (scope: RecipeFileScope, bytes: ArrayBuffer, details: RecipeFileDetails) => Promise<void>;
  read: (scope: RecipeFileScope, details?: RecipeFileDetails) => Promise<ArrayBuffer | null>;
}

function isMissingDesktopHandler(error: unknown, action: 'save' | 'read'): boolean {
  return error instanceof Error && error.message.includes(`No handler registered for 'recipe-files:${action}'`);
}

async function accessBrowserFile(scope: RecipeFileScope, file?: Blob): Promise<Blob | undefined> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('farmagestor-recipe-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('attachments');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const transaction = database.transaction('attachments', file ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('attachments');
      const request = file ? store.put(file, scope) : store.get(scope);
      transaction.oncomplete = () => resolve(file ? undefined : request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function saveLocalRecipeFile(scope: RecipeFileScope, file: Blob, details: RecipeFileDetails): Promise<'desktop' | 'browser'> {
  const files = window.farmagestorDesktop?.recipeFiles;
  if (files) {
    try {
      await files.save(scope, await file.arrayBuffer(), details);
      return 'desktop';
    } catch (error) {
      // The development page and preload can update while Electron's main process is still running the previous code.
      if (!isMissingDesktopHandler(error, 'save')) throw error;
    }
  }
  try {
    await accessBrowserFile(scope, file);
    return 'browser';
  } catch (error) {
    throw new Error('Não foi possível gravar este anexo no armazenamento local. Confira o espaço disponível e as permissões.', { cause: error });
  }
}

export async function readLocalRecipeFile(scope: RecipeFileScope, location: 'desktop' | 'browser', details?: RecipeFileDetails): Promise<Blob> {
  let file: Blob | undefined;
  if (location === 'browser') {
    file = await accessBrowserFile(scope);
  } else {
    try {
      const bytes = await window.farmagestorDesktop?.recipeFiles?.read(scope, details);
      if (bytes) file = new Blob([bytes]);
    } catch (error) {
      if (!isMissingDesktopHandler(error, 'read')) throw error;
      throw new Error('Feche e reabra o FarmaGestor atualizado para acessar os anexos da pasta local.', { cause: error });
    }
  }
  if (!file) {
    throw new Error(location === 'desktop'
      ? 'Abra o anexo no computador em que ele foi cadastrado.'
      : 'Abra o anexo no perfil do FarmaGestor ou do navegador em que ele foi cadastrado.');
  }
  return file;
}
