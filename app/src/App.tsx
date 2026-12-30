import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { derive, currentYearMonth } from './calc';
import { useTrackerData } from './store';
import { useTheme } from './theme';
import type { Doc, FormatMoney, Plan, PlanData, UpdatePlan, User } from './types';
import PlanSwitcher from './components/PlanSwitcher';
import MonthView from './components/MonthView';
import Overview from './components/Overview';
import FixedView from './components/FixedView';
import LoansView from './components/LoansView';
import GoalsView from './components/GoalsView';
import PurchasesView from './components/PurchasesView';
import SettingsView from './components/SettingsView';
import Login from './components/Login';

const TABS: [string, string][] = [
  ['overview', 'Overview'],
  ['month', 'Months'],
  ['fixed', 'Fixed expenses'],
  ['purchases', 'To buy'],
  ['loans', 'Loans'],
  ['goals', 'Goals'],
  ['settings', 'Settings'],
];

const THEMES = [
  ['light', '☀️', 'Light'],
  ['auto', 'Auto', 'Follow system'],
  ['dark', '🌙', 'Dark'],
];

const STATUS = {
  loading: ['', 'Loading…'],
  saving: ['', 'Saving…'],
  saved: ['ok', 'Saved'],
  local: ['warn', 'Saved in this browser only'],
  conflict: ['warn', 'Reloaded newer data'],
  error: ['warn', 'Server refused to save, kept in this browser'],
};

function makeFormatter(currency: string | undefined): FormatMoney {
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat('en-IE', { style: 'currency', currency: currency || 'EUR' });
  } catch {
    formatter = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
  }
  return (amount) => formatter.format(Math.abs(amount || 0) < 0.005 ? 0 : amount || 0);
}

function tabFromHash() {
  const hash = location.hash.slice(1);
  return TABS.some(([key]) => key === hash) ? hash : null;
}

function isTextField(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  return target instanceof HTMLInputElement && target.type !== 'checkbox' && target.type !== 'radio';
}

export default function App({ user, onUserChange }: { user: User; onUserChange: (user: User) => void }) {
  const { data: doc, status, epoch, update: updateDoc, replace: replaceDoc, dismissConflict, undo, redo, canUndo, canRedo, needsLogin, signedIn, saveNow } = useTrackerData(user.id);
  const [theme, setTheme] = useTheme();

  const [planId, setPlanId] = useState<string | null>(null);
  const [tab, setTabState] = useState(() => tabFromHash() || 'overview');
  const [selectedMonth, setSelectedMonth] = useState(currentYearMonth());
  const [toast, setToast] = useState<{ text: string; undoable: boolean } | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shortcuts = useRef({ doUndo: () => {}, doRedo: () => {} });

  const now = currentYearMonth();
  const data = doc ? doc.plans.find((candidate) => candidate.id === planId) || doc.plans[0] : null;
  const activeId = data?.id;

  const derived = useMemo(() => (data ? derive(data, now) : null), [data, now]);

  const formatMoney = useMemo(() => makeFormatter(data?.settings.currency), [data?.settings.currency]);

  const update = useCallback<UpdatePlan>(
    (mutate) =>
      updateDoc((draft) => {
        const plan = draft.plans.find((candidate) => candidate.id === activeId) || draft.plans[0];
        mutate(plan, draft);
      }),
    [updateDoc, activeId],
  );

  const replace = useCallback(
    (planData: PlanData) =>
      updateDoc((draft) => {
        const index = Math.max(0, draft.plans.findIndex((candidate) => candidate.id === activeId));
        const { id, name, createdAt } = draft.plans[index];
        draft.plans[index] = { ...planData, id, name, createdAt };
      }),
    [updateDoc, activeId],
  );

  const setTab = (key: string) => {
    setTabState(key);
    history.replaceState(null, '', `#${key}`);
  };

  const notify = (text: string, undoable = true) => {
    clearTimeout(toastTimer.current);
    setToast({ text, undoable });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  };

  const showStep = (result: { previous: Doc; next: Doc } | null, verb: string) => {
    if (!result) return;
    const unchanged = (plan: Plan) => JSON.stringify(plan) === JSON.stringify(result.previous.plans.find((candidate) => candidate.id === plan.id));
    const changed = result.next.plans.find((plan) => !unchanged(plan));
    if (changed && changed.id !== activeId) {
      setPlanId(changed.id);
      notify(`${verb} in ${changed.name}`, false);
    } else notify(verb, false);
  };

  const doUndo = () => showStep(undo(), 'Undone');

  const doRedo = () => showStep(redo(), 'Redone');

  shortcuts.current = { doUndo, doRedo };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        shortcuts.current.doUndo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        shortcuts.current.doRedo();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onHash = () => {
      const hashTab = tabFromHash();
      if (hashTab) setTabState(hashTab);
    };

    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (needsLogin) return <Login username={user.username} onSignedIn={(next) => (next.id === user.id ? signedIn() : onUserChange(next))} hasUnsaved={!!doc} />;
  if (!doc || !data || !derived) return <div className="loading">Loading…</div>;

  const [tone, label] = STATUS[status];
  const props = { data, update, derived, formatMoney, notify };
  const planProps = { doc, plan: data, updateDoc, setPlanId, notify, now };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">💶 Tracker</div>
        <PlanSwitcher {...planProps} />
        <nav className="tabs">
          {TABS.map(([key, title]) => (
            <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {title}
            </button>
          ))}
        </nav>
        <div className="tools">
          <button className="tool" onClick={doUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
            ↶<span className="hide-sm"> Undo</span>
          </button>
          <button className="tool" onClick={doRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
            ↷
          </button>
          <div className="theme-switch" role="group" aria-label="Theme">
            {THEMES.map(([key, icon, title]) => (
              <button key={key} className={theme === key ? 'active' : ''} onClick={() => setTheme(key)} title={title} aria-pressed={theme === key}>
                {icon}
              </button>
            ))}
          </div>
        </div>
        <div className={`status ${tone}`} title={status === 'local' ? 'Server unreachable. Retrying every few seconds.' : label}>
          <span className="status-dot" />
          <span className={tone === 'warn' ? '' : 'hide-sm'}>{label}</span>
        </div>
      </header>

      <main key={`${epoch}-${activeId}`}>
        {status === 'conflict' && (
          <div className="warn banner">
            <span>
              This data was changed in another tab or device, so the latest version has been loaded. Your last change here
              wasn't saved. Please make it again.
            </span>
            <button onClick={dismissConflict}>OK</button>
          </div>
        )}
        {tab === 'month' && <MonthView {...props} selected={selectedMonth} onSelect={setSelectedMonth} onManageFixed={() => setTab('fixed')} onNavigate={setTab} />}
        {tab === 'overview' && (
          <Overview
            {...props}
            onOpenMonth={(yearMonth) => {
              setSelectedMonth(yearMonth);
              setTab('month');
            }}
          />
        )}
        {tab === 'fixed' && <FixedView {...props} />}
        {tab === 'purchases' && <PurchasesView {...props} />}
        {tab === 'loans' && <LoansView {...props} />}
        {tab === 'goals' && <GoalsView {...props} />}
        {tab === 'settings' && <SettingsView {...props} user={user} doc={doc} replace={replace} replaceDoc={replaceDoc} saveNow={saveNow} status={status} />}
      </main>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undoable && canUndo && (
            <button
              onClick={() => {
                setToast(null);
                doUndo();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
