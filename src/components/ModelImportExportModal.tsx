import React, { useState } from 'react';
import { dbWhy } from '../constants';
import { saveRoomModel } from '../firebase';
import { DuplicateResolution, ImportCandidate, MachineModel } from '../types';
import {
  exportModelsToJson,
  generateModelId,
  resolveKeepBothName,
} from '../utils/modelTransfer';

interface ExportModelsModalProps {
  models: Record<string, MachineModel>;
  onClose: () => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const ExportModelsModal: React.FC<ExportModelsModalProps> = ({
  models,
  onClose,
  onFlash,
}) => {
  const entries = Object.entries(models);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(entries.map(([id]) => id)));

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(entries.map(([id]) => id)) : new Set());
  };

  const handleExport = () => {
    const picked = entries.filter(([id]) => selectedIds.has(id)).map(([, m]) => m);
    if (!picked.length) return;
    exportModelsToJson(picked);
    onFlash(
      picked.length === 1
        ? `Modelo "${picked[0].name}" exportado em JSON.`
        : `${picked.length} modelos exportados em JSON.`,
    );
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Exportar modelos">
      <div className="modal-card">
        <div className="sh" style={{ paddingTop: 0 }}>
          <h2 style={{ fontSize: 18 }}>Exportar modelos (.json)</h2>
          <button type="button" className="link" onClick={onClose}>
            Fechar
          </button>
        </div>
        <p className="mu" style={{ margin: '0 0 10px' }}>
          Escolha os modelos que deseja exportar para reutilizar em outra sala ou empresa.
        </p>

        <div className="btns" style={{ marginTop: 4 }}>
          <button
            type="button"
            className="btn"
            onClick={() => handleSelectAll(selectedIds.size !== entries.length)}
          >
            {selectedIds.size === entries.length ? 'Desmarcar todos' : 'Selecionar todos'}
          </button>
          <span className="mu">
            {selectedIds.size} de {entries.length} selecionados
          </span>
        </div>

        <div className="modal-list">
          {entries.map(([id, m]) => (
            <label key={id} className="modal-row-item">
              <input
                type="checkbox"
                checked={selectedIds.has(id)}
                onChange={() => toggleId(id)}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <b>{m.name}</b>
                <div className="mu">
                  {m.fab ? `${m.fab} · ` : ''}
                  {(m.params || []).length} itens
                </div>
              </div>
            </label>
          ))}
        </div>

        <div className="btns" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn pri"
            disabled={!selectedIds.size}
            onClick={handleExport}
          >
            Exportar selecionados ({selectedIds.size})
          </button>
        </div>
      </div>
    </div>
  );
};

