import { useState, type FormEvent } from 'react';
import { signIn } from '../api';
import type { User } from '../types';

interface Props {
  onSignedIn: (user: User) => void;
  username?: string;
  hasUnsaved?: boolean;
}

export default function Login({ onSignedIn, username: initialUsername = '', hasUnsaved }: Props) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password || busy) return;

    setBusy(true);
    setError(null);
    const result = await signIn(username, password, remember);
    setBusy(false);

    if ('user' in result) return onSignedIn(result.user);
    setError(result.error);
    setPassword('');
  };

  return (
    <div className="login-page">
      <form className="card form login-card" onSubmit={submit}>
        <div className="brand login-brand">💶 Tracker</div>
        <p className="muted small">
          {hasUnsaved ? 'Your sign-in ended. Sign in again to save your latest changes.' : 'Sign in to open your plans.'}
        </p>
        <label className="field">
          <span>Username</span>
          <input
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={!initialUsername}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus={!!initialUsername}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!error || undefined}
          />
        </label>
        <label className="row-tight login-remember">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          Remember me for 30 days
        </label>
        {error && (
          <p className="neg small" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={!username.trim() || !password || busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted small">
          {remember ? "You'll stay signed in on this device for 30 days after you last use it." : "You'll be signed out after 12 hours without use."}
        </p>
      </form>
    </div>
  );
}
