import React, { useEffect, useRef, useState } from 'react';
import { LAB, PLANOS, TYPES, dbWhy, fdate, ok2 } from '../constants';
import {
  acceptMembership,
  countRoomSeats,
  deleteRoomInvite,
  deleteRoomModel,
  getRoomCode,
  listRoomInvites,
  listRoomMemberships,
  regenerateRoomCode,
  removeMembership,
  saveRoomInvite,
  saveRoomModel,
  seedRoomDefaultModel,
  updateMembership,
} from '../firebase';
import {
  CurrentUser,
  EditableModel,
  ImportCandidate,
  LicenseDoc,
  MachineModel,
  Membership,
  ParamDef,
  ParamType,
  RoomInvite,
  RouteKey,
  UserRole,
} from '../types';
import { exportModelsToJson, parseImportedModelsFile } from '../utils/modelTransfer';
import { LicenseBanner } from './LicenseBanner';
import { ExportModelsModal, ImportModelsModal } from './ModelImportExportModal';

export const AdminSubTabs: React.FC<{
  active: 'm' | 't' | 's';
  pendingCount?: number;
  onNavigate: (r: RouteKey) => void;
}> = ({ active, pendingCount = 0, onNavigate }) => (
  <div className="segtabs">
    <button
      type="button"
      className={active === 'm' ? 'on' : ''}
      onClick={() => onNavigate('admin')}
    >
      Modelos
    </button>
    <button
      type="button"
      className={active === 't' ? 'on' : ''}
      onClick={() => onNavigate('team')}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
    >
      <span>Membros</span>
      {pendingCount > 0 && <span className="pill-count">{pendingCount}</span>}
    </button>
    <button
      type="button"
      className={active === 's' ? 'on' : ''}
      onClick={() => onNavigate('room')}
    >
      Sala
    </button>
  </div>
);

interface ModelsListViewProps {
  roomId: string;
  isLicensed: boolean;
  pendingCount: number;
  models: Record<string, MachineModel>;
  onNavigate: (r: RouteKey) => void;
  onEditModel: (m: EditableModel) => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const ModelsListView: React.FC<ModelsListViewProps> = ({
  roomId,
  isLicensed,
  pendingCount,
  models,
  onNavigate,
  onEditModel,
  onFlash,
}) => {
  const [err, setErr] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [importCandidates, setImportCandidates] = useState<ImportCandidate[] | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const entries = Object.entries(models);

  const handleSeed = async () => {
    setErr('');
    if (!isLicensed) {
      setErr('Licença vencida ou suspensa: a sala está somente leitura.');
      return;
    }
    try {
      await seedRoomDefaultModel(roomId);
      onFlash('Modelo de exemplo criado.');
    } catch (e) {
      setErr(
        `Não foi possível criar o modelo: ${dbWhy(e, { hasLicDoc: true, isWritable: isLicensed })}.`,
      );
    }
  };

  const handlePickImportFile = (file: File | undefined) => {
    if (!file) return;
    setErr('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedModelsFile(String(reader.result || ''), models);
        setImportCandidates(parsed);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Arquivo inválido.');
      }
    };
    reader.onerror = () => {
      setErr('Não foi possível ler o arquivo selecionado.');
    };
    reader.readAsText(file);
  };

