import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Paperclip, ReceiptText, X } from 'lucide-react';
import type { useSystem } from '../hooks/useSystem';
import { savePayableAttachment } from '../lib/fileStorage';
import { createId } from '../lib/id';
import { payableAttachmentCategories, payableAttachments, payableDocument, paymentReceipt } from '../lib/payableAttachments';
import { saveAttachmentQueue, type AttachmentDraft } from '../lib/recipeAttachments';
import { localDate, requireNumber, validDate } from '../lib/stock';
import type { PayableAccount, PayableAttachmentCategory, PayableType } from '../types';
import MoneyInput from './MoneyInput';
import RecipeAttachmentManager from './RecipeAttachmentManager';

export const payableTypes: PayableType[] = ['Conta', 'Boleto', 'Duplicata', 'Despesa', 'Outro'];
const categories = ['Fornecedor', 'Aluguel', 'Energia', 'Água', 'Internet', 'Impostos', 'Salários', 'Manutenção', 'Outros'];
const paymentMethods = ['Boleto', 'Pix', 'Dinheiro', 'Débito', 'Crédito', 'Transferência', 'Diversos'];

export default function PayableFormModal({ system, account, onClose }: {
  system: Pick<ReturnType<typeof useSystem>, 'accountUid' | 'addPayable' | 'markPayablePaid'>;
  account?: PayableAccount;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [accountId] = useState(() => account?.id ?? createId('conta'));
  const [paid, setPaid] = useState(Boolean(account));
  const [paymentDate, setPaymentDate] = useState(localDate);
  const [attachments, setAttachments] = useState<AttachmentDraft<PayableAttachmentCategory>[]>(() => account ? payableAttachments(account) : []);
  const [managerOpen, setManagerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const Icon = account ? CheckCircle2 : ReceiptText;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLInputElement>('input[name="description"], input[name="paymentDate"]')?.focus({ preventScroll: true });
    return () => dialog?.close();
  }, []);

  const close = () => {
    if (!submitting.current) onClose();
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    const description = account?.description ?? String(form.get('description') ?? '').trim();
    const dueDate = String(form.get('dueDate') ?? '');
    const paymentMethod = String(form.get('paymentMethod')) as PayableAccount['paymentMethod'];
    submitting.current = true;
    setSaving(true);
    setError('');

    try {
      const amount = account ? account.amount : requireNumber(form.get('amount'), 'Valor da conta', true);
      if (!account && (!description || !validDate(dueDate))) throw new Error('Informe a descrição e um vencimento válido.');
      if (paid && !validDate(paymentDate)) throw new Error('Informe uma data de pagamento válida.');

      const savedAttachments = await saveAttachmentQueue<PayableAttachmentCategory>(
        attachments,
        (file, item) => savePayableAttachment(file, item, accountId, description, system.accountUid),
        saved => setAttachments(current => current.map(item => item.id === saved.id ? saved : item)),
      );

      if (account) {
        system.markPayablePaid(accountId, paymentDate, paymentMethod, savedAttachments);
      } else {
        system.addPayable({
          id: accountId,
          description,
          supplier: String(form.get('supplier') ?? '').trim(),
          type: form.get('type') as PayableType,
          category: String(form.get('category') ?? ''),
          dueDate,
          amount,
          paymentMethod,
          status: paid ? 'pago' : 'pendente',
          ...(paid && { paymentDate }),
          attachments: savedAttachments,
          notes: String(form.get('notes') ?? '').trim(),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar. Tente novamente.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      {createPortal(
        <dialog
          ref={dialogRef}
          aria-labelledby={titleId}
          onCancel={event => { event.preventDefault(); close(); }}
          onKeyDown={event => event.stopPropagation()}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[46rem] overflow-hidden rounded-3xl bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-950/55 backdrop:backdrop-blur-sm sm:max-h-[92dvh] sm:w-[calc(100%-2rem)]"
        >
          <form onSubmit={save} aria-busy={saving} className="flex max-h-[calc(100dvh-1rem)] min-h-0 flex-col sm:max-h-[92dvh]">
            <header className="flex shrink-0 items-center gap-3 border-b border-gray-100 px-4 py-4 sm:gap-4 sm:px-6">
              <span className="icon-surface size-11 shrink-0" aria-hidden="true"><Icon size={22} /></span>
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-xl font-bold leading-tight">{account ? 'Marcar como paga' : 'Nova conta'}</h2>
                <p className="mt-1 text-sm text-gray-600">{account?.description ?? 'Cadastre uma conta a pagar ou registre um pagamento já realizado.'}</p>
              </div>
              <button type="button" aria-label="Fechar" onClick={close} disabled={saving} className="self-start rounded-xl p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"><X size={20} /></button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
              <fieldset disabled={saving} className="min-w-0 space-y-4">
                {!account && (
                  <section aria-label="Dados da conta" className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:gap-x-4">
                    <Field label="Descrição" className="col-span-2 sm:col-span-4"><input name="description" required pattern={'.*\\S.*'} placeholder="Ex.: Boleto do fornecedor" className="input-field" /></Field>
                    <Field label="Valor" className="col-span-2"><MoneyInput name="amount" required /></Field>
                    <Field label="Fornecedor ou beneficiário" optional className="col-span-2 sm:col-span-3"><input name="supplier" placeholder="Nome do fornecedor" className="input-field" /></Field>
                    <Field label="Tipo" className="sm:col-span-3"><select name="type" className="input-field">{payableTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
                    <Field label="Categoria" className="sm:col-span-3"><select name="category" className="input-field">{categories.map(category => <option key={category}>{category}</option>)}</select></Field>
                    <Field label="Vencimento" className="col-span-2 sm:col-span-3"><input name="dueDate" type="date" required defaultValue={localDate()} className="input-field" /></Field>
                  </section>
                )}

                <section aria-label="Pagamento" className="grid gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4">
                  {!account && (
                    <Field label="Status"><select value={paid ? 'pago' : 'pendente'} onChange={event => setPaid(event.target.value === 'pago')} className="input-field"><option value="pendente">Pendente</option><option value="pago">Pago</option></select></Field>
                  )}
                  <Field label="Forma de pagamento"><select name="paymentMethod" defaultValue={account?.paymentMethod ?? 'Boleto'} className="input-field">{paymentMethods.map(method => <option key={method}>{method}</option>)}</select></Field>
                  {paid && <Field label="Data de pagamento"><input name="paymentDate" type="date" required value={paymentDate} onChange={event => setPaymentDate(event.target.value)} className="input-field" /></Field>}
                </section>

                <section aria-label="Anexos" className="rounded-2xl border border-gray-200 bg-gray-50 px-3 py-3 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="text-sm font-semibold text-gray-800">Anexos <span className="font-normal text-gray-500">(opcional)</span></p>
                      <p className="mt-1 truncate text-xs text-gray-600" aria-live="polite">
                        {attachments.length ? `${attachments.length} ${attachments.length === 1 ? 'arquivo' : 'arquivos'}` : 'Adicione boletos, duplicatas ou comprovantes.'}
                      </p>
                    </div>
                    <button type="button" className="btn-secondary text-sm" onClick={() => setManagerOpen(true)}><Paperclip size={17} /> Gerenciar anexos</button>
                  </div>
                </section>

                {!account && <Field label="Observações" optional><textarea name="notes" rows={2} placeholder="Informações adicionais sobre a conta" className="input-field min-h-[4.5rem] resize-y" /></Field>}
              </fieldset>
            </div>

            <footer className="shrink-0 space-y-3 border-t border-gray-100 px-4 py-3 sm:px-6 sm:py-4">
              {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={close} disabled={saving} className="btn-secondary text-sm disabled:opacity-50">Cancelar</button>
                <button type="submit" disabled={saving} className="btn-primary text-sm disabled:opacity-60">{saving ? 'Salvando…' : account ? 'Confirmar pagamento' : 'Salvar conta'}</button>
              </div>
            </footer>
          </form>
        </dialog>,
        document.body,
      )}
      {managerOpen && (
        <RecipeAttachmentManager
          initialItems={attachments}
          categories={payableAttachmentCategories}
          defaultCategory={account ? paymentReceipt : payableDocument}
          payableDescription={account?.description}
          recipeId={accountId}
          accountUid={system.accountUid}
          onClose={() => setManagerOpen(false)}
          onConfirm={items => {
            setAttachments(items);
            setManagerOpen(false);
          }}
        />
      )}
    </>
  );
}

function Field({ label, optional, className, children }: { label: string; optional?: boolean; className?: string; children: ReactNode }) {
  return (
    <label className={`block min-w-0 space-y-1.5 ${className ?? ''}`}>
      <span className="block text-sm font-semibold text-gray-700">{label}{optional && <span className="ml-1 text-xs font-normal text-gray-500">(opcional)</span>}</span>
      {children}
    </label>
  );
}
