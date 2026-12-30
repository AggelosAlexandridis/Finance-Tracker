import { useRef, useState, type ChangeEvent } from 'react';
import MonthPicker from './MonthPicker';
import { emptyPlan, hasContent, isYearMonth, monthLabel, normalize } from '../calc';
import { Field, NumberInput } from './ui';
import { rejectedKey, userFetch } from '../api';
import { useConfirm } from './ConfirmDialog';
import { Account, People } from './AccountCards';
import type { Doc, Notify, PlanData, Settings, User, ViewProps } from '../types';

const HISTORY_PAGE_SIZE = 25;

const formatDateTime = (date: string) => new Date(date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

interface Props extends ViewProps {
  user: User;
  doc: Doc;
  replace: (plan: PlanData) => void;
  replaceDoc: (doc: unknown) => void;
  saveNow: () => Promise<boolean>;
  status: string;
}

export default function SettingsView({ user, data, doc, update, replace, replaceDoc, saveNow, status, notify }: Props) {
  const confirm = useConfirm();

  const fileRef = useRef<HTMLInputElement>(null);

  const settings = data.settings;
  
  const updateSettings = (changes: Partial<Settings>) => update((plan) => Object.assign(plan.settings, changes));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const importJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && Array.isArray(parsed.plans) && parsed.plans.length) {
        const names = parsed.plans.map((plan: { name: string }) => plan.name).join(', ');
        if (!(await confirm(`This backup has ${parsed.plans.length} plan(s): ${names}.\n\nReplace ALL your plans with it?`, { confirmLabel: 'Replace all', danger: true }))) return;
        replaceDoc(parsed);
        notify('Backup imported (all plans)');
      } else if (parsed && typeof parsed === 'object' && parsed.settings) {
        if (!(await confirm(`Replace the contents of the plan "${data.name}" with this backup?`, { confirmLabel: 'Replace', danger: true }))) return;
        replace(normalize(parsed));
        notify(`Backup imported into "${data.name}"`);
      } else {
        throw new Error('This is not a tracker backup file.');
      }
    } catch (error) {
      notify(`Import failed: ${(error as Error).message}`, false);
    }
  };

  const reset = async () => {
    if (!(await confirm(`Empty the plan "${data.name}"? Its months, fixed expenses, things to buy, loans and goals are deleted. Your other plans are not touched.`, { confirmLabel: 'Empty plan', danger: true }))) return;
    replace(emptyPlan(data.name, data));
    notify(`Emptied "${data.name}"`);
  };

  const hidden = Object.entries(data.months)
    .filter(([yearMonth, month]) => (yearMonth < settings.startMonth || yearMonth > settings.endMonth) && hasContent(month))
    .map(([yearMonth]) => yearMonth)
    .sort();

  return (
    <div>
      <div className="view-head">
        <h2>Settings</h2>
      </div>

      <div className="cards">
        <section className="card form">
          <h3>Budget</h3>
          <div className="form-grid">
            <Field label="Default monthly income" hint="Used for every month unless you change it in that month">
              <NumberInput value={settings.defaultIncome} onChange={(defaultIncome) => updateSettings({ defaultIncome: defaultIncome ?? 0 })} />
            </Field>
            <Field label="Currency" hint="3-letter code, e.g. EUR, USD, GBP">
              <input value={settings.currency} maxLength={3} onChange={(event) => updateSettings({ currency: event.target.value.toUpperCase() })} />
            </Field>
            <Field group label="Show months from">
              <MonthPicker
                value={settings.startMonth}
                label="Show months from"
                onChange={(month) =>
                  isYearMonth(month) &&
                  update((plan) => {
                    plan.settings.startMonth = month;
                    if (plan.settings.endMonth < month) plan.settings.endMonth = month;
                  })
                }
              />
            </Field>
            <Field group label="Until" hint="The last month of your plan">
              <MonthPicker value={settings.endMonth} min={settings.startMonth} label="Until" onChange={(endMonth) => isYearMonth(endMonth) && updateSettings({ endMonth })} />
            </Field>
          </div>
          {hidden.length > 0 && (
            <p className="muted small">
              {hidden.length} month{hidden.length > 1 ? 's' : ''} outside this range still {hidden.length > 1 ? 'have' : 'has'} data
              ({hidden.map((yearMonth) => monthLabel(yearMonth)).join(', ')}). Nothing is deleted. Widen the range to see them.
            </p>
          )}
        </section>

        <section className="card">
          <h3>Data</h3>
          <p className="muted">
            {status === 'local'
              ? '⚠️ The server is unreachable. Changes are saved in this browser only and will sync when the server is back.'
              : '✓ Data is saved in the database on the server (every version is kept, see Version history below) and cached in this browser.'}
          </p>
          <div className="row">
            <button onClick={exportJson}>⬇ Export backup (all plans)</button>
            <button onClick={() => fileRef.current?.click()}>⬆ Import backup</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importJson} />
          </div>
        </section>

        <Account user={user} notify={notify} saveNow={saveNow} />
        {user.admin && <People user={user} notify={notify} />}
        <UnsavedChange userId={user.id} replaceDoc={replaceDoc} notify={notify} />
        <VersionHistory userId={user.id} replaceDoc={replaceDoc} notify={notify} />

        <section className="card">
          <h3>Danger zone</h3>
          <button className="danger" onClick={reset}>
            Empty this plan ({data.name})
          </button>
          <p className="muted small">To delete a whole plan, use the plan menu at the top.</p>
        </section>
      </div>
    </div>
  );
}

