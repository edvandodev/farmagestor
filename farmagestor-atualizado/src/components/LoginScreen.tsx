import React, { useState } from 'react';
import { Database, HardDrive, LockKeyhole, ShieldCheck } from 'lucide-react';
import AppLogo from './AppLogo';

interface LoginScreenProps {
  settings: any;
  persistence: any;
  onLogin: () => void;
}

export default function LoginScreen({ settings, persistence, onLogin }: LoginScreenProps) {
  const pharmacyName = settings?.pharmacyName || 'FarmaGestor';
  const requireAccessPin = settings?.requireAccessPin !== false;
  const expectedPin = String(settings?.accessPin || '1234');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!requireAccessPin || pin === expectedPin) {
      sessionStorage.setItem('farmagestor_unlocked', 'true');
      setError('');
      onLogin();
      return;
    }

    setError('PIN incorreto. Confira a senha de acesso local.');
    setPin('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 via-white to-gray-100 flex items-center justify-center p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-stretch">
        <div className="hidden lg:flex rounded-[2rem] bg-brand-700 text-white p-10 overflow-hidden relative shadow-2xl shadow-brand-200 min-h-[560px]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.25),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.12),transparent_30%)]" />
          <div className="relative z-10 flex flex-col justify-between w-full">
            <div className="space-y-6">
              <AppLogo size="lg" className="shadow-black/20" />
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-[0.35em] text-brand-100">FarmaGestor Desktop</p>
                <h1 className="text-5xl font-black tracking-tight leading-tight">
                  {pharmacyName}
                </h1>
                <p className="text-brand-50/90 text-sm leading-relaxed max-w-md">
                  Acesso local para uso em um único computador, preparado para sincronizar com Firebase quando o banco estiver configurado.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-white/10 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
                <ShieldCheck size={22} className="mb-3" />
                <p className="font-black uppercase tracking-widest">Acesso simples</p>
                <p className="text-brand-50/80 mt-1">Sem cadastro de usuários.</p>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
                {persistence?.mode === 'firebase' ? <Database size={22} className="mb-3" /> : <HardDrive size={22} className="mb-3" />}
                <p className="font-black uppercase tracking-widest">{persistence?.mode === 'firebase' ? 'Firebase' : 'Modo local'}</p>
                <p className="text-brand-50/80 mt-1">{persistence?.mode === 'firebase' ? 'Dados sincronizados.' : 'Dados neste PC.'}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-[2rem] border border-gray-100 shadow-2xl shadow-gray-200/70 p-8 md:p-10 flex flex-col justify-center">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <AppLogo size="sm" />
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-brand-600">FarmaGestor</p>
              <h1 className="text-xl font-black text-gray-900">{pharmacyName}</h1>
            </div>
          </div>

          <div className="space-y-2 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center mb-4">
              <LockKeyhole size={24} />
            </div>
            <h2 className="text-3xl font-black text-gray-900 tracking-tight">Entrar no sistema</h2>
            <p className="text-sm text-gray-500">
              Digite o PIN local para liberar o uso do programa neste computador.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {requireAccessPin ? (
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">PIN de acesso</label>
                <input
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  className="input-field text-center text-2xl font-black tracking-[0.5em] py-4"
                  placeholder="••••"
                  value={pin}
                  onChange={(event) => setPin(event.target.value)}
                />
                {expectedPin === '1234' && (
                  <p className="text-[10px] text-gray-400">
                    PIN padrão: <strong>1234</strong>. Você pode alterar em Configurações &gt; Acesso local.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-green-50 border border-green-100 p-4 text-sm text-green-700 font-semibold">
                A senha local está desativada. Clique em entrar para abrir o sistema.
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm font-bold text-red-600">
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary w-full py-4 text-base font-black uppercase tracking-widest">
              Entrar
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-gray-100 flex items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-black text-gray-700 uppercase tracking-widest">Banco de dados</p>
              <p className="text-gray-400 mt-1">
                {persistence?.mode === 'firebase'
                  ? `Firebase / Loja ${persistence.firebaseStoreId}`
                  : 'Modo local até configurar Firebase'}
              </p>
            </div>
            <span className={persistence?.mode === 'firebase' ? 'badge badge-success' : 'badge bg-gray-100 text-gray-600'}>
              {persistence?.mode === 'firebase' ? 'Online' : 'Local'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
