import React, { useEffect, useState } from 'react';
import { formatDate, ok2, pad2 } from '../constants';
import { countRoomSeats, getUserItem, listRoomReports } from '../firebase';
import {
  ChecklistFormState,
  CurrentUser,
  DraftDoc,
  LicenseDoc,
  MachineModel,
  Membership,
  RoomReport,
  RouteKey,
  UserProfile,
} from '../types';
import { Icon } from './Icons';
import { LicenseBanner } from './LicenseBanner';
import { PWAInstallButton } from './PWAComponents';

interface HomeViewProps {
  me: CurrentUser;
  activeMembership: Membership;
  isAdmin: boolean;
  license: LicenseDoc | null;
  pendingCount: number;
  profile: UserProfile;
  models: Record<string, MachineModel>;
  onRefreshLicense: () => Promise<void>;
  onNavigate: (route: RouteKey) => void;
  onStartModel: (mid: string) => void;
}

function calcDraftPercent(d: DraftDoc, models: Record<string, MachineModel>): number {
  const m = models[d.mid];
  if (!m) return 0;
  try {
    const j = JSON.parse(d.json) as Partial<ChecklistFormState>;
    let total = 0;
    let done = 0;
    m.params.forEach((p) => {
      if (!ok2(p.type)) return;
      total++;
      const e = j.st?.[`e:${p.id}`];
      if (e && e.v) done++;
      if (p.out) {
        total++;
        const s = j.st?.[`s:${p.id}`];
        if (s && s.v) done++;
      }
    });
    return total ? Math.round((100 * done) / total) : 0;
  } catch {
    return 0;
  }
}

export const HomeView: React.FC<HomeViewProps> = ({
  me,
  activeMembership,
  isAdmin,
  license,
  pendingCount,
  profile,
  models,
  onRefreshLicense,
  onNavigate,
  onStartModel,
}) => {
  const [reports, setReports] = useState<RoomReport[]>([]);
  const [draft, setDraft] = useState<DraftDoc | null>(null);
  const [usedSeats, setUsedSeats] = useState<number | null>(null);

  const rid = activeMembership.rid;

  useEffect(() => {
    let active = true;
    const load = async () => {
      await onRefreshLicense();
      if (isAdmin) {
        countRoomSeats(rid)
          .then((s) => {
            if (active) setUsedSeats(s);
          })
          .catch(() => {});
      }
      try {
        const list = await listRoomReports(rid, isAdmin ? undefined : me.id);
        if (active) setReports(list);
      } catch {
        // ignore read error on home stats
      }
      try {
        const dr = await getUserItem<DraftDoc>(me.id, 'draft');
        if (!active) return;
        if (dr && dr.rid === rid && models[dr.mid]) {
          setDraft(dr);
        } else {
          setDraft(null);
        }
      } catch {
        // ignore draft read error
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [me.id, rid, isAdmin, models, onRefreshLicense]);

  const first = (profile.name || me.name || me.email || '').split(/[ @]/)[0];

  let draftSerie = '';
  if (draft) {
    try {
      const j = JSON.parse(draft.json) as Partial<ChecklistFormState>;
      draftSerie = j.h?.serie || '';
    } catch {
      draftSerie = '';
    }
  }

  return (
    <>
      <h3 style={{ fontSize: 28, margin: '10px 0 0' }}>Olá, {first || 'técnico'}!</h3>
      <p className="mu" style={{ margin: '2px 0 0' }}>
        {activeMembership.roomName}
      </p>

      <LicenseBanner license={license} usedSeats={usedSeats} />

      {isAdmin && pendingCount > 0 && (
        <button
          type="button"
          className="card"
          style={{ border: '1px solid var(--gd)' }}
          onClick={() => onNavigate('team')}
        >
          <div>
            <b>
              {pendingCount} {pendingCount > 1 ? 'pedidos' : 'pedido'} de entrada
            </b>
            <div className="mu">Toque para aceitar ou recusar</div>
          </div>
          <span className="mu" style={{ fontSize: 24 }}>
            ›
          </span>
        </button>
      )}

      <div className="stats">
        <div className="stat red">
          <Icon name="clip" size={30} />
          <div>
            <b>{pad2(reports.length)}</b>
            {isAdmin ? 'Relatórios da sala' : 'Concluídas'}
          </div>
        </div>
        <div className="stat">
          <Icon name="clock" size={30} />
          <div>
            <b>{pad2(draft ? 1 : 0)}</b>
            Em andamento
          </div>
        </div>
      </div>

      <div className="sh">
        <h2 style={{ fontSize: 18, color: 'var(--ink)' }}>Revisões recentes</h2>
        <button type="button" className="link" onClick={() => onNavigate('hist')}>
          Ver todas
        </button>
      </div>

      <div className="desk-reviews-grid">
        {draft && models[draft.mid] && (
          <div
            className="rev"
            style={{ cursor: 'pointer', margin: 0 }}
            onClick={() => onStartModel(draft.mid)}
          >
            <div className="t2">
              <b>{models[draft.mid].name + (draftSerie ? ' · ' + draftSerie : '')}</b>
              <span className="badge wn">Pendente</span>
            </div>
            <div className="prog">
              <i className="g" style={{ width: `${calcDraftPercent(draft, models)}%` }} />
            </div>
            <div className="mu">Inspeção em andamento. Toque para continuar.</div>
          </div>
        )}

        {reports.slice(0, 3).map((x) => (
          <div className="rev" style={{ margin: 0 }} key={x.id || `${x.ts}_${x.uid}`}>
            <div className="t2">
              <b>{x.model + (x.serie ? ' · ' + x.serie : '')}</b>
              <span className="badge ok">Concluída</span>
            </div>
            <div className="prog">
              <i style={{ width: '100%' }} />
            </div>
            <div className="mu">
              {(isAdmin && x.name ? `${x.name} · ` : '') + formatDate(x.ts)}
            </div>
          </div>
        ))}
      </div>

      {!draft && !reports.length && (
        <p className="mu">Nenhuma revisão ainda. Toque em Iniciar nova revisão.</p>
      )}

      <button type="button" className="big" onClick={() => onNavigate('pick')}>
        <Icon name="plus" size={26} />
        Iniciar nova revisão
      </button>

      {!profile.sig && (
        <div className="warn">Cadastre sua assinatura na aba Conta para poder gerar PDFs.</div>
      )}

      {isAdmin && (
        <div className="roles">
          <button type="button" className="role adm" onClick={() => onNavigate('admin')}>
            <Icon name="shield" size={30} />
            <b>Administrador</b>
            <span>Modelos, membros e código da sala.</span>
          </button>
          <button type="button" className="role tec" onClick={() => onNavigate('pick')}>
            <Icon name="wrench" size={30} />
            <b>Técnico</b>
            <span>Selecionar máquina, preencher, assinar e gerar PDF.</span>
          </button>
        </div>
      )}

      <div className="btns" style={{ marginTop: 12 }}>
        <PWAInstallButton />
      </div>
    </>
  );
};