interface RestoreProps {
  userId: number;
  replaceDoc: (doc: unknown) => void;
  notify: Notify;
}

function UnsavedChange({ userId, replaceDoc, notify }: RestoreProps) {
  const confirm = useConfirm();

  const [saved, setSaved] = useState<{ at: string; data: Doc } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(rejectedKey(userId)) || 'null');
    } catch {
      return null;
    }
  });

  if (!saved?.data?.plans) return null;

  const when = formatDateTime(saved.at);

  const forget = () => {
    localStorage.removeItem(rejectedKey(userId));
    setSaved(null);
  };

  const restore = async () => {
    if (!(await confirm(`Replace all plans with the version from this browser (${when})?\n\nYou can undo this.`, { confirmLabel: 'Bring it back' }))) return;
    replaceDoc(saved.data);
    forget();
    notify(`Brought back the change from ${when}`);
  };

  return (
    <section className="card">
      <h3>Unsaved change in this browser</h3>
      <p className="muted small">
        On {when} this browser had a version that didn't reach the server (newer data from elsewhere was loaded instead). Plans in it:{' '}
        {saved.data.plans.map((plan) => plan.name).join(', ')}.
      </p>
      <div className="row">
        <button onClick={restore}>Bring it back</button>
        <button onClick={forget}>Discard</button>
      </div>
    </section>
  );
}

interface Version {
  id: number;
  rev: number | null;
  saved_at: string;
  note: string | null;
  plans: string[];
}

interface HistoryState {
  open: boolean;
  loading: boolean;
  error: string | null;
  total: number;
  versions: Version[];
}

function VersionHistory({ userId, replaceDoc, notify }: RestoreProps) {
  const confirm = useConfirm();

  const [state, setState] = useState<HistoryState>({ open: false, loading: false, error: null, total: 0, versions: [] });

  const load = async (offset = 0) => {
    setState((current) => ({ ...current, open: true, loading: true, error: null }));
    try {
      const response = await userFetch(userId, `/api/history?limit=${HISTORY_PAGE_SIZE}&offset=${offset}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { total, versions } = await response.json();
      setState((current) => ({ ...current, loading: false, total, versions: offset ? [...current.versions, ...versions] : versions }));
    } catch {
      setState((current) => ({ ...current, loading: false, error: "Couldn't load the history. Is the server reachable?" }));
    }
  };

  const restore = async (version: Version) => {
    const when = formatDateTime(version.saved_at);
    if (!(await confirm(`Restore all plans to how they were on ${when}?\n\nYou can undo this.`, { confirmLabel: 'Restore' }))) return;

    try {
      const response = await userFetch(userId, `/api/history/${version.id}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      replaceDoc(await response.json());
      notify(`Restored the version from ${when}`);
      setTimeout(() => load(), 1500);
    } catch {
      notify("Couldn't load that version.", false);
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h3>Version history</h3>
          <p className="muted small">
            Every save is kept: all versions for 7 days, then one per hour for 90 days, then one per day.
          </p>
        </div>
        {!state.open && <button onClick={() => load()}>Show versions</button>}
      </div>
      {state.open && (
        <>
          {state.error && <p className="warn">{state.error}</p>}
          {state.versions.length > 0 && (
            <div className="table-wrap">
              <table className="history">
                <thead>
                  <tr>
                    <th>Saved</th>
                    <th>Plans</th>
                    <th>Version</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {state.versions.map((version, index) => (
                    <tr key={version.id}>
                      <td>
                        {new Date(version.saved_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        {version.note && <div className="muted small">{version.note}</div>}
                      </td>
                      <td className="muted">{version.plans.join(', ')}</td>
                      <td className="muted">{version.rev ?? '–'}</td>
                      <td>{index === 0 ? <span className="tag">current</span> : <button className="link" onClick={() => restore(version)}>Restore</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="row">
            {state.loading && <span className="muted small">Loading…</span>}
            {!state.loading && state.versions.length < state.total && (
              <button onClick={() => load(state.versions.length)}>Show older ({state.total - state.versions.length} more)</button>
            )}
            {!state.loading && (
              <button className="link" onClick={() => load()}>
                Refresh
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
