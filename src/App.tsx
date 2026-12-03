import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { localStore, supabase, supabaseStore } from './lib/store';
import { Tracker } from './Tracker';

const local = localStore();

export function App() {
  if (!supabase) return <Tracker store={local} />;
  return <AuthGate />;
}

function AuthGate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const store = useMemo(() => supabaseStore(supabase!), []);

  useEffect(() => {
    supabase!.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase!.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <div className="center muted">불러오는 중…</div>;
  if (!session) return <Login />;
  return (
    <Tracker
      store={store}
      userLabel={session.user.email ?? ''}
      onLogout={() => supabase!.auth.signOut()}
    />
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (mode: 'in' | 'up') => {
    setBusy(true);
    setMsg('');
    const { error, data } =
      mode === 'in'
        ? await supabase!.auth.signInWithPassword({ email, password })
        : await supabase!.auth.signUp({ email, password });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up' && !data.session) setMsg('가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요.');
  };

  return (
    <form
      className="login"
      onSubmit={(e) => {
        e.preventDefault();
        run('in');
      }}
    >
      <h1>출퇴근 기록</h1>
      <input type="email" placeholder="이메일" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input
        type="password"
        placeholder="비밀번호 (6자 이상)"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={6}
      />
      <button type="submit" disabled={busy}>로그인</button>
      <button type="button" className="link" disabled={busy || !email || password.length < 6} onClick={() => run('up')}>
        처음이면 가입하기
      </button>
      {msg && <p className="msg">{msg}</p>}
    </form>
  );
}
