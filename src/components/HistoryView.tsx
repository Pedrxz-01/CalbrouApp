import React, { useEffect, useMemo, useState } from 'react';
import { dbWhy, formatDate, pad2 } from '../constants';
import { getRoomFile, listRoomMemberships, listRoomReports } from '../firebase';
import { buildPdf, saveFile } from '../pdf';
import {
  ChecklistFormState,
  CurrentUser,
  MachineModel,
  Membership,
  RoomReport,
  UserProfile,
} from '../types';
import { Icon } from './Icons';

interface HistoryViewProps {
  me: CurrentUser;
  roomId: string;
  isAdmin: boolean;
  isLicensed: boolean;
  models: Record<string, MachineModel>;
}

const PERS: Array<[number, string]> = [
  [1, 'Hoje'],
  [7, '7 dias'],
  [30, '30 dias'],
  [0, 'Tudo'],
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  me,
  roomId,
  isAdmin,
  isLicensed,
  models,
}) => {
  const [items, setItems] = useState<RoomReport[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [btnLabels, setBtnLabels] = useState<Record<string, string>>({});
  const [per, setPer] = useState<number>(7);
  const [techFilter, setTechFilter] = useState<string>('all');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setErr('');
      try {
        const [reportList, memberList] = await Promise.all([
          listRoomReports(roomId, isAdmin ? undefined : me.id),
          isAdmin ? listRoomMemberships(roomId).catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;
        setItems(reportList);
        setMembers(memberList);
      } catch (e) {
        if (active) {
          setErr(
            `Não foi possível carregar: ${dbWhy(e, {
              hasLicDoc: true,
              isWritable: isLicensed,
            })}.`,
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
  }, [me.id, roomId, isAdmin, isLicensed]);

  const techOptions = useMemo(() => {
    const map = new Map<string, string>();
    members
      .filter((m) => m.status === 'active')
      .forEach((m) => {
        map.set(m.uid, m.name || m.email);
      });
    items.forEach((r) => {
      if (r.uid && !map.has(r.uid)) {
        map.set(r.uid, r.name || r.email || r.uid);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [members, items]);

  const { filteredList, fromTs } = useMemo(() => {
    const t0 = new Date();
    t0.setHours(0, 0, 0, 0);
    const from = per ? t0.getTime() - (per - 1) * 86400000 : 0;

    const filtered = items.filter((x) => {
      if (isAdmin && techFilter !== 'all' && x.uid !== techFilter) return false;
      if (isAdmin && per && x.ts < from) return false;
      return true;
    });

    return { filteredList: filtered, fromTs: from };
  }, [items, isAdmin, per, techFilter]);

  const techBars = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredList.forEach((x) => {
      const label = x.name || x.email || 'Técnico';
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [filteredList]);

  const timeBars = useMemo(() => {
    if (!isAdmin || !per) return [];
    const b = per === 30 ? 7 : 1;
    const n = Math.ceil(per / b);
    const fm = (t: number) =>
      new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const rows: Array<[string, number]> = [];
    for (let i = 0; i < n; i++) {
      const s0 = fromTs + i * b * 86400000;
      const e0 = s0 + b * 86400000;
      const count = items.filter(
        (x) =>
          x.ts >= s0 &&
          x.ts < e0 &&
          (techFilter === 'all' || x.uid === techFilter),
      ).length;
      rows.push([b === 1 ? fm(s0) : `${fm(s0)} a ${fm(e0 - 1)}`, count]);
    }
    return rows;
  }, [isAdmin, per, fromTs, items, techFilter]);

  const handleDownload = async (x: RoomReport) => {
    const key = x.id || String(x.ts);
    setBtnLabels((prev) => ({ ...prev, [key]: '...' }));
    try {
      const fileDoc = await getRoomFile(roomId, x.id);
      if (!fileDoc) {
        setBtnLabels((prev) => ({ ...prev, [key]: 'Falhou' }));
        return;
      }
      const parsed = JSON.parse(fileDoc.json) as ChecklistFormState;
      const currentModel = (parsed.mid && models[parsed.mid]) || undefined;
      const baseModel = parsed.mdl || currentModel;
      if (!baseModel) {
        setBtnLabels((prev) => ({ ...prev, [key]: 'Falhou' }));
        return;
      }
      const hydratedModel: MachineModel = {
        ...baseModel,
        logo: currentModel?.logo || baseModel.logo || '',
        lw: currentModel?.lw || baseModel.lw || 0,
        lh: currentModel?.lh || baseModel.lh || 0,
      };
      const authorProfile: UserProfile = {
        name: x.name,
        email: x.email,
        sig: fileDoc.sig || '',
      };
      const blob = buildPdf(
        hydratedModel,
        { ...parsed, view: 'e', mdl: hydratedModel },
        authorProfile,
        x.email || me.email,
      );
      const filename = `${(x.serie || 'checklist').replace(/[^\w-]/g, '')}.pdf`;
      saveFile(filename, blob);
      setBtnLabels((prev) => ({ ...prev, [key]: 'Baixar' }));
    } catch {
      setBtnLabels((prev) => ({ ...prev, [key]: 'Falhou' }));
    }
  };

  const renderBars = (rows: Array<[string, number]>) => {
    const maxVal = Math.max(1, ...rows.map((r) => r[1]));
    return rows.map(([label, count]) => (
      <div key={label} style={{ margin: '8px 0' }}>
        <div
          className="t2"
          style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}
        >
          <span>{label}</span>
          <b>{count}</b>
        </div>
        <div className="prog" style={{ margin: '4px 0' }}>
          <i style={{ width: `${Math.round((100 * count) / maxVal)}%` }} />
        </div>
      </div>
    ));
  };

  return (
    <>
      <h3 style={{ fontSize: 26, margin: '10px 0 2px' }}>
        {isAdmin ? 'Relatórios da sala' : 'Histórico'}
      </h3>

      {loading && <p className="mu">Carregando...</p>}
      {err && <div className="warn">{err}</div>}

      {!loading && !err && isAdmin && (
        <>
          <div className="segtabs">
            {PERS.map(([n, label]) => (
              <button
                key={n}
                type="button"
                className={per === n ? 'on' : ''}
                onClick={() => setPer(n)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="stats">
            <div className="stat red" style={{ minHeight: 110 }}>
              <Icon name="clip" size={26} />
              <div>
                <b>{pad2(filteredList.length)}</b>
                Relatórios no período
              </div>
            </div>
            <div className="stat" style={{ minHeight: 110 }}>
              <Icon name="user" size={26} />
              <div>
                <b>{pad2(new Set(filteredList.map((x) => x.uid)).size)}</b>
                Técnicos ativos
              </div>
            </div>
          </div>

          {techOptions.length > 1 && (
            <section>
              <div className="fld">
                <label>Filtrar por técnico</label>
                <select value={techFilter} onChange={(e) => setTechFilter(e.target.value)}>
                  <option value="all">Todos os técnicos</option>
                  {techOptions.map(([uid, label]) => (
                    <option key={uid} value={uid}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {(techBars.length > 0 || timeBars.length > 0) && (
            <div className="desk-two-col">
              {techBars.length > 0 && (
                <section style={{ margin: 0 }}>
                  <div className="sh">
                    <h2>Por técnico</h2>
                  </div>
                  {renderBars(techBars)}
                </section>
              )}
              {timeBars.length > 0 && (
                <section style={{ margin: 0 }}>
                  <div className="sh">
                    <h2>{per === 30 ? 'Por semana' : 'Por dia'}</h2>
                  </div>
                  {renderBars(timeBars)}
                </section>
              )}
            </div>
          )}
        </>
      )}

      {!loading && !err && (
        <>
          <div className="sh" style={{ marginTop: 14 }}>
            <h2 style={{ fontSize: 18, color: 'var(--ink)' }}>
              {isAdmin ? 'Relatórios' : 'Seus PDFs'}
            </h2>
          </div>

          {!filteredList.length && <p className="mu">Nenhum relatório no período.</p>}

          <div className="desk-cards-grid">
            {filteredList.map((x) => {
              const key = x.id || String(x.ts);
              return (
                <div className="card" style={{ margin: 0 }} key={key}>
                  <div style={{ minWidth: 0 }}>
                    <b>{x.serie}</b>
                    <div className="mu">
                      {x.model} · {isAdmin && x.name ? `${x.name} · ` : ''}
                      {formatDate(x.ts)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleDownload(x)}
                  >
                    {btnLabels[key] || 'Baixar'}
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