  return (
    <>
      <AdminSubTabs active="m" pendingCount={pendingCount} onNavigate={onNavigate} />
      {err && <div className="warn">{err}</div>}

      {!entries.length && (
        <button type="button" className="card" onClick={handleSeed}>
          <b>Criar modelo de exemplo (CC3348 Titanium)</b>
          <span className="mu">Criar</span>
        </button>
      )}

      <div className="btns">
        <button
          type="button"
          className="btn pri"
          onClick={() =>
            onEditModel({
              id: '',
              name: '',
              title: '',
              fab: '',
              params: [],
              logo: '',
              lw: 0,
              lh: 0,
            })
          }
        >
          Novo modelo
        </button>

        {entries.length > 0 && (
          <button type="button" className="btn" onClick={() => setShowExportModal(true)}>
            Exportar modelos
          </button>
        )}

        <label className="btn up">
          Importar modelos
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              handlePickImportFile(e.target.files?.[0]);
              if (importInputRef.current) importInputRef.current.value = '';
            }}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0,
              width: '100%',
              height: '100%',
              cursor: 'pointer',
            }}
          />
        </label>
      </div>

      <div className="desk-cards-grid">
        {entries.map(([id, m]) => (
          <div key={id} className="card" style={{ margin: 0 }}>
            <button
              type="button"
              style={{
                flex: 1,
                border: 0,
                background: 'none',
                color: 'inherit',
                font: 'inherit',
                textAlign: 'left',
                padding: 0,
                minWidth: 0,
              }}
              onClick={() => {
                const copy = JSON.parse(JSON.stringify(m)) as MachineModel;
                onEditModel({ ...copy, id });
              }}
            >
              <b>{m.name}</b>
              <div className="mu">
                {m.fab ? `${m.fab} · ` : ''}
                {(m.params || []).length} itens
              </div>
            </button>

            <div className="btns" style={{ margin: 0 }}>
              <button
                type="button"
                className="btn"
                title={`Exportar ${m.name}`}
                onClick={() => {
                  exportModelsToJson([m]);
                  onFlash(`Modelo "${m.name}" exportado em JSON.`);
                }}
              >
                Exportar
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const copy = JSON.parse(JSON.stringify(m)) as MachineModel;
                  onEditModel({ ...copy, id });
                }}
              >
                Editar
              </button>
            </div>
          </div>
        ))}
      </div>

      {showExportModal && (
        <ExportModelsModal
          models={models}
          onClose={() => setShowExportModal(false)}
          onFlash={onFlash}
        />
      )}

      {importCandidates && (
        <ImportModelsModal
          roomId={roomId}
          isLicensed={isLicensed}
          existingModels={models}
          initialCandidates={importCandidates}
          onClose={() => setImportCandidates(null)}
          onFlash={onFlash}
        />
      )}
    </>
  );
};

interface ModelEditViewProps {
  roomId: string;
  isLicensed: boolean;
  initialModel: EditableModel;
  onDone: (flashText?: string) => void;
}

