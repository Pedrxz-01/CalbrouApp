import { useCallback, useEffect, useRef, useState } from 'react';
import { User, getRedirectResult, onAuthStateChanged, signOut } from 'firebase/auth';
import { dbWhy, isLicenseActive, ok2 } from './constants';
import {
  auth,
  checkIsPlatformOwner,
  checkMonthlyQuotaOk,
  createOwnerRoomWithoutKey,
  deleteUserItem,
  getUserItem,
  hasFirebaseConfig,
  loadLicense,
  loadMemberships,
  saveRoomReportAndFile,
  setUserItem,
  subscribePendingMemberships,
  subscribeRoomModels,
} from './firebase';
import { buildPdf, saveFile } from './pdf';
import {
  ChecklistFormState,
  CurrentUser,
  DraftDoc,
  EditableModel,
  LicenseDoc,
  MachineModel,
  Membership,
  PushConfigDoc,
  RouteKey,
  UserProfile,
} from './types';
import { AccountView } from './components/AccountView';
import {
  ModelEditView,
  ModelsListView,
  RoomView,
  TeamView,
} from './components/AdminViews';
import { LoginView, SetupMissingView, VerifyEmailView } from './components/AuthViews';
import { FillView, countMissing, seedExitFromEntry } from './components/FillView';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { BrandLogo, Icon, IconName } from './components/Icons';
import { PickView } from './components/PickView';
import { PlatformView } from './components/PlatformView';
import { OfflineIndicator } from './components/PWAComponents';
import { RoomSelectView } from './components/RoomSelectView';

type GateState =
  | { kind: 'loading' }
  | { kind: 'setup' }
  | { kind: 'login' }
  | { kind: 'verify'; user: User }
  | { kind: 'roomSelect' }
  | { kind: 'platform' }
  | { kind: 'ready' };