interface ImportModelsModalProps {
  roomId: string;
  isLicensed: boolean;
  existingModels: Record<string, MachineModel>;
  initialCandidates: ImportCandidate[];
  onClose: () => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const ImportModelsModal: React.FC<ImportModelsModalProps> = ({
  roomId,
  isLicensed,
  existingModels,
  initialCandidates,
  onClose,
  onFlash,
}) => {
  const [candidates, setCandidates] = useState<ImportCandidate[]>(initialCandidates);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedCount = candidates.filter((c) => c.selected && c.resolution !== 'ignore').length;
  const duplicateCount = candidates.filter((c) => c.existingId !== null).length;

  const toggleCandidate = (key: string) => {
    setCandidates((prev) =>
      prev.map((c) => (c.key === key ? { ...c, selected: !c.selected } : c)),
    );
  };

  const setResolution = (key: string, resolution: DuplicateResolution) => {
    setCandidates((prev) =>
      prev.map((c) => (c.key === key ? { ...c, resolution } : c)),
    );
  };

  const applyAllDuplicateRule = (rule: DuplicateResolution) => {
    setCandidates((prev) =>
      prev.map((c) => (c.existingId ? { ...c, resolution: rule } : c)),
    );
  };

  const handleImport = async () => {
    if (busy) return;
    if (!isLicensed) {
      setErr('Licença vencida ou suspensa: a sala está somente leitura.');
      return;
    }

    setBusy(true);
    setErr('');
    const usedNames = new Set(
      Object.values(existingModels).map((m) => m.name.trim().toLowerCase()),
    );

    let created = 0;
    let replaced = 0;
    let ignored = 0;

    try {
      for (const item of candidates) {
        if (!item.selected || (item.existingId && item.resolution === 'ignore')) {
          ignored++;
          continue;
        }

        if (item.existingId && item.resolution === 'replace') {
          await saveRoomModel(roomId, item.existingId, item.model);
          replaced++;
        } else {
          const finalName =
            item.existingId && item.resolution === 'keepBoth'
              ? resolveKeepBothName(item.model.name, usedNames)
              : item.model.name;
          usedNames.add(finalName.toLowerCase());

          const modelToSave: MachineModel = {
            ...item.model,
            name: finalName,
            title:
              item.model.title === item.model.name && finalName !== item.model.name
                ? finalName
                : item.model.title,
          };
          const newId = generateModelId(finalName);
          await saveRoomModel(roomId, newId, modelToSave);
          created++;
        }
      }

      const parts: string[] = [];
      if (created) parts.push(`${created} criado(s)`);
      if (replaced) parts.push(`${replaced} substituído(s)`);
      if (ignored) parts.push(`${ignored} ignorado(s)`);
      onFlash(`Importação concluída: ${parts.join(', ') || 'nenhuma alteração'}.`);
      onClose();
    } catch (e) {
      setErr(
        `Erro ao importar modelo: ${dbWhy(e, { hasLicDoc: true, isWritable: isLicensed })}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Importar modelos">
      <div className="modal-card">
        <div className="sh" style={{ paddingTop: 0 }}>
          <h2 style={{ fontSize: 18 }}>Importar modelos (.json)</h2>
          <button type="button" className="link" disabled={busy} onClick={onClose}>
            Fechar
          </button>
        </div>

        <p className="mu" style={{ margin: '0 0 10px' }}>
          Revise os modelos encontrados no arquivo. Modelos com o mesmo nome podem substituir o
          atual, duplicar ou ser ignorados.
        </p>

        {err && <div className="warn">{err}</div>}

        {duplicateCount > 0 && (
          <div className="btns" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn"
              onClick={() => applyAllDuplicateRule('replace')}
            >
              Substituir duplicados
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => applyAllDuplicateRule('keepBoth')}
            >
              Manter ambos
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => applyAllDuplicateRule('ignore')}
            >
              Ignorar duplicados
            </button>
          </div>
        )}

        <div className="modal-list">
          {candidates.map((item) => (
            <div key={item.key} className="modal-import-item">
              <label className="modal-row-item" style={{ padding: 0, border: 0 }}>
                <input
                  type="checkbox"
                  checked={item.selected}
                  onChange={() => toggleCandidate(item.key)}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b>{item.model.name}</b>
                    {item.existingId && <span className="badge wn">Já existe na sala</span>}
                  </div>
                  <div className="mu">
                    {item.model.fab ? `${item.model.fab} · ` : ''}
                    {item.model.params.length} parâmetros
                  </div>
                </div>
              </label>

              {item.existingId && item.selected && (
                <div className="fld" style={{ marginTop: 8 }}>
                  <label>Se já existir na sala:</label>
                  <select
                    value={item.resolution}
                    onChange={(e) => setResolution(item.key, e.target.value as DuplicateResolution)}
                  >
                    <option value="replace">Substituir modelo existente</option>
                    <option value="keepBoth">Manter ambos (criar cópia)</option>
                    <option value="ignore">Ignorar este modelo</option>
                  </select>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="btns" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn pri"
            disabled={busy || !selectedCount}
            onClick={handleImport}
          >
            {busy ? 'Importando...' : `Importar (${selectedCount})`}
          </button>
        </div>
      </div>
    </div>
  );
};
