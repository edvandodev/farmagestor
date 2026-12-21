import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { versionLabel } from '../lib/version';

export default function UpdateSettings({ pending }: { pending: boolean }) {
  const api = window.farmagestorDesktop?.updates;
  const [state, setState] = useState<DesktopUpdate>({ phase: 'disabled' });
  const [busy, setBusy] = useState(false);
  const { phase, version, percent } = state;
  const running = ['checking', 'downloading', 'installing'].includes(phase);

  useEffect(() => {
    if (!api || busy) return;
    let active = true;
    const read = () => api.status().then(next => {
      if (active) setState(next);
    }).catch(() => {
      if (active) setState({ phase: 'error' });
    });
    read();
    const timer = running ? window.setInterval(read, 750) : undefined;
    return () => { active = false; window.clearInterval(timer); };
  }, [api, busy, running]);

  const blocked = phase === 'ready' && pending;
  const message = {
    disabled: 'As atualizações estão disponíveis no aplicativo instalado para Windows.',
    idle: 'Consulte as versões publicadas no GitHub.',
    checking: 'Procurando atualizações…',
    available: 'A versão ' + version + ' está disponível.',
    current: 'Você já está usando a versão mais recente.',
    downloading: 'Baixando a versão ' + version + ' · ' + percent + '%',
    ready: blocked ? 'Aguarde a sincronização dos dados antes de reiniciar.' : 'Versão ' + version + ' pronta. Finalize as vendas antes de reiniciar.',
    installing: 'Reiniciando para instalar…',
    error: 'Falha na atualização. Confira a conexão e se há uma versão publicada no GitHub.',
  }[phase];

  async function run() {
    if (!api || blocked || busy || running) return;
    if (phase === 'ready' && !window.confirm('O FarmaGestor será fechado e reaberto. Já salvou seu trabalho e deseja instalar agora?')) return;
    setBusy(true);
    try {
      setState(await api[phase === 'ready' ? 'install' : phase === 'available' ? 'download' : 'check']());
    } catch { setState({ phase: 'error' }); }
    finally { setBusy(false); }
  }

  return (
    <section>
      <div><RefreshCw size={20} className="text-brand-600" /><h3>Atualizações</h3></div>
      <div className="card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-48 space-y-2">
          <p className="text-sm font-bold">FarmaGestor · {versionLabel}</p>
          <p role="status" className={phase === 'error' ? 'text-sm text-red-700' : 'text-sm text-gray-600'}>{message}</p>
          {phase === 'downloading' && <progress aria-label="Download" className="w-full accent-brand-600" max="100" value={percent} />}
        </div>
        {phase !== 'disabled' && <button type="button" className="btn-primary text-sm disabled:opacity-60" disabled={busy || running || blocked} onClick={run}>
          <RefreshCw size={16} className={running ? 'animate-spin' : ''} />
          {phase === 'ready' ? 'Reiniciar e instalar' : phase === 'available' ? 'Baixar atualização' : phase === 'error' ? 'Tentar novamente' : running ? 'Aguarde…' : 'Verificar atualizações'}
        </button>}
      </div>
    </section>
  );
}
