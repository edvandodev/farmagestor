import { useEffect, useRef, useState } from 'react';
import { closingTemplateParameters, dueClosingDay } from '../lib/dailyClosing';
import type { useSystem } from './useSystem';

export type WhatsAppConfig = { recipient?: string; phoneId: string; version: string; template: string };
type Attempt = { status: 'accepted' | 'failed' | 'uncertain'; at: string; code?: number };
type AutomationStatus = { enabledAt: string; config: WhatsAppConfig | null; attempts: Record<string, Attempt> };
type Configuration = { enabled: boolean; config?: WhatsAppConfig & { token: string }; removeWhatsApp?: boolean };
export type DailyWhatsApp = {
  status: (uid: string) => Promise<AutomationStatus>;
  configure: (uid: string, input: Configuration) => Promise<AutomationStatus | null>;
  test: (uid: string, recipient: string) => Promise<Attempt | null>;
  send: (uid: string, input: { day: string; recipient: string; parameters: string[] }) => Promise<Attempt | null>;
};

export function useDailyClosing(system: ReturnType<typeof useSystem>) {
  const desktop = window.farmagestorDesktop?.dailyWhatsApp;
  const latest = useRef(system);
  latest.current = system;
  const [status, setStatus] = useState<AutomationStatus | null>(null);
  const [error, setError] = useState('');
  const { accountUid, localStore } = system;
  const configRef = useRef<AutomationStatus | null>(null);

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        if (!configRef.current) {
          const saved = await desktop.status(accountUid);
          if (!active) return;
          if (localStore.get('desktop_daily_closing_enabled_at', '') !== saved.enabledAt) {
            localStore.set('desktop_daily_closing_enabled_at', saved.enabledAt, '');
          }
          configRef.current = saved;
          setStatus(saved);
        }
        const config = configRef.current;
        const day = config.enabledAt && dueClosingDay(new Date(), config.enabledAt);
        if (!day) return;
        const current = latest.current;
        const savedClosing = current.dailyClosings.find(item => item.id === day);
        // With an empty profile, load financial data before producing the first report.
        if (!savedClosing && !current.dailySync.ready && !current.sales.length && !current.movements.length && !current.payables.length) return;
        const closing = savedClosing ?? current.recordDailyClosing(day);
        const recipient = current.whatsAppRecipient ?? config.config?.recipient;
        if (!config.config || !recipient || !navigator.onLine ||
          (current.persistence.mode === 'firebase' && (!current.recipientSync.confirmedAt || current.recipientSync.hasPending))) return;
        const previous = config.attempts[day];
        if (previous && (previous.status !== 'failed' || Date.now() - Date.parse(previous.at) < 15 * 60_000)) return;
        const attempt = await desktop.send(accountUid, { day, recipient, parameters: closingTemplateParameters(closing) });
        if (!active || !attempt || configRef.current !== config) return;
        const next = { ...config, attempts: { ...config.attempts, [day]: attempt } };
        configRef.current = next;
        setStatus(next);
        setError('');
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : 'Erro no fechamento automático.');
      } finally {
        running = false;
      }
    };
    void run();
    const timer = window.setInterval(() => { void run(); }, 5_000);
    window.addEventListener('online', run);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('online', run);
    };
  }, [desktop, accountUid, localStore]);

  const configure = async (input: Configuration) => {
    if (!desktop) throw new Error('Configure no aplicativo Windows do caixa.');
    const next = await desktop.configure(accountUid, input);
    if (!next) throw new Error('Aguarde a tentativa de envio terminar e salve novamente.');
    configRef.current = next;
    setStatus(next);
    localStore.set('desktop_daily_closing_enabled_at', next.enabledAt, '');
    setError('');
  };

  const testWhatsApp = async (recipient: string) => {
    if (!desktop?.test) throw new Error('Atualize o aplicativo Windows do caixa.');
    if (!navigator.onLine) throw new Error('Sem conexão. Confira a internet e tente novamente.');
    if (system.persistence.mode === 'firebase' && (!system.recipientSync.confirmedAt || system.recipientSync.hasPending)) {
      throw new Error('Aguarde a sincronização do destinatário antes do teste.');
    }
    if (!recipient || recipient !== (system.whatsAppRecipient ?? status?.config?.recipient)) {
      throw new Error('Confira e salve o número de destino antes de testar.');
    }
    const result = await desktop.test(accountUid, recipient);
    if (!result) throw new Error('Já existe um teste em andamento.');
    return result;
  };

  return { available: Boolean(desktop), status, error, configure, testWhatsApp };
}
