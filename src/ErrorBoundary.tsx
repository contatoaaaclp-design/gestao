import { Component, type ReactNode } from "react";
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    console.error("interface_failed");
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="recovery-screen" role="alert">
        <h1>Não foi possível abrir esta tela.</h1>
        <p>
          Tente novamente. Os rascunhos de tarefas desta aba serão recuperados
          ao reabrir o item.
        </p>
        <button
          className="primary"
          onClick={() => this.setState({ failed: false })}
        >
          Tentar novamente
        </button>
        <button className="secondary" onClick={() => location.reload()}>
          Recarregar aplicativo
        </button>
      </main>
    );
  }
}
