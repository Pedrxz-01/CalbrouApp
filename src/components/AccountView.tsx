import React, { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { dbWhy } from '../constants';
import { auth, getUserItem, setUserItem } from '../firebase';
import { CurrentUser, Membership, PushConfigDoc, UserProfile } from '../types';
import { PWAInstallButton } from './PWAComponents';
import { PlatformView } from './PlatformView';

interface AccountViewProps {
  me: CurrentUser;
  activeMembership: Membership;
  isAdmin: boolean;
  isOwner: boolean;
  profile: UserProfile;
  onSaveProfile: (next: UserProfile, flash: { text: string; isWarn?: boolean }) => void;
  onSwitchRoom: () => void;
  onFlash: (text: string, isWarn?: boolean) => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  me,
  activeMembership,
  isAdmin,
  isOwner,
  profile,
  onSaveProfile,
  onSwitchRoom,
  onFlash,
}) => {
  const [name, setName] = useState(profile.name || me.name || '');
  const [sig, setSig] = useState(profile.sig || '');
  const [removeLightBg, setRemoveLightBg] = useState(true);
  const [note, setNote] = useState<{ text: string; isWarn: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  // Browser notification preference
  const [notifSupported] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window,
  );
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifMsg, setNotifMsg] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    let active = true;
    getUserItem<PushConfigDoc>(me.id, 'push')
      .then((doc) => {
        if (active && doc) {
          setNotifEnabled(Boolean(doc.enabled));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [me.id]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#14213d';
    if (profile.sig) {
      const im = new Image();
      im.onload = () => {
        ctx.drawImage(im, 0, 0, c.width, c.height);
      };
      im.src = profile.sig;
    }
  }, [profile.sig]);

  const paintImage = (im: HTMLImageElement, rmBg: boolean) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const k = Math.min(c.width / im.width, c.height / im.height);
    const w = im.width * k;
    const hh = im.height * k;
    ctx.drawImage(im, (c.width - w) / 2, (c.height - hh) / 2, w, hh);
    if (rmBg) {
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const q = d.data;
      for (let i = 0; i < q.length; i += 4) {
        if (q[i] > 205 && q[i + 1] > 205 && q[i + 2] > 205) {
          q[i + 3] = 0;
        }
      }
      ctx.putImageData(d, 0, 0);
    }
    setSig(c.toDataURL('image/png'));
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const c = canvasRef.current!;
    const b = c.getBoundingClientRect();
    return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    c.setPointerCapture(e.pointerId);
    const [x, y] = getCoords(e);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#14213d';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y);
    ctx.stroke();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const [x, y] = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const c = canvasRef.current;
    if (c) {
      setSig(c.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const c = canvasRef.current;
    if (c) {
      c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    }
    imgRef.current = null;
    setSig('');
    setNote(null);
  };

  const handleUpload = (f: File | undefined) => {
    if (!f) return;
    setNote({ text: 'Lendo imagem...', isWarn: false });
    const r = new FileReader();
    r.onerror = () => setNote({ text: 'Não consegui ler o arquivo.', isWarn: true });
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        imgRef.current = im;
        paintImage(im, removeLightBg);
        setNote({
          text: 'Imagem carregada. Confira e toque em Salvar conta.',
          isWarn: false,
        });
      };
      im.onerror = () =>
        setNote({ text: 'Esse arquivo não parece uma imagem válida.', isWarn: true });
      im.src = String(r.result || '');
    };
    r.readAsDataURL(f);
  };

  const handleToggleRemoveBg = (checked: boolean) => {
    setRemoveLightBg(checked);
    if (imgRef.current) {
      paintImage(imgRef.current, checked);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (sig.length > 250000) {
      setNote({
        text: 'Imagem pesada demais. Marque "Remover fundo" ou use um PNG menor.',
        isWarn: true,
      });
      return;
    }

    setSaving(true);
    const localProf: UserProfile = { name, sig };
    try {
      localStorage.setItem('cf_prof_' + me.id, JSON.stringify(localProf));
    } catch {
      // ignore localStorage quota errors
    }

    try {
      await setUserItem(me.id, 'profile', {
        name,
        email: me.email || '',
        sig,
      });
      onSaveProfile(localProf, { text: 'Conta salva.' });
    } catch (e) {
      onSaveProfile(localProf, {
        text: `Salvo só neste aparelho: ${dbWhy(e)}.`,
        isWarn: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBrowserNotif = async () => {
    if (!notifSupported) return;
    setNotifMsg('');

    if (notifEnabled) {
      setNotifEnabled(false);
      await setUserItem<PushConfigDoc>(me.id, 'push', {
        token: '',
        enabled: false,
        updatedAt: Date.now(),
      }).catch(() => {});
      try {
        localStorage.setItem(`cf_notif_${me.id}`, '0');
      } catch {
        // ignore
      }
      setNotifMsg('Alertas no navegador desativados.');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    setNotifPerm(perm);

    if (perm !== 'granted') {
      setNotifMsg('Permissão negada no navegador. Libere nas configurações do site.');
      return;
    }

    setNotifEnabled(true);
    await setUserItem<PushConfigDoc>(me.id, 'push', {
      token: 'web-notification-enabled',
      enabled: true,
      updatedAt: Date.now(),
    }).catch(() => {});
    try {
      localStorage.setItem(`cf_notif_${me.id}`, '1');
    } catch {
      // ignore
    }
    setNotifMsg('Notificações do navegador ativadas!');
  };

  const handleSignOut = () => {
    if (auth) void signOut(auth);
  };

  return (
    <>
      <h3>Conta</h3>
      <div className="desk-two-col">
        <section style={{ margin: 0 }}>
          <div className="sh">
            <h2>Seus dados</h2>
          </div>
          <div className="grid">
            <div className="fld w">
              <label>Nome do técnico</label>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="fld w">
              <label>E-mail</label>
              <input value={me.email || ''} readOnly />
            </div>
            <div className="fld w">
              <label>Função nesta sala</label>
              <input value={isAdmin ? 'Administrador' : 'Técnico'} readOnly />
            </div>
          </div>
        </section>

        <section style={{ margin: 0 }}>
          <div className="sh">
            <h2>Assinatura</h2>
            <button type="button" className="link" onClick={handleClear}>
              Limpar
            </button>
          </div>

          <canvas
            ref={canvasRef}
            className="pad"
            width={600}
            height={240}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />

          <div className="btns">
            <label className="btn up">
              Enviar imagem da assinatura
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleUpload(e.target.files?.[0])}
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

          <label className="chk">
            <input
              type="checkbox"
              checked={removeLightBg}
              onChange={(e) => handleToggleRemoveBg(e.target.checked)}
            />
            Remover fundo claro da imagem
          </label>

          {note && <div className={note.isWarn ? 'warn' : 'mu'}>{note.text}</div>}
        </section>
      </div>

      <div className="btns">
        <button type="button" className="btn pri" disabled={saving} onClick={handleSave}>
          Salvar conta
        </button>
        <button type="button" className="btn dng" onClick={handleSignOut}>
          Sair
        </button>
        <PWAInstallButton />
      </div>

      <div className="desk-two-col">
        <section style={{ margin: 0 }}>
          <div className="sh">
            <h2>Sala</h2>
          </div>
          <p className="mu">
            {activeMembership.roomName} · {isAdmin ? 'Administrador' : 'Técnico'}
          </p>
          <div className="btns" style={{ marginBottom: 0 }}>
            <button type="button" className="btn" onClick={onSwitchRoom}>
              Trocar ou entrar em outra sala
            </button>
          </div>
        </section>

        {isAdmin && (
          <section style={{ margin: 0 }}>
            <div className="sh">
              <h2>Alertas em tempo real</h2>
              <span className={`badge ${notifEnabled && notifPerm === 'granted' ? 'ok' : 'wn'}`}>
                {notifEnabled && notifPerm === 'granted' ? 'Ativo' : 'No app'}
              </span>
            </div>
            <p className="mu" style={{ margin: '0 0 8px' }}>
              Você recebe avisos instantâneos dentro do app quando alguém pedir entrada na sala.
              {notifSupported
                ? ' Opcionalmente, ative alertas do sistema pelo navegador.'
                : ''}
            </p>
            {notifSupported && (
              <div className="btns" style={{ marginBottom: 0 }}>
                <button type="button" className="btn" onClick={() => void handleToggleBrowserNotif()}>
                  {notifEnabled && notifPerm === 'granted'
                    ? 'Desativar alertas do navegador'
                    : 'Ativar alertas do navegador'}
                </button>
              </div>
            )}
            {notifMsg && (
              <p className="mu" style={{ marginTop: 8, color: 'var(--gd)' }}>
                {notifMsg}
              </p>
            )}
          </section>
        )}
      </div>

      {isOwner && (
        <section style={{ marginTop: 14, borderColor: 'rgba(106, 91, 222, 0.45)' }}>
          <div className="sh">
            <h2>Plataforma · Administrar licenças</h2>
            <span className="badge ok">Proprietário</span>
          </div>
          <p className="mu" style={{ margin: '0 0 12px' }}>
            Crie chaves de licença, controle vencimentos, acessos e suspenda ou reative salas.
          </p>
          <PlatformView isOwner={isOwner} embedded onFlash={onFlash} />
        </section>
      )}
    </>
  );
};
