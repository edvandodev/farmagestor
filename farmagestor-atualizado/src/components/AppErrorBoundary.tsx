import { Component, type ReactNode } from 'react';

export default class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  declare readonly props: { children: ReactNode };
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="grid min-h-screen place-items-center p-6">
        <section className="card max-w-md space-y-4 p-6" role="alert">
          <h1 className="text-xl font-bold">O FarmaGestor encontrou um erro</h1>
          <p className="text-sm text-gray-600">Reabra o aplicativo para tentar novamente.</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Reabrir FarmaGestor
          </button>
        </section>
      </main>
    );
  }
}
