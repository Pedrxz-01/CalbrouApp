import React, { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className="btn pri">
        Instalar aplicativo
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className="btn">
          Instalar no iPhone / iPad
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div
              className="w-full max-w-sm rounded-2xl p-5 shadow-xl"
              style={{ background: 'var(--sf)', border: '1px solid var(--ln)' }}
            >
              <h3 style={{ margin: '0 0 8px' }}>Instalar no iPhone / iPad</h3>
              <p className="mu" style={{ margin: '0 0 14px', lineHeight: 1.5 }}>
                1. Toque no botão <strong style={{ color: 'var(--ink)' }}>Compartilhar</strong> na
                barra do Safari.
                <br />
                2. Role para baixo e toque em{' '}
                <strong style={{ color: 'var(--ink)' }}>Adicionar à Tela de Início</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn pri w-full"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="warn"
      role="status"
      style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: 'var(--no)',
          display: 'inline-block',
          flexShrink: 0,
        }}
      />
      <span>Modo offline — alterações locais aguardam conexão.</span>
    </div>
  );
};
