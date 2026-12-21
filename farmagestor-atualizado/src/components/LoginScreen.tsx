import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Database, HardDrive, LockKeyhole, ShieldCheck } from 'lucide-react';
import AppLogo from './AppLogo';
import UpdateSettings from './UpdateSettings';
import { auth } from '../lib/firebase';

function getLoginError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'E-mail ou senha incorretos.';
  }
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  if (code === 'auth/network-request-failed') return 'Sem conexão com a internet. Verifique a rede e tente novamente.';
  if (code === 'auth/operation-not-allowed') return 'O provedor E-mail/senha ainda não está ativado no Firebase.';
  return 'Não foi possível entrar. Confira a conexão e tente novamente.';
}

export default function LoginScreen() {
  const pharmacyName = 'FarmaGestor';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth) {
      setError('O Firebase ainda não está configurado neste aplicativo.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (loginError) {
      setError(getLoginError(loginError));
      setPassword('');
    } finally {
      setIsSubmitting(false);
    }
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
                <p className="text-xs font-black uppercase tracking-[0.35em] text-brand-100">Desktop · {versionLabel}</p>
                <h1 className="text-5xl font-black tracking-tight leading-tight">{pharmacyName}</h1>
                <p className="text-brand-50/90 text-sm leading-relaxed max-w-md">
                  Entre com uma conta autorizada da farmácia para acessar os dados sincronizados.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-white/10 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
                <ShieldCheck size={22} className="mb-3" />
                <p className="font-semibold tracking-wide">Acesso controlado</p>
                <p className="text-brand-50/80 mt-1">Contas criadas no Firebase.</p>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl p-4 backdrop-blur-sm">
                {auth ? <Database size={22} className="mb-3" /> : <HardDrive size={22} className="mb-3" />}
                <p className="font-semibold tracking-wide">Base por conta</p>
                <p className="text-brand-50/80 mt-1">Cada login abre sua própria base.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-[2rem] border border-gray-100 shadow-2xl shadow-gray-200/70 p-8 md:p-10 flex flex-col justify-center">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <AppLogo size="sm" />
            <div>
              <p className="text-xs font-semibold tracking-wide text-brand-600">{versionLabel}</p>
              <h1 className="text-xl font-black text-gray-900">{pharmacyName}</h1>
            </div>
          </div>

          <div className="space-y-2 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center mb-4">
              <LockKeyhole size={24} />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 tracking-tight">Entrar no sistema</h2>
            <p className="text-sm text-gray-500">Use o e-mail e a senha da sua conta do FarmaGestor.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="farmagestor-email" className="text-[10px] font-black text-gray-400 uppercase tracking-widest">E-mail</label>
              <input
                id="farmagestor-email"
                autoFocus
                autoComplete="username"
                type="email"
                required
                className="input-field"
                placeholder="voce@farmacia.com.br"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="farmagestor-password" className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Senha</label>
              <input
                id="farmagestor-password"
                autoComplete="current-password"
                type="password"
                required
                className="input-field"
                placeholder="Sua senha"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm font-bold text-red-600">
                {error}
              </div>
            )}

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-4 text-base font-semibold tracking-wide disabled:opacity-60">
              {isSubmitting ? 'Entrando…' : 'Entrar'}
            </button>
            <p className="text-center text-xs text-gray-400">Não há cadastro aberto. Solicite uma conta ao administrador do Firebase.</p>
          </form>

          <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-black text-gray-700 uppercase tracking-widest">Banco de dados</p>
              <p className="text-gray-400 mt-1">
                {auth ? 'Firebase configurado' : 'Configuração do Firebase pendente'}
              </p>
            </div>
          </div>
          {window.farmagestorDesktop?.updates && (
            <details className="settings-page mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-brand-700">Atualizar o FarmaGestor</summary>
              <div className="mt-2"><UpdateSettings pending={false} /></div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
import { versionLabel } from '../lib/version';
