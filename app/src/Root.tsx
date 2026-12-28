import { useCallback, useEffect, useState } from 'react';
import App from './App';
import { getSession, lastUser, rememberUser } from './api';
import Login from './components/Login';
import type { User } from './types';

type State = { page: 'loading' | 'login' | 'offline' } | { page: 'app'; user: User };

export default function Root() {
  const [state, setState] = useState<State>({ page: 'loading' });

  const open = useCallback((user: User) => {
    rememberUser(user);
    setState({ page: 'app', user });
  }, []);

  const check = useCallback(async () => {
    setState({ page: 'loading' });
    try {
      const session = await getSession();
      if (session.user) open(session.user);
      else setState({ page: 'login' });
    } catch {
      const user = lastUser();
      if (user) open(user);
      else setState({ page: 'offline' });
    }
  }, [open]);

  useEffect(() => {
    check();
  }, [check]);

  if (state.page === 'loading') return <div className="loading">Loading…</div>;
  if (state.page === 'login') return <Login onSignedIn={open} />;
  if (state.page !== 'app') {
    return (
      <div className="login-page">
        <div className="card form login-card">
          <div className="brand login-brand">💶 Tracker</div>
          <p>Can't reach the server.</p>
          <button className="primary" onClick={check}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  return <App key={state.user.id} user={state.user} onUserChange={open} />;
}
