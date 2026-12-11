import React, { useEffect, useMemo, useState } from 'react';
import { PLANOS, dbWhy, fdate, ymNow } from '../constants';
import {
  countRoomSeats,
  createLicenseKey,
  deleteLicenseKey,
  getMonthlyUsage,
  listAllLicenses,
  listLicenseKeys,
  resetLicenseKey,
  resetLicenseWithUsage,
  updateLicenseDoc,
} from '../firebase';
import { LicenseDoc, LicenseKeyDoc, LicensePlan } from '../types';

interface PlatformViewProps {
  isOwner: boolean;
  embedded?: boolean;
  onBack?: () => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

interface RoomLicenseRow {
  lic: LicenseDoc;
  seats: number;
  usage: number;
  leftDays: number | null;
  isOk: boolean;
}

export const PlatformView: React.FC<PlatformViewProps> = ({
  isOwner,
  embedded = false,
  onBack,
  onFlash,
}) => {
  const [subTab, setSubTab] = useState<'s' | 'k'>('s');
  const [roomFilter, setRoomFilter] = useState<'t' | 'v' | 'x'>('t');
  const [licenses, setLicenses] = useState<LicenseDoc[]>([]);
  const [keys, setKeys] = useState<LicenseKeyDoc[]>([]);
  const [roomRows, setRoomRows] = useState<RoomLicenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Create license key form state
  const [keyPlan, setKeyPlan] = useState<LicensePlan>('periodo');
  const [keySeats, setKeySeats] = useState('5');
  const [keyReports, setKeyReports] = useState('');
  const [keyDays, setKeyDays] = useState('');
  const [keyObs, setKeyObs] = useState('');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [confirmKeyAction, setConfirmKeyAction] = useState<string | null>(null);

  // Per-room inline edit drafts
  const [roomDrafts, setRoomDrafts] = useState<
    Record<string, { seats: string; reports: string; expDate: string }>
  >({});
  const [confirmResetRid, setConfirmResetRid] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setErr('');
      try {
        const [licList, keyList] = await Promise.all([listAllLicenses(), listLicenseKeys()]);
        if (!active) return;
        setLicenses(licList);
        setKeys(keyList);

        const ym = ymNow();
        const extra = await Promise.all(
          licList.map(async (l) => {
            const rid = l.rid || '';
            const [s, u] = await Promise.all([
              countRoomSeats(rid).then((v) => v ?? 0),
              getMonthlyUsage(rid, ym),
            ]);
            const leftDays =
              l.expiraEm == null ? null : Math.ceil((l.expiraEm - Date.now()) / 86400000);
            const isOk = l.status === 'ativa' && (leftDays === null || leftDays > 0);
            return { lic: l, seats: s, usage: u, leftDays, isOk };
          }),
        );
        if (!active) return;
        setRoomRows(extra);

        const nextDrafts: Record<string, { seats: string; reports: string; expDate: string }> = {};
        licList.forEach((l) => {
          if (!l.rid) return;
          nextDrafts[l.rid] = {
            seats: String(l.maxSeats || 1),
            reports: l.maxReportsMonth == null ? '' : String(l.maxReportsMonth),
            expDate: l.expiraEm ? new Date(l.expiraEm).toISOString().slice(0, 10) : '',
          };
        });
        setRoomDrafts(nextDrafts);
      } catch (e) {
        if (active) {
          setErr(
            `Não foi possível carregar: ${dbWhy(e)}. Confira se as regras do Firestore foram publicadas.`,
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isOwner, reloadNonce]);

  const licByRid = useMemo(() => {
    const map: Record<string, LicenseDoc> = {};
    licenses.forEach((l) => {
      if (l.rid) map[l.rid] = l;
    });
    return map;
  }, [licenses]);

  const filteredRooms = useMemo(() => {
    return roomRows
      .filter((r) => {
        if (roomFilter === 't') return true;
        if (roomFilter === 'v') return r.isOk && r.leftDays !== null && r.leftDays <= 30;
        return !r.isOk;
      })
      .sort((a, b) => (a.lic.roomName || '').localeCompare(b.lic.roomName || ''));
  }, [roomRows, roomFilter]);

  if (!isOwner) {
    return <div className="warn">Acesso restrito ao dono da plataforma.</div>;
  }

  const handleGenerateKey = async () => {
    if (busy) return;
    const seats = Number(keySeats);
    if (!(seats >= 1)) {
      setErr('Informe pelo menos 1 acesso.');
      return;
    }
    let dias: number | null = keyDays.trim() ? Number(keyDays) : null;
    if (keyPlan === 'teste' && !dias) dias = 14;
    if (keyPlan === 'periodo' && !dias) {
      setErr('Contrato por período precisa de duração em dias.');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const k = await createLicenseKey({
        plano: keyPlan,
        maxSeats: seats,
        maxReportsMonth: keyReports.trim() ? Number(keyReports) : null,
        dias,
        obs: keyObs,
      });
      setKeyObs('');
      setKeyDays('');
      setKeyReports('');
      onFlash(`Chave criada: ${k}`);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(`Não foi possível salvar: ${dbWhy(e)}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleResetKey = async (k: LicenseKeyDoc) => {
    const token = `reset_${k.id}`;
    if (confirmKeyAction !== token) {
      setConfirmKeyAction(token);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await resetLicenseKey(k.id, k.usadaPorSala);
      setConfirmKeyAction(null);
      onFlash('Chave liberada para nova ativação. A sala anterior foi suspensa.');
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(`Não foi possível resetar: ${dbWhy(e)}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteKey = async (k: LicenseKeyDoc) => {
    const token = `del_${k.id}`;
    if (confirmKeyAction !== token) {
      setConfirmKeyAction(token);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await deleteLicenseKey(k.id);
      setConfirmKeyAction(null);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(`Não foi possível excluir: ${dbWhy(e)}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateRoomLicense = async (
    rid: string,
    patch: Partial<Omit<LicenseDoc, 'rid'>>,
  ) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await updateLicenseDoc(rid, patch);
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(`Não foi possível salvar: ${dbWhy(e)}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoomDraft = (lic: LicenseDoc) => {
    if (!lic.rid) return;
    const d = roomDrafts[lic.rid];
    if (!d) return;
    const seats = Number(d.seats);
    if (!(seats >= 1)) {
      setErr('Informe pelo menos 1 acesso.');
      return;
    }
    void handleUpdateRoomLicense(lic.rid, {
      maxSeats: seats,
      maxReportsMonth: d.reports.trim() ? Number(d.reports) : null,
      expiraEm: d.expDate ? new Date(`${d.expDate}T23:59:59`).getTime() : null,
    });
  };

  const handleResetRoomLicense = async (lic: LicenseDoc) => {
    if (!lic.rid) return;
    if (confirmResetRid !== lic.rid) {
      setConfirmResetRid(lic.rid);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await resetLicenseWithUsage(lic);
      setConfirmResetRid(null);
      onFlash('Licença resetada.');
      setReloadNonce((n) => n + 1);
    } catch (e) {
      setErr(`Não foi possível resetar: ${dbWhy(e)}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={embedded ? '' : 'platform-shell'}>
      {!embedded && onBack && (
        <button type="button" className="link" style={{ paddingLeft: 0 }} onClick={onBack}>
          ‹ Voltar
        </button>
      )}
      {!embedded && <h3 style={{ fontSize: 26, margin: '4px 0' }}>Plataforma</h3>}

      <div className="segtabs">
        <button
          type="button"
          className={subTab === 's' ? 'on' : ''}
          onClick={() => setSubTab('s')}
        >
          Salas ({licenses.length})
        </button>
        <button
          type="button"
          className={subTab === 'k' ? 'on' : ''}
          onClick={() => setSubTab('k')}
        >
          Chaves ({keys.length})
        </button>
      </div>

      {err && <div className="warn">{err}</div>}
      {loading && <p className="mu">Carregando...</p>}

      {!loading && subTab === 'k' && (
        <>
          <section>
            <div className="sh">
              <h2>Nova chave de licença</h2>
            </div>
            <div className="grid">
              <div className="fld w">
                <label>Tipo de contrato</label>
                <select
                  value={keyPlan}
                  onChange={(e) => setKeyPlan(e.target.value as LicensePlan)}
                >
                  {Object.entries(PLANOS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Acessos (pessoas ativas na sala)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={keySeats}
                  onChange={(e) => setKeySeats(e.target.value)}
                />
              </div>
              <div className="fld">
                <label>Limite de relatórios por mês (opcional)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Vazio = sem limite"
                  value={keyReports}
                  onChange={(e) => setKeyReports(e.target.value)}
                />
              </div>
              <div className="fld">
                <label>Duração em dias (vazio = sem vencimento)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Ex: 365"
                  value={keyDays}
                  onChange={(e) => setKeyDays(e.target.value)}
                />
              </div>
              <div className="fld">
                <label>Observação (cliente, contrato)</label>
                <input
                  type="text"
                  placeholder="Ex: Cliente Alpha"
                  value={keyObs}
                  onChange={(e) => setKeyObs(e.target.value)}
                />
              </div>
            </div>
            <div className="btns">
              <button
                type="button"
                className="btn pri"
                disabled={busy}
                onClick={handleGenerateKey}
              >
                Gerar chave
              </button>
            </div>
          </section>

          <div className="desk-cards-grid">
            {[...keys]
              .sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))
              .map((k) => {
                const used = Boolean(k.usadaPorSala);
                return (
                  <div
                    key={k.id}
                    className="card"
                    style={{ flexWrap: 'wrap', margin: 0, alignItems: 'flex-start' }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }}>{k.id}</b>
                      <div className="mu">
                        {(PLANOS[k.plano] || k.plano) +
                          ` · ${k.maxSeats} acessos` +
                          (k.maxReportsMonth != null ? ` · ${k.maxReportsMonth} rel./mês` : '') +
                          ' · ' +
                          (k.dias != null ? `${k.dias} dias` : 'sem vencimento') +
                          (k.obs ? ` · ${k.obs}` : '')}
                      </div>
                      <div className="mu">
                        {used
                          ? `Usada por: ${
                              (k.usadaPorSala && licByRid[k.usadaPorSala]?.roomName) ||
                              k.usadaPorSala
                            }`
                          : 'Disponível'}
                      </div>
                    </div>
                    <span className={`badge ${used ? 'wn' : 'ok'}`}>
                      {used ? 'Usada' : 'Disponível'}
                    </span>
                    <div className="btns" style={{ width: '100%', marginBottom: 0 }}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          void navigator.clipboard.writeText(k.id).then(() => {
                            setCopiedKeyId(k.id);
                            setTimeout(() => setCopiedKeyId(null), 1500);
                          });
                        }}
                      >
                        {copiedKeyId === k.id ? 'Copiado' : 'Copiar'}
                      </button>
                      {used && (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => void handleResetKey(k)}
                        >
                          {confirmKeyAction === `reset_${k.id}` ? 'Confirmar' : 'Resetar'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn dng"
                        disabled={busy}
                        onClick={() => void handleDeleteKey(k)}
                      >
                        {confirmKeyAction === `del_${k.id}` ? 'Confirmar' : 'Excluir'}
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
          {!keys.length && <p className="mu">Nenhuma chave ainda.</p>}
        </>
      )}

      {!loading && subTab === 's' && (
        <>
          <div className="segtabs">
            {(
              [
                ['t', 'Todas'],
                ['v', 'Vencendo em 30 dias'],
                ['x', 'Vencidas'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={roomFilter === k ? 'on' : ''}
                onClick={() => setRoomFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          {!filteredRooms.length && <p className="mu">Nenhuma sala neste filtro.</p>}

          <div className="desk-cards-grid">
            {filteredRooms.map((row) => {
              const l = row.lic;
              const rid = l.rid || '';
              const draft = roomDrafts[rid] || {
                seats: String(l.maxSeats || 1),
                reports: l.maxReportsMonth == null ? '' : String(l.maxReportsMonth),
                expDate: l.expiraEm ? new Date(l.expiraEm).toISOString().slice(0, 10) : '',
              };

              return (
                <section key={rid} style={{ margin: 0 }}>
                  <div className="sh">
                    <h2>{l.roomName || rid}</h2>
                    <span className={`badge ${row.isOk ? 'ok' : 'wn'}`}>
                      {l.status !== 'ativa' ? 'Suspensa' : row.isOk ? 'Ativa' : 'Vencida'}
                    </span>
                  </div>
                  <p className="mu" style={{ margin: '0 0 6px' }}>
                    {PLANOS[l.plano] || l.plano} · vence: {fdate(l.expiraEm)}
                    {row.leftDays !== null && row.leftDays > 0 ? ` (${row.leftDays} dias)` : ''} ·
                    chave {l.key || '-'}
                  </p>
                  <p className="mu" style={{ margin: 0 }}>
                    Acessos: {row.seats}/{l.maxSeats} · Relatórios no mês: {row.usage}
                    {l.maxReportsMonth != null ? `/${l.maxReportsMonth}` : ''}
                    {l.obs ? ` · ${l.obs}` : ''}
                  </p>
                  <div className="grid">
                    <div className="fld">
                      <label>Acessos</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={draft.seats}
                        onChange={(e) =>
                          setRoomDrafts((prev) => ({
                            ...prev,
                            [rid]: { ...draft, seats: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="fld">
                      <label>Relatórios/mês</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="sem limite"
                        value={draft.reports}
                        onChange={(e) =>
                          setRoomDrafts((prev) => ({
                            ...prev,
                            [rid]: { ...draft, reports: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="fld w">
                      <label>Vencimento</label>
                      <input
                        type="date"
                        value={draft.expDate}
                        onChange={(e) =>
                          setRoomDrafts((prev) => ({
                            ...prev,
                            [rid]: { ...draft, expDate: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="btns">
                    <button
                      type="button"
                      className="btn pri"
                      disabled={busy}
                      onClick={() => handleSaveRoomDraft(l)}
                    >
                      Salvar
                    </button>
                    {[30, 90, 365].map((days) => (
                      <button
                        key={days}
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          void handleUpdateRoomLicense(rid, {
                            expiraEm: Math.max(Date.now(), l.expiraEm || 0) + days * 86400000,
                          })
                        }
                      >
                        +{days} {days === 30 ? 'dias' : ''}
                      </button>
                    ))}
                  </div>
                  <div className="btns" style={{ marginBottom: 0 }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        void handleUpdateRoomLicense(rid, {
                          status: l.status === 'ativa' ? 'suspensa' : 'ativa',
                        })
                      }
                    >
                      {l.status === 'ativa' ? 'Suspender' : 'Reativar'}
                    </button>
                    <button
                      type="button"
                      className="btn dng"
                      disabled={busy}
                      onClick={() => void handleResetRoomLicense(l)}
                    >
                      {confirmResetRid === rid ? 'Confirmar' : 'Resetar licença'}
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
