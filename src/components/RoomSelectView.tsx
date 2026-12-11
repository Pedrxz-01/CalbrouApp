import React, { useState } from 'react';
import { signOut } from 'firebase/auth';
import { AUTH_ERRORS, authErrMsg, dbWhy } from '../constants';
import {
  auth,
  cancelOrLeaveMembership,
  createOwnerRoomWithoutKey,
  createRoomWithKey,
  joinRoomByCode,
} from '../firebase';
import { CurrentUser, Membership } from '../types';
import { BrandLogo } from './Icons';

interface RoomSelectViewProps {
  me: CurrentUser;
  displayName: string;
  memberships: Membership[];
  activeRoomId?: string;
  isOwner: boolean;
  initialWarn?: string;
  onSelectRoom: (membership: Membership) => void;
  onRefreshMemberships: () => Promise<void>;
  onOpenPlatform: () => void;
  onBackToActive?: () => void;
}

export const RoomSelectView: React.FC<RoomSelectViewProps> = ({
  me,
  displayName,
  memberships,
  activeRoomId,
  isOwner,
  initialWarn,
  onSelectRoom,
  onRefreshMemberships,
  onOpenPlatform,
  onBackToActive,
}) => {
  const [companyName, setCompanyName] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [msg, setMsg] = useState<{ text: string; isWarn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const activeRooms = memberships.filter((m) => m.status === 'active');
  const otherRooms = memberships.filter((m) => m.status !== 'active');

  const formatErr = (e: unknown): string => {
    const code = (e as { code?: string } | null)?.code;
    if (code && AUTH_ERRORS[code] !== undefined) {
      return authErrMsg(e);
    }
    return `Não foi possível: ${dbWhy(e)}.`;
  };

  const handleJoinRoom = async () => {
    if (busy) return;
    const clean = inviteCode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setMsg({ text: AUTH_ERRORS['x-code'], isWarn: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const m = await joinRoomByCode(clean, me, displayName);
      await onRefreshMemberships();
      if (m.status === 'active') {
        onSelectRoom(m);
      } else {
        setInviteCode('');
        setMsg({
          text:
            m.status === 'refused'
              ? 'Sua entrada nesta sala foi recusada.'
              : 'Pedido enviado. Aguarde o administrador aprovar.',
          isWarn: m.status === 'refused',
        });
      }
    } catch (e) {
      setMsg({ text: formatErr(e), isWarn: true });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async () => {
    if (busy) return;
    if (!companyName.trim()) {
      setMsg({ text: AUTH_ERRORS['x-room'], isWarn: true });
      return;
    }
    const trimmedKey = licenseKey.trim();
    if (!isOwner && !trimmedKey) {
      setMsg({ text: AUTH_ERRORS['x-key'], isWarn: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const created = trimmedKey
        ? await createRoomWithKey(trimmedKey, companyName, me, displayName)
        : await createOwnerRoomWithoutKey(companyName, me, displayName);
      await onRefreshMemberships();
      onSelectRoom(created);
    } catch (e) {
      setMsg({ text: formatErr(e), isWarn: true });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrRemove = async (membershipId: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await cancelOrLeaveMembership(membershipId);
      await onRefreshMemberships();
    } catch (e) {
      setMsg({ text: formatErr(e), isWarn: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="gate-main">
      <div className="rooms-shell">
        <div className="brand" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <BrandLogo size={48} />
            <div>
              <h1>
                check<span>Flow</span>
              </h1>
              <p className="sub">{me.email}</p>
            </div>
          </div>
          <div className="btns" style={{ margin: 0 }}>
            {onBackToActive && activeRoomId && (
              <button type="button" className="btn" onClick={onBackToActive}>
                Voltar
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void onRefreshMemberships()}
            >
              Atualizar
            </button>
            {isOwner && (
              <button type="button" className="btn pri" onClick={onOpenPlatform}>
                Plataforma
              </button>
            )}
            <button
              type="button"
              className="btn dng"
              onClick={() => auth && void signOut(auth)}
            >
              Sair
            </button>
          </div>
        </div>

        <h3 style={{ fontSize: 24, marginTop: 16 }}>Sua sala</h3>
        <p className="mu">
          Cada sala é uma empresa. Entre em uma sala existente ou ative uma licença para criar a
          sua.
        </p>

        {initialWarn && <div className="warn">{initialWarn}</div>}
        {msg && <div className={msg.isWarn ? 'warn' : 'flash'}>{msg.text}</div>}

        {activeRooms.length > 0 && (
          <section>
            <div className="sh">
              <h2>Salas disponíveis</h2>
            </div>
            <div className="desk-cards-grid">
              {activeRooms.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="card"
                  style={{
                    background: 'var(--bg)',
                    border:
                      m.rid === activeRoomId ? '1px solid var(--gd)' : '1px solid var(--ln)',
                    margin: 0,
                  }}
                  onClick={() => onSelectRoom(m)}
                >
                  <div>
                    <b style={{ fontSize: 17 }}>{m.roomName}</b>
                    <div className="mu">
                      {m.role === 'admin' ? 'Administrador' : 'Técnico'}
                      {m.rid === activeRoomId ? ' · Sala atual' : ''}
                    </div>
                  </div>
                  <span className="badge ok">Entrar</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {otherRooms.length > 0 && (
          <section>
            <div className="sh">
              <h2>Solicitações e convites</h2>
            </div>
            {otherRooms.map((m) => (
              <div
                key={m.id}
                className="warn"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  {m.status === 'pending'
                    ? `Aguardando aprovação em ${m.roomName}.`
                    : `Entrada recusada em ${m.roomName}.`}
                </span>
                <button
                  type="button"
                  className="btn dng"
                  disabled={busy}
                  onClick={() => void handleCancelOrRemove(m.id)}
                >
                  {m.status === 'pending' ? 'Cancelar' : 'Remover'}
                </button>
              </div>
            ))}
          </section>
        )}

        <div className="desk-two-col">
          <section>
            <div className="sh">
              <h2>Entrar com código</h2>
            </div>
            <p className="mu" style={{ margin: '2px 0 8px' }}>
              Informe o código numérico de 6 dígitos compartilhado pelo administrador da sua
              empresa.
            </p>
            <div className="grid">
              <div className="fld w">
                <label>Código de 6 dígitos</label>
                <input
                  type="text"
                  placeholder="Ex: 482910"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="off"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  style={{ letterSpacing: '0.2em', fontWeight: 700 }}
                />
              </div>
            </div>
            <div className="btns">
              <button
                type="button"
                className="btn pri"
                disabled={busy}
                onClick={handleJoinRoom}
              >
                Entrar na sala
              </button>
            </div>
          </section>

          <section>
            <div className="sh">
              <h2>{isOwner ? 'Criar sala' : 'Ativar licença e criar sala'}</h2>
            </div>
            <p className="mu" style={{ margin: '2px 0 8px' }}>
              {isOwner
                ? 'Informe uma chave de licença para vincular uma licença à nova sala ou deixe em branco para criar sem licença.'
                : 'Use uma chave de licença válida para registrar sua empresa e assumir como administrador.'}
            </p>
            <div className="grid">
              <div className="fld w">
                <label>{isOwner ? 'Chave de licença (opcional)' : 'Chave de licença'}</label>
                <input
                  type="text"
                  placeholder={isOwner ? 'CF-XXXX-XXXX (opcional)' : 'CF-XXXX-XXXX'}
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                  style={{ fontFamily: 'monospace', letterSpacing: '0.08em' }}
                />
              </div>
              <div className="fld w">
                <label>Nome da empresa</label>
                <input
                  type="text"
                  placeholder="Ex: PlotterTech Assistência"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>
            </div>
            <div className="btns">
              <button
                type="button"
                className="btn"
                style={{ borderColor: 'var(--gd)', color: 'var(--gd)' }}
                disabled={busy}
                onClick={handleCreateRoom}
              >
                {isOwner && !licenseKey.trim()
                  ? 'Criar sala sem licença (Proprietário)'
                  : 'Ativar e criar sala (serei o administrador)'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
