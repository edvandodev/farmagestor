import type { PayableAccount, PayableAttachment, PayableAttachmentCategory } from '../types';

export const payableDocument = 'Documento da conta';
export const paymentReceipt = 'Comprovante de pagamento';
export const payableAttachmentCategories: readonly PayableAttachmentCategory[] = [
  payableDocument, paymentReceipt, 'Outro', 'Sem categoria',
];

export function payableAttachments(account: PayableAccount): PayableAttachment[] {
  if (Array.isArray(account.attachments)) return account.attachments;
  const legacy = account.attachment;
  if (!legacy?.url) return [];
  const dataType = /^data:([^;,]+)/i.exec(legacy.url)?.[1];
  const extension = legacy.name.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
  };
  return [{
    id: legacy.id,
    name: legacy.name,
    size: legacy.size ?? 0,
    contentType: legacy.type || dataType || (extension && types[extension]) || 'application/octet-stream',
    category: 'Sem categoria',
    legacyUrl: legacy.url,
  }];
}
