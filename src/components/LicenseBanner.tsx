import React from 'react';
import { fdate } from '../constants';
import { LicenseDoc } from '../types';

interface LicenseBannerProps {
  license: LicenseDoc | null | undefined;
  usedSeats?: number | null;
}

export const LicenseBanner: React.FC<LicenseBannerProps> = ({ license, usedSeats }) => {
  if (!license) {
    return (
      <div className="warn">Esta sala não tem licença ativa. Fale com o fornecedor do app.</div>
    );
  }
  if (license.status !== 'ativa') {
    return (
      <div className="warn">
        Licença suspensa: a sala está somente leitura (você ainda baixa os PDFs antigos).
      </div>
    );
  }
  if (license.expiraEm != null && Date.now() >= license.expiraEm) {
    return (
      <div className="warn">
        Licença vencida em {fdate(license.expiraEm)}: a sala está somente leitura. Renove com o
        fornecedor.
      </div>
    );
  }

  const left =
    license.expiraEm == null ? null : Math.ceil((license.expiraEm - Date.now()) / 86400000);
  const full = usedSeats != null && usedSeats >= license.maxSeats;

  if ((left !== null && left <= 15) || full) {
    const parts: string[] = [];
    if (left !== null && left <= 15) {
      parts.push(
        `Licença vence em ${left} ${left === 1 ? 'dia' : 'dias'} (${fdate(license.expiraEm)}).`,
      );
    }
    if (full) {
      parts.push(`Limite de acessos atingido (${usedSeats}/${license.maxSeats}).`);
    }
    return <div className="warn">{parts.join(' ')}</div>;
  }

  return null;
};
