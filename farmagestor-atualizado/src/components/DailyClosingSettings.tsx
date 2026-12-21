import { useState, type FormEvent } from 'react';
import { ChevronDown, Clock3, MessageCircle } from 'lucide-react';
import type { useDailyClosing } from '../hooks/useDailyClosing';

const templateBody = `FarmaGestor · Resumo do caixa de {{1}}.
Vendas registradas no dia: {{2}}. Estornos registrados: {{3}}.
Recebimentos por meio de pagamento: {{4}}.
Total de saídas do caixa: {{5}}. Saldo a prazo das vendas do dia: {{6}}.
Contas vencidas e a vencer em sete dias (quantidade e valor): {{7}}.
Farmácia Popular. Repasse previsto das vendas do dia: {{8}}. Repasse recebido no dia: {{9}}.
Última confirmação de sincronização: {{10}}. Consulte o painel da farmácia para ver os detalhes.`;

export default function DailyClosingSettings({ automation, recipient, saveRecipient, recipientPending }: {
  automation: ReturnType<typeof useDailyClosing>;
  recipient: string | null;
  saveRecipient: (recipient: string) => void;
  recipientPending: boolean;
}) {
  const [copyNotice, setCopyNotice] = useState('');
  const [testing, setTesting] = useState(false);
  const [credentialsChanged, setCredentialsChanged] = useState(false);
  const [testNotice, setTestNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [recipientDraft, setRecipientDraft] = useState<string | null>(null);
  const [recipientNotice, setRecipientNotice] = useState('');
  const { status } = automation;
  const savedNumber = recipient ?? status?.config?.recipient ?? '';

  const testBlocked = recipientDraft !== null || !savedNumber ? 'Salve o número de destino antes de testar.'
    : recipientPending ? 'Aguardando sincronização do destinatário.'
    : credentialsChanged || !status?.config ? 'Salve as credenciais antes de testar.' : '';

  async function sendTest() {
    if (testing || saving || testBlocked) return;
    setTesting(true);
    setTestNotice('');
    try {
      const result = await automation.testWhatsApp(savedNumber);
      const hints: Record<number, string> = {
        190: 'Confira a validade do token.',
        100: 'Confira o ID do telefone e os parâmetros do modelo.',
        131005: 'Confira o acesso do usuário do sistema à conta do WhatsApp.',
        132001: 'Confira se o modelo está aprovado em português do Brasil na conta do remetente.',
        132000: 'O modelo precisa aceitar dez variáveis no corpo.',
        130497: 'A Meta restringiu o envio para o país do destinatário.',
      };
      if (result.status === 'accepted') setTestNotice('A Meta aceitou o teste para +' + savedNumber + '. Confira a entrega no WhatsApp.');
      else if (result.status === 'uncertain') setTestNotice('Envio sem confirmação. Confira o WhatsApp antes de repetir o teste.');
      else if (result.code) setTestNotice('A Meta recusou o teste (código ' + result.code + '). ' + (hints[result.code] || 'Confira a conta e o modelo no Gerenciador do WhatsApp.'));
      else setTestNotice('Não foi possível conectar à Meta. Confira a internet.');
    } catch (error) {
      setTestNotice(error instanceof Error ? error.message : 'Falha ao testar o envio.');
    } finally {
      setTesting(false);
    }
  }

  function updateRecipient(number: string) {
    try {
      setTestNotice('');
      saveRecipient(number);
      setRecipientDraft(null);
      setRecipientNotice(number ? 'Número salvo.' : 'Número removido. O envio fica pausado.');
    } catch (error) {
      setRecipientNotice(error instanceof Error ? error.message : 'Não foi possível salvar o número.');
    }
  }

  function submitRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = String(new FormData(event.currentTarget).get('recipient') ?? '').trim();
    const number = raw.replace(/[+\s().-]/g, '');
    if (!/^[+\d\s().-]+$/.test(raw) || !/^[1-9]\d{7,14}$/.test(number)) {
      setRecipientNotice('Informe o DDI, o DDD e o número. Exemplo +55 (11) 99999-9999.');
      return;
    }
    updateRecipient(number);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (key: string) => String(fields.get(key) ?? '').trim();
    const removeWhatsApp = fields.has('removeWhatsApp');
    const phoneId = value('phoneId');
    const token = value('token');
    const configureWhatsApp = !removeWhatsApp && Boolean(phoneId || token);
    setNotice('');
    setSaving(true);
    try {
      await automation.configure({
        enabled: fields.has('enabled'),
        removeWhatsApp,
        ...(configureWhatsApp ? { config: { phoneId, token, version: value('version'), template: value('template') } } : {}),
      });
      setCredentialsChanged(false);
      setTestNotice('');
      const tokenField = form.elements.namedItem('token') as HTMLInputElement | null;
      if (tokenField) tokenField.value = '';
      setNotice('Configuração salva neste computador.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível salvar a configuração.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="closing-settings">
      <div className="flex items-center gap-2 text-gray-900">
        <MessageCircle size={20} className="text-brand-600" />
        <h3 id="closing-settings" className="text-lg font-bold">Fechamento diário e WhatsApp</h3>
      </div>
      <div className="card divide-y divide-gray-100">
        <form className="space-y-3 p-5 sm:p-6" onSubmit={submitRecipient}>
          <div>
            <h4 className="text-sm font-bold text-gray-900">Destinatário do resumo</h4>
            <p className="text-xs text-gray-600">O computador do balcão usa este número quando estiver conectado à mesma conta FarmaGestor.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-full max-w-xs text-xs font-semibold text-gray-700">
              WhatsApp do dono com DDI
              <input className="input-field mt-1" name="recipient" disabled={testing} type="tel" placeholder="+55 (11) 99999-9999"
                value={recipientDraft ?? (savedNumber ? '+' + savedNumber : '')}
                onChange={event => { setRecipientDraft(event.target.value); setRecipientNotice(''); }} />
            </label>
            <button className="btn-primary" disabled={testing} type="submit">Salvar número</button>
            {savedNumber && <button type="button" className="btn-secondary" disabled={testing} onClick={() => updateRecipient('')}>Remover número</button>}
          </div>
          {(recipientNotice || recipientPending) && <p role="status" className="text-xs text-gray-700">
            {[recipientNotice, recipientPending ? 'Aguardando sincronização.' : ''].filter(Boolean).join(' ')}
          </p>}
        </form>
        <div className="space-y-3 p-5 sm:p-6">
          <div className="flex items-start gap-2.5">
            <Clock3 size={17} className="mt-0.5 shrink-0 text-brand-600" />
            <div>
              <h4 className="text-sm font-bold text-gray-900">Fechamento automático às 19h</h4>
              <p className="text-xs text-gray-600">Horário de Brasília. Mantenha o FarmaGestor aberto no computador do caixa.</p>
            </div>
          </div>
          {status && (
            <div className="rounded-xl bg-gray-50 p-3 text-xs leading-relaxed text-gray-700" role="status">
              <p className="font-semibold">Envio automático pelo WhatsApp</p>
              <p>{!savedNumber ? 'Salve o número de destino com DDI.'
                : recipientPending ? 'Aguardando a sincronização do número.'
                : !status.config ? 'Conecte o WhatsApp Business com o modelo aprovado pela Meta.'
                : !status.enabledAt ? 'Marque a opção de fechar o caixa e salve para ativar o envio.'
                : 'Programado para as 19h. Destino +' + savedNumber + '.'}</p>
              {status.enabledAt && <p>O fechamento bloqueia novas vendas até o dia seguinte.</p>}
            </div>
          )}
          {!automation.available && <p className="text-xs text-gray-600">Ative o fechamento e conecte o WhatsApp Business no aplicativo Windows do balcão.</p>}
          {automation.available && !status && <p role="status" className="text-xs text-gray-600">{automation.error || 'Carregando a configuração do caixa…'}</p>}
          {status && <form key={JSON.stringify([status.enabledAt, status.config])} className="space-y-3" onSubmit={save}>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="enabled" disabled={testing || saving} defaultChecked={Boolean(status.enabledAt)} className="accent-brand-600" />
              Fechar o caixa às 19h e enviar o resumo se o WhatsApp estiver conectado
            </label>
            <details className="group rounded-xl border border-gray-200 bg-gray-50/50">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-gray-800">
                {status.config ? 'Credenciais do WhatsApp Business' : 'Conectar WhatsApp Business'}
                <ChevronDown size={16} className="shrink-0 text-gray-500 group-open:rotate-180" />
              </summary>
              <fieldset className="grid gap-3 border-t border-gray-200 p-3 sm:grid-cols-2" disabled={saving || testing} onChange={() => { setCredentialsChanged(true); setTestNotice(''); }}>
                <div className="space-y-2 text-xs text-gray-700 sm:col-span-2">
                  <p>No Gerenciador do WhatsApp, crie o modelo farmagestor_fechamento_diario em português do Brasil com variáveis numéricas. Aguarde a aprovação antes de ativar o envio.</p>
                  <details>
                    <summary className="cursor-pointer font-semibold text-brand-700">Ver modelo para a Meta</summary>
                    <p className="my-2 whitespace-pre-line rounded-lg bg-white p-3 leading-relaxed">{templateBody}</p>
                    <button type="button" className="btn-secondary" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(templateBody);
                        setCopyNotice('Modelo copiado.');
                      } catch { setCopyNotice('Selecione o texto acima e copie manualmente.'); }
                    }}>Copiar modelo</button>
                    <span role="status" className="ml-2">{copyNotice}</span>
                  </details>
                </div>
                <label className="text-xs font-semibold">ID do número da farmácia na Meta<input className="input-field mt-1" name="phoneId" inputMode="numeric" defaultValue={status.config?.phoneId} /></label>
                <label className="text-xs font-semibold">Modelo aprovado em português do Brasil<input className="input-field mt-1" name="template" defaultValue={status.config?.template ?? 'farmagestor_fechamento_diario'} /></label>
                <label className="text-xs font-semibold">Versão da Graph API<input className="input-field mt-1" name="version" defaultValue={status.config?.version ?? 'v27.0'} /></label>
                <label className="text-xs font-semibold">Token de acesso da Meta
                  <input className="input-field mt-1" name="token" type="password" autoComplete="new-password" placeholder={status.config ? 'Em branco mantém o token atual' : undefined} />
                </label>
                {status.config && <label className="flex items-center gap-2 text-xs sm:col-span-2">
                  <input type="checkbox" name="removeWhatsApp" /> Desconectar WhatsApp Business neste caixa
                </label>}
              </fieldset>
            </details>
            <button className="btn-secondary" type="submit" disabled={saving || testing}>{saving ? 'Salvando…' : 'Salvar configuração do caixa'}</button>
          </form>}
          {(notice || (status && automation.error)) && <p role="status" className="text-xs text-gray-700">{notice || automation.error}</p>}
        </div>
        {status && (
          <div className="space-y-2 p-5 sm:p-6">
            <h4 className="text-sm font-bold text-gray-900">Teste de envio</h4>
            <p className="text-xs leading-relaxed text-gray-600">
              Envia uma mensagem real com valores fictícios{savedNumber ? ' para +' + savedNumber : ''}.
              A Meta pode cobrar pelo envio. O teste mantém o caixa aberto e preserva a programação das 19h.
            </p>
            <button type="button" className="btn-secondary inline-flex items-center gap-2 disabled:opacity-50"
              disabled={testing || saving || Boolean(testBlocked)} onClick={sendTest}>
              <MessageCircle size={16} aria-hidden="true" />
              {testing ? 'Enviando teste…' : 'Testar envio pelo WhatsApp'}
            </button>
            <p role="status" className="text-xs font-medium text-gray-700">{testBlocked || testNotice}</p>
          </div>
        )}
      </div>
    </section>
  );
}
