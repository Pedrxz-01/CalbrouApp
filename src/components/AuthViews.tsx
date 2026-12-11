import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { authErrMsg } from '../constants';
import { auth } from '../firebase';
import { BrandLogo } from './Icons';

export const LoginView: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    if (!auth || busy) return;
    setMsg(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const text = authErrMsg(e);
      if (text) setMsg({ text, ok: false });
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = () =>
    run(async () => {
      if (!auth) return;
      await signInWithEmailAndPassword(auth, email.trim(), password);
    });

  const handleRegister = () =>
    run(async () => {
      if (!auth) return;
      if (!email.trim() || password.length < 6) {
        throw { code: 'x-need' };
      }
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = name.trim();
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        try {
          localStorage.setItem(
            'cf_prof_' + cred.user.uid,
            JSON.stringify({ name: cleanName, email: email.trim().toLowerCase(), sig: '' }),
          );
        } catch {
          // ignore localStorage quota errors
        }
      }
      await sendEmailVerification(cred.user);
    });

  const handleGoogle = () =>
    run(async () => {
      if (!auth) return;
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string })?.code;
        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment'
        ) {
          await signInWithRedirect(auth, provider);
        } else {
          throw e;
        }
      }
    });

  const handleReset = () =>
    run(async () => {
      if (!auth) return;
      if (!email.trim()) {
        throw { code: 'x-mail' };
      }
      await sendPasswordResetEmail(auth, email.trim());
      setMsg({ text: 'Enviamos o link para redefinir a senha.', ok: true });
    });

  return (
    <main className="gate-main">
      <div className="wel lg" style={{ paddingTop: '6vh' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <BrandLogo size={88} />
        </div>
        <h1>
          check<span>Flow</span>
        </h1>
        <p>Checklists de entrada e saída das plotters de recorte.</p>

        <div className="segtabs" style={{ margin: '14px 0' }}>
          <button
            type="button"
            className={mode === 'login' ? 'on' : ''}
            onClick={() => {
              setMode('login');
              setMsg(null);
            }}
          >
            Entrar
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'on' : ''}
            onClick={() => {
              setMode('register');
              setMsg(null);
            }}
          >
            Criar conta
          </button>
        </div>

        {mode === 'register' && (
          <input
            type="text"
            placeholder="Seu nome completo"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}

        <input
          type="email"
          placeholder="E-mail"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          placeholder={mode === 'register' ? 'Crie uma senha (mín. 6 caracteres)' : 'Senha'}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void (mode === 'login' ? handleLogin() : handleRegister());
            }
          }}
        />

        {msg && <div className={msg.ok ? 'flash' : 'warn'}>{msg.text}</div>}

        <button
          id="in"
          type="button"
          disabled={busy}
          onClick={mode === 'login' ? handleLogin : handleRegister}
        >
          {busy
            ? 'Aguarde...'
            : mode === 'login'
              ? 'Entrar'
              : 'Criar conta e continuar'}
        </button>

        <button className="g" type="button" disabled={busy} onClick={handleGoogle}>
          Entrar com Google
        </button>

        {mode === 'login' && (
          <div className="btns" style={{ justifyContent: 'center' }}>
            <button className="lk" type="button" disabled={busy} onClick={handleReset}>
              Esqueci a senha
            </button>
          </div>
        )}
      </div>
    </main>
  );
};

interface VerifyEmailViewProps {
  user: User;
  onVerified: (user: User) => void;
}

export const VerifyEmailView: React.FC<VerifyEmailViewProps> = ({ user, onVerified }) => {
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleConfirmCheck = async () => {
    if (!auth || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await user.reload();
      const fresh = auth.currentUser;
      if (fresh?.emailVerified) {
        await fresh.getIdToken(true);
        onVerified(fresh);
      } else {
        setMsg({ text: 'Ainda não confirmado. Verifique sua caixa de entrada e spam.', ok: false });
      }
    } catch (e) {
      setMsg({ text: authErrMsg(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await sendEmailVerification(user);
      setMsg({ text: 'E-mail reenviado.', ok: true });
    } catch (e) {
      setMsg({ text: authErrMsg(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="gate-main">
      <div className="wel lg">
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <BrandLogo size={72} />
        </div>
        <h1 style={{ fontSize: 24 }}>Confirme seu e-mail</h1>
        <p>
          Enviamos um link para <strong style={{ color: 'var(--ink)' }}>{user.email}</strong>. Abra
          o e-mail, toque no link e volte aqui.
        </p>

        {msg && <div className={msg.ok ? 'flash' : 'warn'}>{msg.text}</div>}

        <button id="in" type="button" disabled={busy} onClick={handleConfirmCheck}>
          {busy ? 'Verificando...' : 'Já confirmei'}
        </button>

        <div className="btns" style={{ justifyContent: 'center' }}>
          <button type="button" className="lk" disabled={busy} onClick={handleResend}>
            Reenviar e-mail
          </button>
          <button
            type="button"
            className="lk"
            disabled={busy}
            onClick={() => auth && void signOut(auth)}
          >
            Sair
          </button>
        </div>
      </div>
    </main>
  );
};

export const SetupMissingView: React.FC = () => (
  <main className="gate-main">
    <div className="wel lg">
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <BrandLogo size={72} />
      </div>
      <h1 style={{ fontSize: 22 }}>Falta ligar o banco</h1>
      <p>
        Abra o arquivo firebase-config.js e cole a configuração do seu projeto Firebase. Depois
        publique o app de novo.
      </p>
      <div className="warn">
        Console do Firebase &gt; Configurações do projeto &gt; Seus apps &gt; Configuração do SDK.
      </div>
    </div>
  </main>
);
