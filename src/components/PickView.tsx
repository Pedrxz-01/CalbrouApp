import React from 'react';
import { MachineModel, UserProfile } from '../types';

interface PickViewProps {
  isAdmin: boolean;
  isLicensed: boolean;
  profile: UserProfile;
  models: Record<string, MachineModel>;
  onSelectModel: (mid: string) => void;
}

export const PickView: React.FC<PickViewProps> = ({
  isAdmin,
  isLicensed,
  profile,
  models,
  onSelectModel,
}) => {
  const entries = Object.entries(models);

  return (
    <>
      <h3 style={{ fontSize: 26, margin: '10px 0' }}>Qual máquina?</h3>
      {!isLicensed && (
        <div className="warn">
          Licença vencida ou suspensa: a sala está somente leitura. Renove com o fornecedor para
          iniciar novas revisões.
        </div>
      )}
      {!entries.length && (
        <p className="mu">
          {isAdmin
            ? 'Nenhum modelo cadastrado. Abra Admin > Modelos para criar o primeiro.'
            : 'Nenhum modelo disponível. Peça ao administrador para cadastrar.'}
        </p>
      )}
      <div className="desk-cards-grid">
        {entries.map(([id, m]) => (
          <button
            key={id}
            type="button"
            className="card"
            style={{ margin: 0 }}
            onClick={() => onSelectModel(id)}
          >
            <div>
              <b style={{ fontSize: 18 }}>{m.name}</b>
              <div className="mu">
                {m.fab ? `${m.fab} · ` : ''}
                {(m.params || []).length} itens
              </div>
            </div>
            <span className="mu" style={{ fontSize: 24 }}>
              ›
            </span>
          </button>
        ))}
      </div>
      {!profile.sig && (
        <div className="warn">Cadastre sua assinatura na aba Conta para poder gerar PDFs.</div>
      )}
    </>
  );
};
