import React, { useEffect, useId, useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/utils';
import { saveRecipeAttachment } from '../lib/fileStorage';
import { attachmentCategories, hasRecipeAttachment, recipeAttachments, saveAttachmentQueue, type AttachmentDraft } from '../lib/recipeAttachments';
import { Customer, Recipe, RecipeAttachmentCategory } from '../types';
import { useToast } from './ToastProvider';
import { createId } from '../lib/id';
import SearchableCustomerSelect from './SearchableCustomerSelect';
import RecipeAttachmentManager from './RecipeAttachmentManager';

type RecipeFormModalProps = {
  accountUid: string;
  isOpen: boolean;
  customers: Customer[];
  addRecipe: (recipe: Omit<Recipe, 'id' | 'status'> & Partial<Pick<Recipe, 'id' | 'status'>>) => Recipe;
  updateRecipe: (recipe: Recipe) => void;
  onClose: () => void;
  editingRecipe?: Recipe | null;
  initialClientId?: string;
  lockClientSelection?: boolean;
  customerFilter?: (customer: Customer) => boolean;
  allowCustomerDocuments?: boolean;
  onSaved?: (recipe: Recipe) => void;
};

export default function RecipeFormModal({
  accountUid,
  isOpen,
  customers,
  addRecipe,
  updateRecipe,
  onClose,
  editingRecipe = null,
  initialClientId,
  lockClientSelection = false,
  customerFilter,
  allowCustomerDocuments = false,
  onSaved,
}: RecipeFormModalProps) {
  const toast = useToast();
  const formId = useId();
  const [attachments, setAttachments] = useState<AttachmentDraft[]>(() => recipeAttachments(editingRecipe));
  const [managerOpen, setManagerOpen] = useState(false);
  const [recipeId, setRecipeId] = useState(() => editingRecipe?.id || createId('receita'));
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingName, setUploadingName] = useState('');
  const saveController = useRef<AbortController | null>(null);
  const [selectedClientId, setSelectedClientId] = useState(editingRecipe?.clientId || editingRecipe?.customerId || initialClientId || '');
  const [fieldErrors, setFieldErrors] = useState<{ clientId?: string; file?: string; expirationDate?: string; submit?: string }>({});

  const selectedCustomer = customers.find((customer) => customer.id === selectedClientId);
  const selectableCustomers = customerFilter ? customers.filter(customerFilter) : customers;
  const categoryCounts = attachmentCategories.map(category => ({
    category,
    count: attachments.filter(item => item.category === category).length,
  })).filter(item => item.count > 0);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedClientId(editingRecipe?.clientId || editingRecipe?.customerId || initialClientId || '');
    setAttachments(recipeAttachments(editingRecipe));
    setRecipeId(editingRecipe?.id || createId('receita'));
    setManagerOpen(false);
    setFieldErrors({});
  }, [isOpen, editingRecipe, initialClientId]);

  useEffect(() => () => saveController.current?.abort(), []);

  const handleClose = () => {
    if (isSaving) return;
    setManagerOpen(false);
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveController.current || managerOpen) return;

    const formData = new FormData(event.currentTarget);
    const clientId = (formData.get('clientId') as string) || selectedClientId;
    const customer = customers.find((item) => item.id === clientId);
    const expirationDate = formData.get('expirationDate') as string;
    const nextErrors: typeof fieldErrors = {};

    if (!customer) {
      nextErrors.clientId = 'Selecione um cliente para vincular os documentos.';
    }

    const includesRecipe = hasRecipeAttachment(attachments);
    if (!attachments.length && allowCustomerDocuments) {
      nextErrors.file = 'Adicione pelo menos um documento.';
    } else if (!allowCustomerDocuments && !includesRecipe) {
      nextErrors.file = 'Adicione pelo menos um documento na categoria Receita.';
    }

    if (Object.keys(nextErrors).length > 0 || !customer) {
      setFieldErrors(nextErrors);
      return;
    }

    let status: Recipe['status'] = 'valida';
    if (expirationDate) {
      const currentExpiry = new Date(`${expirationDate}T23:59:59`);
      const today = new Date();
      const diffDays = Math.ceil((currentExpiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) status = 'vencida';
      else if (diffDays <= 30) status = 'vencendo';
    }
    if (editingRecipe?.status === 'cancelada') status = 'cancelada';

    const controller = new AbortController();
    saveController.current = controller;
    setIsSaving(true);

    try {
      setFieldErrors({});
      const savedAttachments = await saveAttachmentQueue<RecipeAttachmentCategory>(
        attachments,
        (file, metadata) => {
          setUploadingName(metadata.name);
          return saveRecipeAttachment(file, metadata, recipeId, accountUid, controller.signal, customer);
        },
        saved => setAttachments(current => current.map(item => item.id === saved.id ? saved : item)),
      );

      if (controller.signal.aborted) throw new Error('Gravação interrompida. Os documentos continuam no formulário.');
      setUploadingName('');
      const recipeData = {
        clientId,
        customerId: clientId,
        clientName: customer.name,
        clientCpf: customer.cpf,
        attachments: savedAttachments,
        doctorName: formData.get('doctorName') as string,
        doctorCrm: formData.get('doctorCrm') as string,
        doctorCrmUf: formData.get('doctorCrmUf') as string,
        issueDate: formData.get('issueDate') as string,
        expirationDate,
        medicationDescription: formData.get('medicationDescription') as string,
        notes: formData.get('notes') as string,
      };

      const now = new Date().toISOString();
      const customerDocuments = allowCustomerDocuments &&
        (!includesRecipe || !(customer.isFarmaciaPopular || customer.participaFarmaciaPopular));
      let savedRecipe: Recipe;
      if (editingRecipe) {
        const { fileName, fileType, fileSize, fileUrl, fileData, attachmentUrl, customerDocuments: previousScope, ...existing } = editingRecipe;
        savedRecipe = { ...existing, ...recipeData, ...(customerDocuments && { customerDocuments: true }), status, updatedAt: now };
        updateRecipe(savedRecipe);
      } else {
        savedRecipe = addRecipe({ ...recipeData, ...(customerDocuments && { customerDocuments: true }), status, id: recipeId, createdAt: now, updatedAt: now });
      }

      toast.success(editingRecipe ? 'Documentos atualizados com sucesso.' : 'Documentos anexados com sucesso.');
      setFieldErrors({});
      onSaved?.(savedRecipe);
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar os documentos. Tente novamente.';
      setFieldErrors((current) => ({ ...current, submit: message }));
      toast.error(message);
    } finally {
      saveController.current = null;
      setUploadingName('');
      setIsSaving(false);
    }
  };

  const sectionTitle = (title: string) => (
    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{title}</h4>
  );

  const fieldError = (message?: string) => (
    message ? <p className="mt-1 text-[11px] font-semibold text-red-600">{message}</p> : null
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) handleClose();
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${formId}-titulo`}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="flex max-h-[90vh] w-full max-w-[820px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-5">
                <div>
                  <h3 id={`${formId}-titulo`} className="text-xl font-bold text-gray-900">{editingRecipe ? 'Editar documentos' : 'Anexar documentos'}</h3>
                  <p className="mt-1 text-sm font-medium text-gray-500">Vincule os documentos ao cliente selecionado</p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar formulário de documentos"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-600 disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <section className="space-y-2">
                  {sectionTitle('Cliente')}
                  {lockClientSelection ? (
                    <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Cliente</p>
                      <p className="mt-0.5 text-sm font-semibold text-gray-900">{selectedCustomer?.name || 'Cliente atual'}</p>
                      {selectedCustomer?.cpf && <p className="mt-0.5 text-xs font-medium text-gray-500">CPF: {selectedCustomer.cpf}</p>}
                      <input type="hidden" name="clientId" value={selectedClientId} />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <SearchableCustomerSelect
                        customers={selectableCustomers}
                        value={selectedClientId}
                        onChange={(customerId) => {
                          setSelectedClientId(customerId);
                          setFieldErrors((current) => ({ ...current, clientId: undefined, submit: undefined }));
                        }}
                      />
                      <input type="hidden" name="clientId" value={selectedClientId} />
                      {fieldError(fieldErrors.clientId)}
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  {sectionTitle(allowCustomerDocuments ? 'Documentos do cliente' : 'Documentos do atendimento')}
                  <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-gray-50 px-4 py-3", fieldErrors.file ? "border-red-300" : "border-gray-200")}>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{attachments.length} {attachments.length === 1 ? 'documento' : 'documentos'}</p>
                      {categoryCounts.length > 0 ? (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {categoryCounts.map(({ category, count }) => <span key={category} className="rounded-lg bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700">{category} ({count})</span>)}
                        </div>
                      ) : <p className="mt-1 text-xs text-gray-500">{allowCustomerDocuments
                        ? 'Adicione documentos pessoais, receitas ou outros arquivos.'
                        : 'Adicione a receita. Documento pessoal e cupom fiscal são opcionais.'}</p>}
                    </div>
                    <button type="button" className="btn-secondary" disabled={isSaving} onClick={() => setManagerOpen(true)}><Paperclip size={17} /> Gerenciar anexos</button>
                  </div>
                  {fieldError(fieldErrors.file)}
                </section>

                <section className="space-y-3">
                  {sectionTitle('Dados da receita')}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor={`${formId}-emissao`} className="text-xs font-medium text-gray-500">Data de emissão <span className="text-gray-400">(opcional)</span></label>
                      <input id={`${formId}-emissao`} type="date" name="issueDate" defaultValue={editingRecipe?.issueDate} className="input-field" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={`${formId}-validade`} className="text-xs font-semibold text-gray-700">Data de validade <span className="text-gray-400">(opcional)</span></label>
                      <input
                        type="date"
                        id={`${formId}-validade`}
                        name="expirationDate"
                        defaultValue={editingRecipe?.expirationDate}
                        className={cn('input-field font-semibold', fieldErrors.expirationDate && 'border-red-300 focus:border-red-400')}
                        onChange={() => setFieldErrors((current) => ({ ...current, expirationDate: undefined, submit: undefined }))}
                      />
                      {fieldError(fieldErrors.expirationDate)}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor={`${formId}-medicamento`} className="text-xs font-medium text-gray-500">Medicamento / descrição <span className="text-gray-400">(opcional)</span></label>
                    <textarea id={`${formId}-medicamento`} name="medicationDescription" defaultValue={editingRecipe?.medicationDescription} rows={2} className="input-field min-h-[72px] resize-none" placeholder="Ex: Losartana Potássica 50 mg — 60 comprimidos" />
                  </div>
                </section>

                <section className="space-y-3">
                  {sectionTitle('Dados do médico')}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px_96px]">
                  <div className="space-y-1">
                    <label htmlFor={`${formId}-medico`} className="text-xs font-medium text-gray-500">Médico <span className="text-gray-400">(opcional)</span></label>
                    <input id={`${formId}-medico`} name="doctorName" defaultValue={editingRecipe?.doctorName} className="input-field" placeholder="Nome" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`${formId}-crm`} className="text-xs font-medium text-gray-500">CRM <span className="text-gray-400">(opcional)</span></label>
                    <input id={`${formId}-crm`} name="doctorCrm" defaultValue={editingRecipe?.doctorCrm} className="input-field" placeholder="000000" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`${formId}-uf`} className="text-xs font-medium text-gray-500">UF do CRM</label>
                    <input id={`${formId}-uf`} name="doctorCrmUf" defaultValue={editingRecipe?.doctorCrmUf} className="input-field" placeholder="SP" maxLength={2} />
                  </div>
                  </div>
                </section>

                <section className="space-y-3">
                  {sectionTitle('Observações')}
                  <div className="space-y-1">
                    <label htmlFor={`${formId}-observacoes`} className="text-xs font-medium text-gray-500">Observações <span className="text-gray-400">(opcional)</span></label>
                    <input id={`${formId}-observacoes`} name="notes" defaultValue={editingRecipe?.notes} className="input-field" placeholder="Opcional..." />
                  </div>
                </section>

                </div>

                <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 bg-white px-6 py-4">
                  {fieldErrors.submit && <p role="alert" className="w-full text-sm font-medium text-red-700">{fieldErrors.submit}</p>}
                  {uploadingName && <p role="status" className="mr-auto max-w-full truncate text-sm text-gray-600">Gravando {uploadingName}…</p>}
                  {isSaving
                    ? <button type="button" onClick={() => saveController.current?.abort()} className="btn-secondary">Interromper gravação</button>
                    : <button type="button" onClick={handleClose} className="btn-secondary min-w-28">Cancelar</button>}
                  <button type="submit" className="btn-primary min-w-36 disabled:cursor-not-allowed disabled:opacity-60" disabled={isSaving}>
                    {isSaving ? 'Salvando…' : fieldErrors.submit ? 'Tentar novamente' : 'Salvar documentos'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isOpen && managerOpen && (
        <RecipeAttachmentManager
          initialItems={attachments}
          categories={attachmentCategories}
          defaultCategory={allowCustomerDocuments ? 'Documento pessoal' : 'Outro'}
          recipeCategory={allowCustomerDocuments ? undefined : 'Receita'}
          recipeId={recipeId}
          accountUid={accountUid}
          onClose={() => setManagerOpen(false)}
          onConfirm={items => {
            setAttachments(items);
            setManagerOpen(false);
            setFieldErrors(current => ({ ...current, file: undefined, submit: undefined }));
          }}
        />
      )}
    </>
  );
}
