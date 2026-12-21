import { useEffect, useRef, useState } from 'react';
import { FileText, ScanLine } from 'lucide-react';
import { createId } from '../lib/id';
import { saveRecipeAttachment } from '../lib/fileStorage';
import { saveAttachmentQueue } from '../lib/recipeAttachments';
import type { Customer, RecipeAttachment, SignedDebtStatement } from '../types';
import AttachmentDialog from './AttachmentDialog';
import RecipeAttachmentManager from './RecipeAttachmentManager';
import { AttachmentPreview } from './RecipeAttachmentPreview';

export function ScanDebtStatementButton({ accountUid, customer, issuedAt, saleId, onSave }: {
  accountUid: string;
  customer: Pick<Customer, 'id' | 'name'>;
  issuedAt: string;
  saleId?: string;
  onSave: (statement: SignedDebtStatement) => void;
}) {
  const [statementId, setStatementId] = useState<string>();
  const [saved, setSaved] = useState(false);
  const saveController = useRef<AbortController>(null);

  useEffect(() => () => saveController.current?.abort(), []);

  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => {
        setSaved(false);
        setStatementId(createId('extrato'));
      }}>
        <ScanLine size={17} /> Scanear extrato
      </button>
      {saved && <p role="status" className="w-full text-right text-xs font-medium text-green-700">Salvo em Documentos → Extratos assinados.</p>}
      {statementId && (
        <RecipeAttachmentManager
          signedStatement
          defaultCategory="Extrato assinado"
          initialItems={[]}
          recipeId={statementId}
          accountUid={accountUid}
          onClose={() => setStatementId(undefined)}
          onConfirm={async items => {
            const controller = new AbortController();
            saveController.current = controller;
            try {
              const attachments = await saveAttachmentQueue(items,
                (file, item) => saveRecipeAttachment(file, item, statementId, accountUid, controller.signal, customer),
              );
              if (controller.signal.aborted) return;
              onSave({ id: statementId, customerId: customer.id, issuedAt, ...(saleId ? { saleId } : {}), attachments });
              setSaved(true);
              setStatementId(undefined);
            } finally {
              saveController.current = null;
            }
          }}
        />
      )}
    </>
  );
}

export function SignedDebtStatementList({ statements, customer, accountUid }: {
  statements: SignedDebtStatement[];
  customer: Customer;
  accountUid: string;
}) {
  const [selected, setSelected] = useState<{ statement: SignedDebtStatement; item: RecipeAttachment }>();
  const sortedStatements = [...statements].sort((a, b) => Date.parse(b.issuedAt) - Date.parse(a.issuedAt));

  return (
    <section aria-label="Extratos assinados">
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
        {sortedStatements.map(statement => (
          <li key={statement.id} className="space-y-2 px-4 py-3">
            <time dateTime={statement.issuedAt} className="block text-sm font-semibold text-gray-800">
              {new Date(statement.issuedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </time>
            <div className="flex flex-wrap gap-2">
              {statement.attachments.map(item => (
                <button key={item.id} type="button" className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-brand-50 px-2.5 py-1.5 text-left text-sm font-medium text-brand-700 hover:bg-brand-100" onClick={() => setSelected({ statement, item })}>
                  <FileText size={15} className="shrink-0" /> <span className="min-w-0 break-all">{item.name}</span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {selected && (
        <AttachmentDialog title={selected.item.name} onClose={() => setSelected(undefined)}>
          <div className="min-h-0 flex-1 p-4">
            <AttachmentPreview item={selected.item} recipeId={selected.statement.id} accountUid={accountUid} clientId={customer.id} clientName={customer.name} />
          </div>
        </AttachmentDialog>
      )}
    </section>
  );
}
