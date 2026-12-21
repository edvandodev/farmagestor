import { createId } from './id';
import type { Recipe, RecipeAttachment, RecipeAttachmentCategory, RecipeAttachmentLocation, RecipeAttachmentMetadata } from '../types';

export const attachmentCategories: readonly RecipeAttachmentCategory[] = ['Receita', 'Documento pessoal', 'Cupom fiscal', 'Outro'];
export const attachmentSizeLimit = 10 * 1024 * 1024;
export const imageFileTypes = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,.jpg,.jpeg,.png,.webp,.gif,.bmp';

export type AttachmentDraft<Category extends string = RecipeAttachmentCategory> =
  RecipeAttachmentMetadata<Category> & (RecipeAttachmentLocation | { file: File });

export function recipeAttachments(recipe: Recipe | null): RecipeAttachment[] {
  if (!recipe) return [];
  if (Array.isArray(recipe.attachments)) return recipe.attachments;

  const source = recipe.fileUrl || recipe.fileData || recipe.attachmentUrl;
  if (!source) return [];
  const dataType = /^data:([^;,]+)/i.exec(source)?.[1];
  const pdfName = /\.pdf(?:$|[?#])/i.test(recipe.fileName || '') || /\.pdf(?:$|[?#])/i.test(source);
  const contentType = dataType || recipe.fileType || (pdfName ? 'application/pdf' : 'image/jpeg');
  const legacyUrl = source === recipe.fileData && /^[a-z0-9+/]+={0,2}$/i.test(source)
    ? `data:${contentType};base64,${source}`
    : source;
  return [{
    id: 'legacy-receipt',
    name: recipe.fileName || (contentType === 'application/pdf' ? 'Receita.pdf' : 'Receita'),
    contentType,
    size: recipe.fileSize || 0,
    category: 'Receita',
    legacyUrl,
  }];
}

export function hasRecipeAttachment(items: AttachmentDraft<string>[]): boolean {
  return items.some(item => item.category === 'Receita');
}

export function countRecipeDocuments(recipes: Recipe[]): number {
  return recipes.reduce((count, recipe) => count + recipeAttachments(recipe).length, 0);
}

export async function inspectAttachment(blob: Blob): Promise<string> {
  if (blob.size === 0 || blob.size >= attachmentSizeLimit) {
    throw new Error('Escolha um arquivo com conteúdo e menos de 10 MB.');
  }
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const starts = (...bytes: number[]) => bytes.every((value, index) => header[index] === value);
  const ascii = String.fromCharCode(...header);

  if (ascii.startsWith('%PDF-')) return 'application/pdf';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) return 'image/gif';
  if (ascii.startsWith('BM')) return 'image/bmp';
  throw new Error('Formato inválido. Use JPG, PNG, WebP, GIF, BMP ou PDF.');
}

export async function makeAttachmentDraft<Category extends string>(file: File, category: Category, selection?: 'image' | 'pdf'): Promise<AttachmentDraft<Category>> {
  const contentType = await inspectAttachment(file);
  if (selection === 'image' && !contentType.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (selection === 'pdf' && contentType !== 'application/pdf') throw new Error('Escolha um arquivo PDF.');
  return { id: createId('anexo'), name: file.name, contentType, size: file.size, category, file };
}

export async function saveAttachmentQueue<Category extends string>(
  items: AttachmentDraft<Category>[],
  save: (file: File, item: RecipeAttachmentMetadata<Category>) => Promise<RecipeAttachmentLocation>,
  onSaved?: (item: RecipeAttachmentMetadata<Category> & RecipeAttachmentLocation) => void,
): Promise<(RecipeAttachmentMetadata<Category> & RecipeAttachmentLocation)[]> {
  const saved: (RecipeAttachmentMetadata<Category> & RecipeAttachmentLocation)[] = [];
  for (const item of items) {
    if (!('file' in item)) {
      saved.push(item);
      continue;
    }

    const { file, ...metadata } = item;
    let location: RecipeAttachmentLocation;
    try {
      location = await save(file, metadata);
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      throw new Error(`Falha ao gravar “${metadata.name}”. ${detail || 'Verifique a conexão e tente novamente.'}`, { cause: error });
    }
    const attachment = { ...metadata, ...location };
    onSaved?.(attachment);
    saved.push(attachment);
  }
  return saved;
}