export const ModelEditView: React.FC<ModelEditViewProps> = ({
  roomId,
  isLicensed,
  initialModel,
  onDone,
}) => {
  const [model, setModel] = useState<EditableModel>(initialModel);
  const [warnMsg, setWarnMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  const sections = [...new Set(model.params.map((p) => p.sec).filter(Boolean))];

  const handleLogoUpload = (f: File | undefined) => {
    if (!f) return;
    setWarnMsg('');
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 360 / im.width, 144 / im.height);
        const w = Math.round(im.width * k);
        const hh = Math.round(im.height * k);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = hh;
        c.getContext('2d')?.drawImage(im, 0, 0, w, hh);
        const u = c.toDataURL('image/png');
        if (u.length > 600000) {
          setWarnMsg('Logo pesada demais. Use um PNG mais simples ou menor.');
          window.scrollTo(0, 0);
          return;
        }
        setModel((prev) => ({ ...prev, logo: u, lw: w, lh: hh }));
      };
      im.onerror = () => {
        setWarnMsg('Arquivo de imagem inválido.');
        window.scrollTo(0, 0);
      };
      im.src = String(r.result || '');
    };
    r.readAsDataURL(f);
  };

  const updateParam = (index: number, patch: Partial<ParamDef>) => {
    setModel((prev) => {
      const nextParams = prev.params.map((p, i) => (i === index ? { ...p, ...patch } : p));
      return { ...prev, params: nextParams };
    });
  };

  const moveParam = (index: number, delta: number) => {
    setModel((prev) => {
      const j = index + delta;
      if (j < 0 || j >= prev.params.length) return prev;
      const nextParams = [...prev.params];
      [nextParams[index], nextParams[j]] = [nextParams[j], nextParams[index]];
      return { ...prev, params: nextParams };
    });
  };

  const removeParam = (index: number) => {
    setModel((prev) => ({
      ...prev,
      params: prev.params.filter((_, i) => i !== index),
    }));
  };

  const addParam = () => {
    const last = model.params[model.params.length - 1];
    const nextParam: ParamDef = {
      id: 'p' + Date.now().toString(36) + model.params.length,
      label: '',
      type: 'ok',
      sec: last ? last.sec : '',
      q: 0,
      out: false,
      def: '',
    };
    setModel((prev) => ({ ...prev, params: [...prev.params, nextParam] }));
    setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 20);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!isLicensed) {
      setWarnMsg('Licença vencida ou suspensa: a sala está somente leitura.');
      window.scrollTo(0, 0);
      return;
    }
    if (!model.name.trim()) {
      setWarnMsg('Dê um nome ao modelo.');
      window.scrollTo(0, 0);
      return;
    }
    if (model.params.some((p) => !p.label.trim())) {
      setWarnMsg('Todo parâmetro precisa de um nome.');
      window.scrollTo(0, 0);
      return;
    }
    setWarnMsg('');
    setSaving(true);
    const id =
      model.id ||
      `${model.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const data: MachineModel = {
      name: model.name.trim(),
      title: model.title.trim() || model.name.trim(),
      fab: model.fab,
      params: model.params.map((p) => ({
        id: p.id,
        label: p.label.trim(),
        type: p.type,
        sec: (p.sec || 'Geral').trim() || 'Geral',
        q: p.q || 0,
        out: !!p.out,
        def: p.def || '',
      })),
      logo: model.logo || '',
      lw: model.lw || 0,
      lh: model.lh || 0,
    };

    try {
      await saveRoomModel(roomId, id, data);
      onDone('Modelo salvo.');
    } catch (e) {
      setWarnMsg(
        `Não foi possível salvar o modelo: ${dbWhy(e, { hasLicDoc: true, isWritable: isLicensed })}.`,
      );
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!model.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteRoomModel(roomId, model.id);
      onDone('Modelo excluído.');
    } catch (e) {
      setWarnMsg(
        `Não foi possível excluir o modelo: ${dbWhy(e, { hasLicDoc: true, isWritable: isLicensed })}.`,
      );
      window.scrollTo(0, 0);
    }
  };

  return (
    <>
      <datalist id="secs">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {warnMsg && <div className="warn">{warnMsg}</div>}
      <button type="button" className="link" style={{ paddingLeft: 0 }} onClick={() => onDone()}>
        ‹ Voltar para modelos
      </button>
      <h3>{model.id ? 'Editar modelo' : 'Novo modelo'}</h3>

      <section>
        <div className="grid">
          <div className="fld w">
            <label>Nome do modelo</label>
            <input
              value={model.name}
              onChange={(e) => setModel((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div className="fld w">
            <label>Título impresso no PDF</label>
            <input
              value={model.title}
              onChange={(e) => setModel((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="fld w">
            <label>Fabricante padrão</label>
            <input
              value={model.fab}
              onChange={(e) => setModel((prev) => ({ ...prev, fab: e.target.value }))}
            />
          </div>
        </div>
      </section>

      <section>
        <div className="sh">
          <h2>Logo do relatório</h2>
          {model.logo ? (
            <button
              type="button"
              className="link"
              onClick={() => setModel((prev) => ({ ...prev, logo: '', lw: 0, lh: 0 }))}
            >
              Remover
            </button>
          ) : null}
        </div>
        {model.logo ? (
          <img
            src={model.logo}
            alt="Logo do relatório"
            style={{ maxWidth: '100%', maxHeight: 80, display: 'block', margin: '6px 0' }}
          />
        ) : (
          <p className="mu">
            Opcional. Aparece no canto do relatório deste modelo. A marca CheckFlow sempre fica no
            rodapé.
          </p>
        )}
        <div className="btns">
          <label className="btn up">
            {model.logo ? 'Trocar imagem' : 'Enviar imagem PNG'}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleLogoUpload(e.target.files?.[0])}
              style={{
                position: 'absolute',
                inset: 0,
                opacity: 0,
                width: '100%',
                height: '100%',
                cursor: 'pointer',
              }}
            />
          </label>
        </div>
      </section>

      {model.params.map((p, i) => (
        <section key={p.id}>
          <div className="grid">
            <div className="fld w">
              <label>Nome do parâmetro</label>
              <input
                value={p.label}
                onChange={(e) => updateParam(i, { label: e.target.value })}
              />
            </div>

            <div className="fld">
              <label>Tipo</label>
              <select
                value={p.type}
                onChange={(e) => {
                  const nextType = e.target.value as ParamType;
                  updateParam(i, {
                    type: nextType,
                    def: '',
                    q: ok2(nextType) ? p.q : 0,
                  });
                }}
              >
                {TYPES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div className="fld">
              <label>Seção</label>
              <input
                list="secs"
                value={p.sec || ''}
                onChange={(e) => updateParam(i, { sec: e.target.value })}
              />
            </div>

            {ok2(p.type) ? (
              <>
                <div className="fld">
                  <label>Quantidade (0 = não mostrar)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={p.q || 0}
                    onChange={(e) => updateParam(i, { q: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="fld">
                  <label>Já marcado ao iniciar</label>
                  <select
                    value={p.def || ''}
                    onChange={(e) => updateParam(i, { def: e.target.value })}
                  >
                    <option value="">Deixar em branco</option>
                    <option value="ok">{LAB[p.type][0]}</option>
                    <option value="no">Não</option>
                  </select>
                </div>
              </>
            ) : (
              <div className="fld w">
                <label>Pré-preenchido (opcional)</label>
                <input
                  type={p.type === 'num' ? 'number' : 'text'}
                  inputMode={p.type === 'num' ? 'decimal' : undefined}
                  value={p.def || ''}
                  onChange={(e) => updateParam(i, { def: e.target.value })}
                />
              </div>
            )}

            <label className="chk">
              <input
                type="checkbox"
                checked={!!p.out}
                onChange={(e) => updateParam(i, { out: e.target.checked })}
              />
              Aparece no checklist de saída
            </label>
          </div>

          <div className="btns">
            <button type="button" className="btn" onClick={() => moveParam(i, -1)}>
              Subir
            </button>
            <button type="button" className="btn" onClick={() => moveParam(i, 1)}>
              Descer
            </button>
            <button type="button" className="btn dng" onClick={() => removeParam(i)}>
              Remover
            </button>
          </div>
        </section>
      ))}

      <div className="btns">
        <button type="button" className="btn" onClick={addParam}>
          Adicionar parâmetro
        </button>
      </div>

      <div className="btns">
        <button type="button" className="btn pri" disabled={saving} onClick={handleSave}>
          Salvar modelo
        </button>
        {model.id ? (
          <button type="button" className="btn dng" onClick={handleDelete}>
            {confirmDelete ? 'Toque de novo para excluir' : 'Excluir modelo'}
          </button>
        ) : null}
      </div>
    </>
  );
};

interface TeamViewProps {
  me: CurrentUser;
  activeMembership: Membership;
  license: LicenseDoc | null;
  isLicensed: boolean;
  pendingCount: number;
  onRefreshLicense: () => Promise<void>;
  onNavigate: (r: RouteKey) => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  me,
  activeMembership,
  license,
  isLicensed,
  pendingCount,
  onRefreshLicense,
  onNavigate,
  onFlash,
}) => {
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('tech');
  const [members, setMembers] = useState<Membership[]>([]);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [usedSeats, setUsedSeats] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const rid = activeMembership.rid;

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await onRefreshLicense();
        const [memberList, inviteList, seatsCount] = await Promise.all([
          listRoomMemberships(rid),
          listRoomInvites(rid),
          countRoomSeats(rid),
        ]);
        if (!active) return;
        memberList.sort(
          (a, b) =>
            (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) ||
            (a.name || '').localeCompare(b.name || ''),
        );
        inviteList.sort((a, b) => a.email.localeCompare(b.email));
        setMembers(memberList);
        setInvites(inviteList);
        setUsedSeats(seatsCount);
      } catch (e) {
        if (active) {
          setErr(
            `Não foi possível carregar os membros: ${dbWhy(e, {
              hasLicDoc: Boolean(license),
              isWritable: isLicensed,
            })}.`,
          );
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [rid, reloadNonce, pendingCount, onRefreshLicense, license, isLicensed]);

  const handleAddInvite = async () => {
    const e = newEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) {
      setErr('E-mail inválido.');
      window.scrollTo(0, 0);
      return;
    }
    if (!isLicensed) {
      setErr('Licença vencida ou suspensa: a sala está somente leitura.');
      window.scrollTo(0, 0);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await saveRoomInvite(rid, e, newRole);
      setNewEmail('');
      onFlash('E-mail vinculado.');
      setReloadNonce((n) => n + 1);
    } catch (error) {
      setErr(
        `Não foi possível salvar: ${dbWhy(error, {
          hasLicDoc: Boolean(license),
          isWritable: isLicensed,
        })}.`,
      );
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (m: Membership) => {
    if (!isLicensed) {
      setErr('Licença vencida ou suspensa: não é possível aceitar membros.');
      window.scrollTo(0, 0);
      return;
    }
    const maxSeats = license?.maxSeats || 1;
    setBusy(true);
    setErr('');
    try {
      await acceptMembership(rid, m, maxSeats);
      onFlash(`${m.name || m.email} aceito na sala.`);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code === 'x-full') {
        setErr(
          `Limite de acessos do contrato atingido (${maxSeats}). Remova alguém ou peça aumento ao fornecedor.`,
        );
      } else {
        setErr(
          `Não foi possível aceitar: ${dbWhy(e, {
            hasLicDoc: Boolean(license),
            isWritable: isLicensed,
          })}.`,
        );
      }
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (
    m: Membership,
    patch: Partial<Pick<Membership, 'role' | 'status'>>,
  ) => {
    setBusy(true);
    setErr('');
    try {
      await updateMembership(m.id, patch);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(
        `Não foi possível alterar: ${dbWhy(e, {
          hasLicDoc: Boolean(license),
          isWritable: isLicensed,
        })}.`,
      );
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (m: Membership) => {
    if (confirmRemoveId !== m.id) {
      setConfirmRemoveId(m.id);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await removeMembership(rid, m);
      setConfirmRemoveId(null);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(
        `Não foi possível remover: ${dbWhy(e, {
          hasLicDoc: Boolean(license),
          isWritable: isLicensed,
        })}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveInvite = async (email: string) => {
    const token = `inv_${email}`;
    if (confirmRemoveId !== token) {
      setConfirmRemoveId(token);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await deleteRoomInvite(rid, email);
      setConfirmRemoveId(null);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(
        `Não foi possível remover: ${dbWhy(e, {
          hasLicDoc: Boolean(license),
          isWritable: isLicensed,
        })}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const memberEmails = new Set(members.map((m) => m.email.toLowerCase()));
  const unjoinedInvites = invites.filter((i) => !memberEmails.has(i.email.toLowerCase()));

  return (
    <>
      <AdminSubTabs active="t" pendingCount={pendingCount} onNavigate={onNavigate} />
      <h3>Membros</h3>
      <LicenseBanner license={license} usedSeats={usedSeats} />
      {err && <div className="warn">{err}</div>}

      <section>
        <div className="sh">
          <h2>Vincular e-mail</h2>
        </div>
        <p className="mu" style={{ margin: '0 0 6px' }}>
          Quem tem o e-mail vinculado entra direto ao digitar o código da sala. Os demais ficam
          aguardando sua aprovação.
        </p>
        <div className="grid">
          <div className="fld">
            <label>E-mail do técnico</label>
            <input
              type="email"
              placeholder="email@empresa.com"
              inputMode="email"
              autoCapitalize="none"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <div className="fld">
            <label>Função</label>
            <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
              <option value="tech">Técnico</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
        </div>
        <div className="btns">
          <button
            type="button"
            className="btn pri"
            disabled={busy}
            onClick={handleAddInvite}
          >
            Vincular
          </button>
        </div>
      </section>

      <div className="sh">
        <h2 style={{ fontSize: 18, color: 'var(--ink)' }}>Na sala ({members.length})</h2>
      </div>

      <div className="desk-cards-grid">
        {members.map((m) => {
          const isSelf = m.uid === me.id;
          const badgeCls = m.status === 'active' ? 'ok' : 'wn';
          const statusLabel =
            m.status === 'active'
              ? 'Ativo'
              : m.status === 'pending'
                ? 'Pendente'
                : 'Recusado';
          return (
            <div
              key={m.id}
              className="card"
              style={{
                flexWrap: 'wrap',
                margin: 0,
                border: m.status === 'pending' ? '1px solid var(--gd)' : undefined,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <b>{m.name || m.email}</b>
                <div className="mu">
                  {m.email}
                  {isSelf ? ' (você)' : ''} ·{' '}
                  {m.role === 'admin' ? 'administrador' : 'técnico'}
                  {m.seat ? ` · assento ${m.seat}` : ''}
                </div>
              </div>
              <span className={`badge ${badgeCls}`}>{statusLabel}</span>
              <div className="btns" style={{ width: '100%', marginBottom: 0 }}>
                {m.status !== 'active' && (
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy}
                    onClick={() => void handleAccept(m)}
                  >
                    Aceitar
                  </button>
                )}
                {m.status === 'pending' && (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void handleUpdate(m, { status: 'refused' })}
                  >
                    Recusar
                  </button>
                )}
                {m.status === 'active' && !isSelf && (
                  <select
                    className="btn"
                    disabled={busy}
                    value={m.role}
                    onChange={(e) =>
                      void handleUpdate(m, { role: e.target.value as UserRole })
                    }
                  >
                    <option value="tech">Técnico</option>
                    <option value="admin">Administrador</option>
                  </select>
                )}
                {!isSelf && (
                  <button
                    type="button"
                    className="btn dng"
                    disabled={busy}
                    onClick={() => void handleRemoveMember(m)}
                  >
                    {confirmRemoveId === m.id ? 'Confirmar' : 'Remover'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {unjoinedInvites.length > 0 && (
        <>
          <div className="sh" style={{ marginTop: 14 }}>
            <h2 style={{ fontSize: 18, color: 'var(--ink)' }}>
              E-mails vinculados (ainda não entraram)
            </h2>
          </div>
          <div className="desk-cards-grid">
            {unjoinedInvites.map((inv) => {
              const token = `inv_${inv.email}`;
              return (
                <div key={inv.email} className="card" style={{ margin: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <b>{inv.email}</b>
                    <div className="mu">
                      {inv.role === 'admin' ? 'administrador' : 'técnico'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn dng"
                    disabled={busy}
                    onClick={() => void handleRemoveInvite(inv.email)}
                  >
                    {confirmRemoveId === token ? 'Confirmar' : 'Remover'}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
};

interface RoomViewProps {
  activeMembership: Membership;
  license: LicenseDoc | null;
  isLicensed: boolean;
  pendingCount: number;
  onRefreshLicense: () => Promise<void>;
  onNavigate: (r: RouteKey) => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const RoomView: React.FC<RoomViewProps> = ({
  activeMembership,
  license,
  isLicensed,
  pendingCount,
  onRefreshLicense,
  onNavigate,
  onFlash,
}) => {
  const [usedSeats, setUsedSeats] = useState<number | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const rid = activeMembership.rid;

  useEffect(() => {
    let active = true;
    const load = async () => {
      await onRefreshLicense();
      const [seats, code] = await Promise.all([countRoomSeats(rid), getRoomCode(rid)]);
      if (!active) return;
      setUsedSeats(seats);
      setRoomCode(code);
    };
    void load();
    return () => {
      active = false;
    };
  }, [rid, onRefreshLicense]);

  const handleRegenerate = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const nextCode = await regenerateRoomCode(rid, activeMembership.roomName, roomCode);
      setRoomCode(nextCode);
      onFlash('Novo código gerado.');
    } catch (e) {
      setErr(
        `Não foi possível gerar: ${dbWhy(e, {
          hasLicDoc: Boolean(license),
          isWritable: isLicensed,
        })}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminSubTabs active="s" pendingCount={pendingCount} onNavigate={onNavigate} />
      <h3>Sala</h3>
      <LicenseBanner license={license} usedSeats={usedSeats} />
      {err && <div className="warn">{err}</div>}

      <div className="desk-two-col">
        {license && (
          <section style={{ margin: 0 }}>
            <div className="sh">
              <h2>Contrato</h2>
            </div>
            <p className="mu" style={{ margin: '0 0 6px' }}>
              {PLANOS[license.plano] || license.plano} · vence: {fdate(license.expiraEm)}
            </p>
            <p className="mu" style={{ margin: 0 }}>
              Acessos: {usedSeats == null ? '?' : usedSeats} de {license.maxSeats}
              {license.maxReportsMonth != null
                ? ` · Relatórios por mês: até ${license.maxReportsMonth}`
                : ''}
            </p>
          </section>
        )}

        <section style={{ margin: 0 }}>
          <div className="sh">
            <h2>{activeMembership.roomName}</h2>
          </div>
          <p className="mu" style={{ margin: 0 }}>
            Código para os técnicos entrarem na sala (só administradores veem):
          </p>
          <div
            style={{
              fontSize: 42,
              fontWeight: 800,
              letterSpacing: '0.25em',
              textAlign: 'center',
              color: 'var(--gd)',
              padding: '14px 0',
            }}
          >
            {roomCode || '------'}
          </div>
          <div className="btns" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className="btn"
              disabled={!roomCode}
              onClick={() => {
                void navigator.clipboard.writeText(roomCode).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? 'Copiado' : 'Copiar código'}
            </button>
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={handleRegenerate}
            >
              Gerar novo código
            </button>
          </div>
        </section>
      </div>

      <p className="mu" style={{ marginTop: 12 }}>
        Quem digitar o código fica aguardando sua aprovação em Membros (exceto e-mails já
        vinculados, que entram direto). Ao gerar um novo código, o antigo deixa de funcionar.
      </p>
    </>
  );
};