export default function App() {
  const [gate, setGate] = useState<GateState>(() =>
    hasFirebaseConfig ? { kind: 'loading' } : { kind: 'setup' },
  );
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeMembership, setActiveMembership] = useState<Membership | null>(null);
  const [license, setLicense] = useState<LicenseDoc | null>(null);
  const [profile, setProfile] = useState<UserProfile>({ name: '', sig: '' });
  const [models, setModels] = useState<Record<string, MachineModel>>({});
  const [pendingMembers, setPendingMembers] = useState<Membership[]>([]);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [route, setRoute] = useState<RouteKey>('home');
  const [flash, setFlash] = useState<{ text: string; isWarn?: boolean } | null>(null);
  const [roomSelectWarn, setRoomSelectWarn] = useState<string>('');
  const [form, setForm] = useState<ChecklistFormState | null>(null);
  const [editingModel, setEditingModel] = useState<EditableModel | null>(null);
  const [barError, setBarError] = useState<string>('');

  const unsubModelsRef = useRef<(() => void) | null>(null);
  const unsubPendingRef = useRef<(() => void) | null>(null);
  const draftTimerRef = useRef<number | null>(null);
  const formRef = useRef<ChecklistFormState | null>(null);
  formRef.current = form;

  const pushEnabledRef = useRef<boolean>(false);
  const pendingInitRef = useRef<boolean>(false);
  const seenPendingIdsRef = useRef<Set<string>>(new Set());

  const isAdmin = activeMembership?.role === 'admin';
  const isLicensed = isLicenseActive(license);
  const pendingCount = isAdmin ? pendingMembers.length : 0;

  const cleanupRoomListeners = useCallback(() => {
    if (unsubModelsRef.current) {
      unsubModelsRef.current();
      unsubModelsRef.current = null;
    }
    if (unsubPendingRef.current) {
      unsubPendingRef.current();
      unsubPendingRef.current = null;
    }
    pendingInitRef.current = false;
    seenPendingIdsRef.current = new Set();
    setPendingMembers([]);
    setLiveAlert(null);
  }, []);

  const navigate = useCallback(
    (nextRoute: RouteKey, nextFlash?: { text: string; isWarn?: boolean }) => {
      setRoute(nextRoute);
      if (nextFlash !== undefined) {
        setFlash(nextFlash);
      }
      setBarError('');
      window.scrollTo(0, 0);
    },
    [],
  );

  const refreshLicense = useCallback(async () => {
    const rid = activeMembership?.rid;
    if (!rid) return;
    const lic = await loadLicense(rid);
    setLicense((prev) => (JSON.stringify(prev) === JSON.stringify(lic) ? prev : lic));
  }, [activeMembership?.rid]);

  const loadUserProfile = useCallback(async (currentMe: CurrentUser) => {
    let loadedProf: UserProfile = {
      name: currentMe.name,
      email: currentMe.email,
      sig: '',
    };

    try {
      const localRaw = localStorage.getItem('cf_prof_' + currentMe.id);
      if (localRaw) {
        const localProf = JSON.parse(localRaw) as UserProfile;
        if (localProf) {
          loadedProf = {
            name: localProf.name || loadedProf.name,
            email: loadedProf.email || loadedProf.email,
            sig: localProf.sig || '',
          };
        }
      }
    } catch {
      // ignore malformed localStorage
    }

    try {
      const p = await getUserItem<UserProfile>(currentMe.id, 'profile');
      if (p) {
        loadedProf = {
          name: p.name || loadedProf.name,
          email: p.email || loadedProf.email,
          sig: p.sig || loadedProf.sig || '',
        };
      } else {
        await setUserItem(currentMe.id, 'profile', loadedProf);
      }
    } catch {
      // ignore Firestore profile read/init failure
    }

    try {
      const localNotif = localStorage.getItem('cf_notif_' + currentMe.id);
      if (localNotif === '1') pushEnabledRef.current = true;
      const pushDoc = await getUserItem<PushConfigDoc>(currentMe.id, 'push');
      if (pushDoc) {
        pushEnabledRef.current = Boolean(pushDoc.enabled);
      }
    } catch {
      // ignore push config error
    }

    setProfile(loadedProf);
  }, []);

  const enterRoom = useCallback(
    async (uid: string, membership: Membership) => {
      cleanupRoomListeners();
      setActiveMembership(membership);
      setModels({});
      setForm(null);
      setEditingModel(null);
      setFlash(null);
      setRoomSelectWarn('');
      setRoute('home');

      try {
        localStorage.setItem('cf_room_' + uid, membership.rid);
      } catch {
        // ignore
      }

      const lic = await loadLicense(membership.rid);
      setLicense(lic);

      unsubModelsRef.current = subscribeRoomModels(
        membership.rid,
        (nextModels) => setModels(nextModels),
        () => {},
      );

      if (membership.role === 'admin') {
        unsubPendingRef.current = subscribePendingMemberships(
          membership.rid,
          (pendingList) => {
            setPendingMembers(pendingList);
            if (!pendingInitRef.current) {
              pendingInitRef.current = true;
              seenPendingIdsRef.current = new Set(pendingList.map((m) => m.id));
              return;
            }
            const newlyArrived = pendingList.filter((m) => !seenPendingIdsRef.current.has(m.id));
            seenPendingIdsRef.current = new Set(pendingList.map((m) => m.id));

            if (newlyArrived.length > 0) {
              const names = newlyArrived.map((m) => m.name || m.email).join(', ');
              const msgText =
                newlyArrived.length === 1
                  ? `${names} pediu para entrar na sala.`
                  : `${newlyArrived.length} novos pedidos de entrada: ${names}`;
              setLiveAlert(msgText);

              if (
                pushEnabledRef.current &&
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  const n = new Notification('checkFlow — Novo pedido de entrada', {
                    body: msgText,
                    icon: '/assets/aistudio/_cone_Neon_de_Checkmark_em_C01_09802522.png',
                  });
                  n.onclick = () => {
                    window.focus();
                    setRoute('team');
                    setLiveAlert(null);
                    n.close();
                  };
                } catch {
                  // ignore browser notification failure
                }
              }
            }
          },
          () => {},
        );
      }

      setGate({ kind: 'ready' });
    },
    [cleanupRoomListeners],
  );

  const refreshMembershipsForUser = useCallback(async (uid: string) => {
    const list = await loadMemberships(uid);
    setMemberships(list);
    return list;
  }, []);

  const bootUser = useCallback(
    async (u: User) => {
      if (!u.emailVerified) {
        cleanupRoomListeners();
        setMe(null);
        setIsOwner(false);
        setMemberships([]);
        setActiveMembership(null);
        setLicense(null);
        setGate({ kind: 'verify', user: u });
        return;
      }

      const email = (u.email || '').toLowerCase();
      const currentMe: CurrentUser = {
        id: u.uid,
        email,
        name: u.displayName || '',
      };
      setMe(currentMe);
      setProfile({ name: currentMe.name, email, sig: '' });
      setModels({});
      setActiveMembership(null);
      setLicense(null);
      setRoomSelectWarn('');

      await loadUserProfile(currentMe);

      const [ownerFlag, memberList] = await Promise.all([
        checkIsPlatformOwner(email),
        loadMemberships(u.uid).catch((err) => {
          setRoomSelectWarn(
            err instanceof Error ? err.message : 'Não foi possível carregar suas salas.',
          );
          return [] as Membership[];
        }),
      ]);

      setIsOwner(ownerFlag);
      setMemberships(memberList);

      let activeList = memberList.filter((m) => m.status === 'active');
      if (!activeList.length && ownerFlag) {
        try {
          const ownerRoom = await createOwnerRoomWithoutKey(
            'CheckFlow',
            currentMe,
            currentMe.name || email.split('@')[0],
          );
          const updatedList = [ownerRoom, ...memberList];
          setMemberships(updatedList);
          activeList = [ownerRoom];
        } catch (err) {
          setRoomSelectWarn(`Não foi possível iniciar a sala do proprietário: ${dbWhy(err)}.`);
        }
      }

      if (!activeList.length) {
        setGate({ kind: 'roomSelect' });
        return;
      }

      let savedRid = '';
      try {
        savedRid = localStorage.getItem('cf_room_' + u.uid) || '';
      } catch {
        savedRid = '';
      }
      const chosen = activeList.find((m) => m.rid === savedRid) || activeList[0];
      await enterRoom(u.uid, chosen);
    },
    [cleanupRoomListeners, enterRoom, loadUserProfile],
  );

  useEffect(() => {
    if (!hasFirebaseConfig || !auth) return;

    getRedirectResult(auth).catch(() => {});

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      cleanupRoomListeners();
      if (!u) {
        setMe(null);
        setIsOwner(false);
        setMemberships([]);
        setActiveMembership(null);
        setLicense(null);
        setForm(null);
        setGate({ kind: 'login' });
        return;
      }
      setGate({ kind: 'loading' });
      void bootUser(u);
    });

    return () => {
      unsubAuth();
      cleanupRoomListeners();
    };
  }, [bootUser, cleanupRoomListeners]);

  const flushDraft = useCallback(
    (targetForm: ChecklistFormState | null) => {
      if (!me || !activeMembership || !targetForm) return;
      void setUserItem<DraftDoc>(me.id, 'draft', {
        rid: activeMembership.rid,
        mid: targetForm.mid,
        json: JSON.stringify({
          h: targetForm.h,
          v: targetForm.v,
          st: targetForm.st,
        }),
      }).catch(() => {});
    },
    [me, activeMembership],
  );

  const scheduleDraftSave = useCallback(
    (nextForm: ChecklistFormState) => {
      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
      }
      draftTimerRef.current = window.setTimeout(() => {
        flushDraft(nextForm);
      }, 900);
    },
    [flushDraft],
  );

  const startModel = useCallback(
    async (mid: string) => {
      const m = models[mid];
      if (!m || !me || !activeMembership) return;

      if (!isLicensed) {
        setFlash({
          text: 'Licença vencida ou suspensa: a sala está somente leitura.',
          isWarn: true,
        });
        window.scrollTo(0, 0);
        return;
      }

      const initForm: ChecklistFormState = {
        mid,
        view: 'e',
        h: { fab: m.fab || '', serie: '' },
        v: {},
        st: {},
      };
      m.params.forEach((p) => {
        if (!p.def) return;
        if (ok2(p.type)) {
          initForm.st[`e:${p.id}`] = { v: p.def === 'no' ? 'no' : 'ok', o: '' };
        } else {
          initForm.v[p.id] = p.def;
        }
      });

      let restoredFlash: { text: string; isWarn?: boolean } | null = null;
      try {
        const dr = await getUserItem<DraftDoc>(me.id, 'draft');
        if (dr && dr.rid === activeMembership.rid && dr.mid === mid) {
          const j = JSON.parse(dr.json) as Partial<ChecklistFormState>;
          if (j.h) initForm.h = j.h;
          if (j.v) initForm.v = j.v;
          if (j.st) initForm.st = j.st;
          restoredFlash = { text: 'Rascunho anterior restaurado.' };
        }
      } catch {
        // ignore draft load error
      }

      setForm(initForm);
      setFlash(restoredFlash);
      setBarError('');
      setRoute('fill');
      window.scrollTo(0, 0);
    },
    [me, activeMembership, models, isLicensed],
  );

  const resumeDraft = useCallback(async () => {
    if (!me || !activeMembership) return;
    try {
      const dr = await getUserItem<DraftDoc>(me.id, 'draft');
      if (dr && dr.rid === activeMembership.rid && models[dr.mid]) {
        await startModel(dr.mid);
        return;
      }
    } catch {
      // ignore
    }
    navigate('home', { text: 'Nenhum rascunho salvo nesta sala.' });
  }, [me, activeMembership, models, navigate, startModel]);

  const handleFormChange = useCallback(
    (updater: (prev: ChecklistFormState) => ChecklistFormState) => {
      setBarError('');
      setForm((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        scheduleDraftSave(next);
        return next;
      });
    },
    [scheduleDraftSave],
  );

  const handleSwitchTab = (view: 'e' | 's') => {
    setBarError('');
    setForm((prev) => {
      if (!prev) return prev;
      const m = prev.mdl || models[prev.mid];
      let next = { ...prev, view };
      if (view === 's' && m) {
        next = seedExitFromEntry(next, m);
      }
      return next;
    });
    window.scrollTo(0, 0);
  };

  const handleGeneratePdf = async () => {
    if (!form || !me || !activeMembership) return;
    const m = form.mdl || models[form.mid];
    if (!m) return;

    if (!isLicensed) {
      setBarError('Licença vencida ou suspensa: sala somente leitura');
      return;
    }

    if (!(form.h.serie || '').trim()) {
      setBarError('Preencha o nº de série');
      return;
    }

    const seededForm = seedExitFromEntry(form, m);
    setForm(seededForm);

    const ne = countMissing(seededForm, m, 'e');
    const ns = countMissing(seededForm, m, 's');
    if (ne) {
      setBarError(`Entrada: faltam ${ne} itens`);
      return;
    }
    if (ns) {
      setBarError(`Saída: faltam ${ns} itens`);
      return;
    }
    if (!profile.sig) {
      setBarError('Cadastre sua assinatura na aba Conta');
      return;
    }

    const quotaOk = await checkMonthlyQuotaOk(activeMembership.rid, license);
    if (!quotaOk) {
      setBarError('Limite de relatórios do mês atingido');
      return;
    }

    try {
      const authorName = profile.name || me.name || me.email;
      const blob = buildPdf(m, seededForm, profile, me.email);
      const filename = `${seededForm.h.serie.replace(/[^\w-]/g, '')}.pdf`;
      saveFile(filename, blob);

      let saveReportWarn = false;
      try {
        const cleanModelForFile: MachineModel = { ...m, logo: '' };
        await saveRoomReportAndFile({
          rid: activeMembership.rid,
          lic: license,
          uid: me.id,
          name: authorName,
          email: me.email,
          serie: seededForm.h.serie,
          modelName: m.name,
          mid: seededForm.mid,
          fileJson: JSON.stringify({
            h: seededForm.h,
            v: seededForm.v,
            st: seededForm.st,
            mdl: cleanModelForFile,
            mid: seededForm.mid,
          }),
          sig: profile.sig,
        });
      } catch {
        saveReportWarn = true;
      }

      try {
        await deleteUserItem(me.id, 'draft');
      } catch {
        // ignore draft delete error
      }

      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
      }
      setForm(null);
      navigate('home', {
        text: saveReportWarn
          ? `PDF salvo (${filename}), mas não foi possível registrar na sala.`
          : `PDF salvo: ${filename}`,
        isWarn: saveReportWarn,
      });
    } catch {
      setBarError('Não foi possível gerar o PDF');
    }
  };

  if (gate.kind === 'setup') return <SetupMissingView />;
  if (gate.kind === 'login') return <LoginView />;
  if (gate.kind === 'verify') {
    return <VerifyEmailView user={gate.user} onVerified={(fresh) => void bootUser(fresh)} />;
  }
  if (gate.kind === 'loading' || !me) {
    return (
      <main className="gate-main">
        <p className="mu">Carregando...</p>
      </main>
    );
  }
  if (gate.kind === 'platform' && isOwner) {
    return (
      <main className="gate-main">
        {flash && <div className={flash.isWarn ? 'warn' : 'flash'}>{flash.text}</div>}
        <PlatformView
          isOwner={isOwner}
          onBack={() => {
            setFlash(null);
            setGate({ kind: activeMembership ? 'ready' : 'roomSelect' });
          }}
          onFlash={(text, isWarn) => setFlash({ text, isWarn })}
        />
      </main>
    );
  }
  if (gate.kind === 'roomSelect' || !activeMembership) {
    return (
      <RoomSelectView
        me={me}
        displayName={profile.name || me.name}
        memberships={memberships}
        activeRoomId={activeMembership?.rid}
        isOwner={isOwner}
        initialWarn={roomSelectWarn}
        onSelectRoom={(m) => void enterRoom(me.id, m)}
        onRefreshMemberships={async () => {
          await refreshMembershipsForUser(me.id);
        }}
        onOpenPlatform={() => {
          setFlash(null);
          setGate({ kind: 'platform' });
        }}
        onBackToActive={
          activeMembership ? () => setGate({ kind: 'ready' }) : undefined
        }
      />
    );
  }

  const activeModel = form ? form.mdl || models[form.mid] : undefined;
  const missingCurrent =
    form && activeModel ? countMissing(form, activeModel, form.view) : 0;

  const navItems: Array<{ key: RouteKey | 'draft'; label: string; icon: IconName }> = [
    { key: 'home', label: 'Início', icon: 'home' },
    { key: 'hist', label: 'Histórico', icon: 'hist' },
    { key: 'pick', label: 'Nova', icon: 'new' },
    isAdmin
      ? { key: 'admin', label: 'Admin', icon: 'admin' }
      : { key: 'draft', label: 'Rascunho', icon: 'edit' },
    { key: 'acc', label: 'Conta', icon: 'user' },
  ];

  const handleNavClick = (key: RouteKey | 'draft') => {
    setFlash(null);
    if (key === 'draft') {
      void resumeDraft();
    } else {
      navigate(key);
    }
  };

  const handleOpenRoomSwitcher = async () => {
    try {
      await refreshMembershipsForUser(me.id);
    } catch {
      // keep cached memberships
    }
    setGate({ kind: 'roomSelect' });
  };

  const isNavItemActive = (key: RouteKey | 'draft') =>
    route === key ||
    (key === 'admin' &&
      (route === 'team' || route === 'room' || route === 'edit')) ||
    (key === 'pick' && route === 'fill') ||
    (key === 'acc' && route === 'plat');

  return (
    <div className={`app-shell${route === 'fill' ? ' is-fill' : ''}`}>
      <aside className="desk-sidebar" aria-label="Navegação lateral">
        <div className="desk-sidebar-brand">
          <BrandLogo size={40} />
          <div style={{ minWidth: 0 }}>
            <h1>
              check<span>Flow</span>
            </h1>
            <p className="sub">
              {activeMembership.roomName} · {isAdmin ? 'Administrador' : 'Técnico'}
            </p>
          </div>
        </div>

        <nav className="desk-nav-list">
          {navItems.map((item) => {
            const on = isNavItemActive(item.key);
            const showPending = item.key === 'admin' && isAdmin && pendingCount > 0;
            return (
              <button
                key={item.key}
                type="button"
                className={`desk-nav-btn${on ? ' on' : ''}${item.key === 'pick' ? ' pri-nav' : ''}`}
                onClick={() => handleNavClick(item.key)}
              >
                <Icon name={item.icon} size={20} />
                <span style={{ flex: 1, textAlign: 'left' }}>
                  {item.key === 'pick' ? 'Nova revisão' : item.label}
                </span>
                {showPending && <span className="pill-count">{pendingCount}</span>}
              </button>
            );
          })}

          {isOwner && (
            <button
              type="button"
              className={`desk-nav-btn${route === 'plat' ? ' on' : ''}`}
              onClick={() => {
                setFlash(null);
                navigate('plat');
              }}
            >
              <Icon name="shield" size={20} />
              <span style={{ flex: 1, textAlign: 'left' }}>Plataforma</span>
            </button>
          )}
        </nav>

        <div className="desk-sidebar-foot">
          <button
            type="button"
            className="btn"
            style={{ width: '100%' }}
            onClick={() => void handleOpenRoomSwitcher()}
          >
            Trocar sala
          </button>
          <button
            type="button"
            className="btn dng"
            style={{ width: '100%' }}
            onClick={() => auth && void signOut(auth)}
          >
            Sair
          </button>
        </div>
      </aside>

      <div className="desk-content">
        <header className={`top${route !== 'fill' ? ' mob-only-header' : ''}`}>
          <div className="brand desk-hide-brand" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <span id="lg">
                <BrandLogo size={38} />
              </span>
              <div style={{ minWidth: 0 }}>
                <h1>
                  check<span>Flow</span>
                </h1>
                <p className="sub" id="sub">
                  {activeMembership.roomName} · {isAdmin ? 'Administrador' : 'Técnico'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="btn"
                style={{
                  minHeight: 34,
                  padding: '0 10px',
                  fontSize: 12,
                  borderRadius: 10,
                }}
                onClick={() => void handleOpenRoomSwitcher()}
              >
                Trocar sala
              </button>
              <button
                type="button"
                className="btn dng"
                style={{
                  minHeight: 34,
                  padding: '0 10px',
                  fontSize: 12,
                  borderRadius: 10,
                }}
                onClick={() => auth && void signOut(auth)}
              >
                Sair
              </button>
            </div>
          </div>

          <div className="tabs" id="tabs" hidden={route !== 'fill'}>
            <button
              id="t1"
              type="button"
              className={form?.view === 'e' ? 'on' : ''}
              onClick={() => handleSwitchTab('e')}
            >
              Entrada
            </button>
            <button
              id="t2"
              type="button"
              className={form?.view === 's' ? 'on' : ''}
              onClick={() => handleSwitchTab('s')}
            >
              Saída
            </button>
          </div>
        </header>

        <main id="app">
          <OfflineIndicator />

          {isAdmin && liveAlert && route !== 'fill' && (
            <div className="notif-toast" role="status">
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>Novo pedido de entrada</strong>
                <div className="mu" style={{ color: 'var(--ink)', opacity: 0.9 }}>
                  {liveAlert}
                </div>
              </div>
              <div className="btns" style={{ margin: 0 }}>
                <button
                  type="button"
                  className="btn pri"
                  onClick={() => {
                    setLiveAlert(null);
                    navigate('team');
                  }}
                >
                  Ver
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setLiveAlert(null)}
                >
                  Fechar
                </button>
              </div>
            </div>
          )}

          {flash && route !== 'fill' && route !== 'edit' && (
            <div className={flash.isWarn ? 'warn' : 'flash'}>{flash.text}</div>
          )}

          {route === 'home' && (
            <HomeView
              me={me}
              activeMembership={activeMembership}
              isAdmin={isAdmin}
              license={license}
              pendingCount={pendingCount}
              profile={profile}
              models={models}
              onRefreshLicense={refreshLicense}
              onNavigate={(r) => {
                setFlash(null);
                navigate(r);
              }}
              onStartModel={(mid) => void startModel(mid)}
            />
          )}

          {route === 'pick' && (
            <PickView
              isAdmin={isAdmin}
              isLicensed={isLicensed}
              profile={profile}
              models={models}
              onSelectModel={(mid) => void startModel(mid)}
            />
          )}

          {route === 'hist' && (
            <HistoryView
              me={me}
              roomId={activeMembership.rid}
              isAdmin={isAdmin}
              isLicensed={isLicensed}
              models={models}
            />
          )}

          {route === 'acc' && (
            <AccountView
              me={me}
              activeMembership={activeMembership}
              isAdmin={isAdmin}
              isOwner={isOwner}
              profile={profile}
              onSaveProfile={(nextProf, nextFlash) => {
                setProfile(nextProf);
                navigate('home', nextFlash);
              }}
              onSwitchRoom={() => void handleOpenRoomSwitcher()}
              onFlash={(text, isWarn) => setFlash({ text, isWarn })}
            />
          )}

          {route === 'plat' && isOwner && (
            <PlatformView
              isOwner={isOwner}
              onBack={() => navigate('acc')}
              onFlash={(text, isWarn) => setFlash({ text, isWarn })}
            />
          )}

          {route === 'admin' && isAdmin && (
            <ModelsListView
              roomId={activeMembership.rid}
              isLicensed={isLicensed}
              pendingCount={pendingCount}
              models={models}
              onNavigate={(r) => {
                setFlash(null);
                navigate(r);
              }}
              onEditModel={(m) => {
                setEditingModel(m);
                setFlash(null);
                navigate('edit');
              }}
              onFlash={(text, isWarn) => setFlash({ text, isWarn })}
            />
          )}

          {route === 'team' && isAdmin && (
            <TeamView
              me={me}
              activeMembership={activeMembership}
              license={license}
              isLicensed={isLicensed}
              pendingCount={pendingCount}
              onRefreshLicense={refreshLicense}
              onNavigate={(r) => {
                setFlash(null);
                navigate(r);
              }}
              onFlash={(text, isWarn) => setFlash({ text, isWarn })}
            />
          )}

          {route === 'room' && isAdmin && (
            <RoomView
              activeMembership={activeMembership}
              license={license}
              isLicensed={isLicensed}
              pendingCount={pendingCount}
              onRefreshLicense={refreshLicense}
              onNavigate={(r) => {
                setFlash(null);
                navigate(r);
              }}
              onFlash={(text, isWarn) => setFlash({ text, isWarn })}
            />
          )}

          {route === 'edit' && isAdmin && editingModel && (
            <ModelEditView
              roomId={activeMembership.rid}
              isLicensed={isLicensed}
              initialModel={editingModel}
              onDone={(flashText) => {
                setEditingModel(null);
                navigate('admin', flashText ? { text: flashText } : undefined);
              }}
            />
          )}

          {route === 'fill' && form && activeModel && (
            <FillView
              form={form}
              model={activeModel}
              flash={flash}
              onChangeForm={handleFormChange}
              onBackHome={() => {
                if (draftTimerRef.current) {
                  window.clearTimeout(draftTimerRef.current);
                }
                flushDraft(formRef.current);
                setFlash(null);
                navigate('home');
              }}
            />
          )}
        </main>
      </div>

      <nav className="nav" id="nav" hidden={route === 'fill'}>
        {navItems.map((item) => {
          const isOn = isNavItemActive(item.key);
          const showPending = item.key === 'admin' && isAdmin && pendingCount > 0;

          return (
            <button
              key={item.key}
              type="button"
              className={`${isOn ? 'on ' : ''}${item.key === 'pick' ? 'ctr' : ''}`}
              onClick={() => handleNavClick(item.key)}
            >
              {item.key === 'pick' ? (
                <>
                  <span className="ring">
                    <Icon name={item.icon} size={28} />
                  </span>
                  {item.label}
                </>
              ) : (
                <>
                  <span style={{ position: 'relative', display: 'inline-flex' }}>
                    <Icon name={item.icon} />
                    {showPending && (
                      <span
                        className="pill-count"
                        style={{
                          position: 'absolute',
                          top: -4,
                          right: -10,
                        }}
                      >
                        {pendingCount}
                      </span>
                    )}
                  </span>
                  {item.label}
                </>
              )}
            </button>
          );
        })}
      </nav>

      <div className="bar" hidden={route !== 'fill'}>
        <div>
          <span id="msg" className={barError ? 'err' : ''}>
            {barError ||
              (missingCurrent ? `${missingCurrent} itens sem marcação` : 'Tudo marcado')}
          </span>
          <button id="go" type="button" onClick={() => void handleGeneratePdf()}>
            Gerar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
