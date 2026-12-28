import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { copyPlan, derive, emptyPlan, monthLabel } from '../calc';
import { useConfirm } from './ConfirmDialog';
import type { Doc, Notify, Plan, UpdateDoc, YearMonth } from '../types';

type Mode = 'new' | 'rename';
type Submit = (values: { name: string; source: string | null }) => void;

interface Props {
  doc: Doc;
  plan: Plan;
  updateDoc: UpdateDoc;
  setPlanId: (id: string) => void;
  notify: Notify;
  now: YearMonth;
}

export default function PlanSwitcher({ doc, plan, updateDoc, setPlanId, notify, now }: Props) {
  const confirm = useConfirm();

  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<{ mode: Mode; target: Plan } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ target: Plan; x: number; y: number } | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) setContextMenu(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
      else if (!(event.target as Element).closest('.plan-context')) setContextMenu(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const summaries = useMemo(() => {
    const byPlan: Record<string, string> = {};
    if (!open) return byPlan;

    for (const listedPlan of doc.plans) {
      try {
        const derived = derive(listedPlan, now);
        const spare = derived.timeline.reduce((total, yearMonth) => total + derived.summaries[yearMonth].leftover, 0);
        const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: listedPlan.settings.currency || 'EUR', maximumFractionDigits: 0 });
        byPlan[listedPlan.id] = `${monthLabel(derived.timeline[0])} – ${monthLabel(derived.timeline.at(-1)!)} · spare cash ${money.format(spare)}`;
      } catch {
        byPlan[listedPlan.id] = '';
      }
    }
    return byPlan;
  }, [open, doc, now]);

  const switchTo = (id: string) => {
    setPlanId(id);
    setOpen(false);
  };

  const openDialog = (mode: Mode, target = plan) => {
    setOpen(false);
    setDialog({ mode, target });
  };

  const openContextMenu = (event: ReactMouseEvent, target: Plan) => {
    event.preventDefault();
    setContextMenu({ target, x: event.clientX, y: event.clientY });
  };

  const create: Submit = ({ name, source }) => {
    const sourcePlan = doc.plans.find((listedPlan) => listedPlan.id === source);
    const newPlan = sourcePlan ? copyPlan(sourcePlan, name) : emptyPlan(name, plan);
    updateDoc((draft) => draft.plans.push(newPlan));
    setPlanId(newPlan.id);
    setDialog(null);
    notify(sourcePlan ? `Created "${name}" as a copy of "${sourcePlan.name}"` : `Created empty plan "${name}"`);
  };

  const duplicate = (target = plan) => {
    setOpen(false);
    create({ name: uniqueName(doc, `${target.name} (copy)`), source: target.id });
  };

  const rename: Submit = ({ name }) => {
    updateDoc((draft) => {
      const renamed = draft.plans.find((listedPlan) => listedPlan.id === dialog?.target.id);
      if (renamed) renamed.name = name;
    });
    setDialog(null);
  };

  const makePrimary = (target = plan) => {
    updateDoc((draft) => {
      const index = draft.plans.findIndex((listedPlan) => listedPlan.id === target.id);
      draft.plans.unshift(...draft.plans.splice(index, 1));
    });
    setOpen(false);
    notify(`"${target.name}" is now your primary plan and opens first`);
  };

  const remove = async (target = plan) => {
    if (doc.plans.length < 2) return;
    setOpen(false);
    if (!(await confirm(`Delete the plan "${target.name}" and everything in it?`, { confirmLabel: 'Delete plan', danger: true }))) return;
    updateDoc((draft) => {
      draft.plans = draft.plans.filter((listedPlan) => listedPlan.id !== target.id);
    });
    const other = doc.plans.find((listedPlan) => listedPlan.id !== target.id);
    if (target.id === plan.id && other) setPlanId(other.id);
    notify(`Deleted plan "${target.name}"`);
  };

  return (
    <div className="plan-switch" ref={menuRef}>
      <button className={`plan-button ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title="Switch plan">
        <span className="plan-label">Plan</span>
        <span className="plan-name">{plan.name}</span>
        <span className="caret-down">▾</span>
      </button>

      {open && (
        <div className="plan-menu" role="menu">
          <div className="plan-menu-title">Your plans</div>
          {doc.plans.map((listedPlan) => (
            <button
              key={listedPlan.id}
              role="menuitemradio"
              aria-checked={listedPlan.id === plan.id}
              className={`plan-item ${listedPlan.id === plan.id ? 'active' : ''}`}
              onClick={() => switchTo(listedPlan.id)}
              onContextMenu={(event) => openContextMenu(event, listedPlan)}
              title="Right-click for more"
            >
              <span className="check">{listedPlan.id === plan.id ? '✓' : ''}</span>
              <span className="grow">
                <span className="plan-item-name">
                  {listedPlan.name}
                  {listedPlan.id === doc.plans[0].id && <span className="tag primary-tag">Primary</span>}
                </span>
                <span className="plan-item-sub">{summaries[listedPlan.id]}</span>
              </span>
            </button>
          ))}
          <div className="plan-menu-sep" />
          <button className="plan-action" onClick={() => openDialog('new')}>
            + New plan…
          </button>
          <button className="plan-action" onClick={() => duplicate()}>
            ⧉ Duplicate “{plan.name}”
          </button>
          {plan.id !== doc.plans[0].id && (
            <button className="plan-action" onClick={() => makePrimary()}>
              ★ Make “{plan.name}” the primary plan
            </button>
          )}
          <button className="plan-action" onClick={() => openDialog('rename')}>
            ✎ Rename “{plan.name}”
          </button>
          <button className="plan-action danger" onClick={() => remove()} disabled={doc.plans.length < 2} title={doc.plans.length < 2 ? 'You need at least one plan' : ''}>
            🗑 Delete “{plan.name}”
          </button>
        </div>
      )}

      {open && contextMenu && (
        <div className="plan-menu plan-context" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
          <div className="plan-menu-title">{contextMenu.target.name}</div>
          <button className="plan-action" onClick={() => duplicate(contextMenu.target)}>
            ⧉ Duplicate
          </button>
          {contextMenu.target.id !== doc.plans[0].id && (
            <button className="plan-action" onClick={() => makePrimary(contextMenu.target)}>
              ★ Make primary
            </button>
          )}
          <button className="plan-action" onClick={() => openDialog('rename', contextMenu.target)}>
            ✎ Rename
          </button>
          <button
            className="plan-action danger"
            onClick={() => remove(contextMenu.target)}
            disabled={doc.plans.length < 2}
            title={doc.plans.length < 2 ? 'You need at least one plan' : ''}
          >
            🗑 Delete
          </button>
        </div>
      )}

      {dialog && (
        <PlanDialog mode={dialog.mode} doc={doc} plan={dialog.target} onCancel={() => setDialog(null)} onSubmit={dialog.mode === 'new' ? create : rename} />
      )}
    </div>
  );
}

function uniqueName(doc: Doc, name: string) {
  const taken = new Set(doc.plans.map((listedPlan) => listedPlan.name));
  if (!taken.has(name)) return name;
  
  let suffix = 2;
  while (taken.has(`${name} ${suffix}`)) suffix++;
  return `${name} ${suffix}`;
}

interface PlanDialogProps {
  mode: Mode;
  doc: Doc;
  plan: Plan;
  onCancel: () => void;
  onSubmit: Submit;
}

function PlanDialog({ mode, doc, plan, onCancel, onSubmit }: PlanDialogProps) {
  const isNew = mode === 'new';
  const [name, setName] = useState(isNew ? uniqueName(doc, `Plan ${String.fromCharCode(65 + doc.plans.length)}`) : plan.name);
  const [source, setSource] = useState(isNew ? plan.id : null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const valid = name.trim().length > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) onSubmit({ name: name.trim(), source });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <form className="modal card form" onSubmit={submit} role="dialog" aria-label={isNew ? 'New plan' : 'Rename plan'}>
        <h3>{isNew ? 'New plan' : 'Rename plan'}</h3>
        <label className="field">
          <span className="field-label">Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} autoFocus onFocus={(event) => event.target.select()} />
        </label>
        {isNew && (
          <div className="field">
            <span className="field-label">Start from</span>
            <div className="start-options">
              <label className={`start-option ${source === '' ? 'selected' : ''}`}>
                <input type="radio" name="src" checked={source === ''} onChange={() => setSource('')} />
                <span>
                  <strong>Empty plan</strong>
                  <span className="muted small">Start from scratch</span>
                </span>
              </label>
              {doc.plans.map((listedPlan) => (
                <label key={listedPlan.id} className={`start-option ${source === listedPlan.id ? 'selected' : ''}`}>
                  <input type="radio" name="src" checked={source === listedPlan.id} onChange={() => setSource(listedPlan.id)} />
                  <span>
                    <strong>Copy of “{listedPlan.name}”</strong>
                    <span className="muted small">Everything in it, ready to change</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="form-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {isNew ? 'Create plan' : 'Rename'}
          </button>
        </div>
      </form>
    </div>
  );
}
