import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Ocorreu um erro inesperado ao comunicar com a plataforma.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          readable = 'Acesso negado ou sessão expirada. Inicia sessão novamente para continuar.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E7E5E0] rounded-xl p-8 text-center">
            <h2 className="font-display text-2xl font-bold text-[#14171F] mb-3">
              Algo interrompeu esta operação
            </h2>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
            >
              Recarregar AngolaMarket
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
