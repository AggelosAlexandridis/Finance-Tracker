import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addUser, changePassword, deleteUser, getSession, listUsers, rejectedKey, resetPassword, signOut, type Session } from '../api';
import type { Notify, User } from '../types';
import { useConfirm } from './ConfirmDialog';
import { Field } from './ui';

const MIN_PASSWORD = 8;

interface AccountProps {
  user: User;
  notify: Notify;
  saveNow: () => Promise<boolean>;
}

export function Account({ user, notify, saveNow }: AccountProps) {
  const confirm = useConfirm();

  const [session, setSession] = useState<Session | null>(null);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    getSession().then(setSession, () => {});
  }, []);

  const leave = async (everywhere: boolean) => {
    if (everywhere && !(await confirm('Sign out on every device, including this one?', { confirmLabel: 'Sign out everywhere' }))) return;

    const saved = await saveNow();
    const hasUnsavedChanges = !saved || localStorage.getItem(rejectedKey(user.id)) != null;
    const message = "This browser has changes that aren't on the server. Signing out deletes them.\n\nSign out anyway?";
    if (hasUnsavedChanges && !(await confirm(message, { confirmLabel: 'Delete and sign out', danger: true }))) return;

    const error = await signOut(user.id, everywhere);
    if (error) notify(`Not signed out. ${error}`, false);
  };

  return (
    <section className="card">
      <h3>Account</h3>
      <p className="muted small">
        Signed in as <strong className="text">{user.username}</strong>
        {session?.signedIn && (session.remember ? ' on this device for 30 days after you last use it' : ' on this device until 12 hours without use')}. Signing
        out also removes the copy of your plans saved in this browser.
      </p>
      <div className="row">
        <button onClick={() => setChanging(!changing)}>Change password</button>
        <button onClick={() => leave(false)}>Sign out</button>
        <button onClick={() => leave(true)} title="For example if you lost a phone">
          Sign out everywhere
        </button>
      </div>
      {changing && (
        <PasswordForm
          askCurrent
          onSubmit={(current, password) => changePassword(user.id, current, password)}
          onDone={() => {
            setChanging(false);
            notify('Password changed. Your other devices were signed out.', false);
          }}
          onCancel={() => setChanging(false)}
        />
      )}
    </section>
  );
}

interface PasswordFormProps {
  askCurrent?: boolean;
  onSubmit: (current: string, password: string) => Promise<string | null>;
  onDone: () => void;
  onCancel: () => void;
}

function PasswordForm({ askCurrent, onSubmit, onDone, onCancel }: PasswordFormProps) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const message = await onSubmit(current, password);
    setBusy(false);
    if (message) setError(message);
    else onDone();
  };

  return (
    <form className="form account-form" onSubmit={submit}>
      <div className="form-grid">
        {askCurrent && (
          <Field label="Current password">
            <input type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} autoFocus />
          </Field>
        )}
        <Field label="New password" hint={`At least ${MIN_PASSWORD} characters`}>
          <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus={!askCurrent} />
        </Field>
      </div>
      {error && (
        <p className="neg small" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={busy || password.length < MIN_PASSWORD || (askCurrent && !current)}>
          Save password
        </button>
      </div>
    </form>
  );
}

export function People({ user, notify }: { user: User; notify: Notify }) {
  const confirm = useConfirm();

  const [users, setUsers] = useState<User[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [resetting, setResetting] = useState<number | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listUsers(user.id).then(
        (list) => {
          setUsers(list);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [user.id],
  );

  useEffect(() => {
    load();
  }, [load]);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const message = await addUser(user.id, username, password);
    setError(message);
    if (message) return;

    notify(`Added ${username.trim().toLowerCase()}. Give them the password so they can sign in.`, false);
    setUsername('');
    setPassword('');
    load();
  };

  const remove = async (person: User) => {
    const ok = await confirm(`Delete the account "${person.username}" with all its plans and version history?\n\nYou can't undo this.`, {
      confirmLabel: 'Delete account',
      danger: true,
    });
    if (!ok) return;
    const message = await deleteUser(user.id, person.id);
    notify(message ?? `Deleted the account ${person.username}`, false);
    load();
  };

  return (
    <section className="card">
      <h3>People</h3>
      <p className="muted small">Everyone here has their own plans. Nobody can see anyone else's in the app, not even you.</p>
      {failed && <p className="warn">Couldn't load the accounts. Is the server reachable?</p>}

      {users?.map((person) => (
        <div className="line-block person" key={person.id}>
          <div className="row">
            <strong>{person.username}</strong>
            {person.admin && <span className="tag">admin</span>}
            {person.id === user.id && <span className="muted small">you</span>}
            <span className="grow" />
            {person.id !== user.id && (
              <>
                <button className="link small" onClick={() => setResetting(resetting === person.id ? null : person.id)}>
                  Set new password
                </button>
                <button className="danger" onClick={() => remove(person)}>
                  Delete
                </button>
              </>
            )}
          </div>
          {resetting === person.id && (
            <PasswordForm
              onSubmit={(_, next) => resetPassword(user.id, person.id, next)}
              onDone={() => {
                setResetting(null);
                notify(`New password set for ${person.username}. They were signed out everywhere.`, false);
              }}
              onCancel={() => setResetting(null)}
            />
          )}
        </div>
      ))}

      <form className="form account-form" onSubmit={add}>
        <div className="form-grid">
          <Field label="Username">
            <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" autoCapitalize="none" placeholder="e.g. maria" />
          </Field>
          <Field label="Password" hint={`At least ${MIN_PASSWORD} characters. They can change it after signing in.`}>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        {error && (
          <p className="neg small" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="primary" disabled={!username.trim() || password.length < MIN_PASSWORD}>
            Add person
          </button>
        </div>
      </form>
    </section>
  );
}
