import { useState } from 'react';
import MonthPicker from './MonthPicker';
import { addMonths, cloneItems, createId, isYearMonth, monthLabel, monthsBetween, pruneFixedLinks } from '../calc';
import { useConfirm } from './ConfirmDialog';
import type { Notify, UpdatePlan, YearMonth } from '../types';

const PARTS: ['expenses' | 'loans' | 'goals' | 'income', string][] = [
  ['expenses', 'Expenses (this month only, plus skipped/edited fixed ones)'],
  ['loans', 'Loan payments'],
  ['goals', 'Goal contributions'],
  ['income', 'Income'],
];

interface CopyMonthProps {
  yearMonth: YearMonth;
  planEnd: YearMonth;
  update: UpdatePlan;
  notify: Notify;
  onClose: () => void;
}

export default function CopyMonthPanel({ yearMonth, planEnd, update, notify, onClose }: CopyMonthProps) {
  const confirm = useConfirm();

  const nextYearMonth = addMonths(yearMonth, 1);

  const [from, setFrom] = useState(nextYearMonth);
  const [until, setUntil] = useState(planEnd > nextYearMonth ? planEnd : nextYearMonth);
  const [parts, setParts] = useState({ expenses: true, loans: true, goals: true, income: true });

  const targets = monthsBetween(from, until).filter((target) => target !== yearMonth);
  const targetsText = `${targets.length} month${targets.length === 1 ? '' : 's'}`;
  const valid = isYearMonth(from) && isYearMonth(until) && targets.length > 0 && Object.values(parts).some(Boolean);

  const apply = async () => {
    if (!(await confirm(`Copy ${monthLabel(yearMonth)} into ${targetsText}? This replaces what's there for the parts you ticked.`, { confirmLabel: 'Copy' }))) return;

    update((plan) => {
      const source = plan.months[yearMonth] || {};
      for (const target of targets) {
        const draft = (plan.months[target] ??= {});
        if (parts.income) {
          if (source.income != null) draft.income = source.income;
          else delete draft.income;
          draft.incomes = (source.incomes || []).map((line) => ({ ...line, id: createId() }));
        }
        if (parts.expenses) {
          const copies = (source.expenses || [])
            .filter((expense) => !expense.split)
            .map((expense) => ({ ...expense, id: createId(), items: cloneItems(expense.items) }));
          draft.expenses = [...(draft.expenses || []).filter((expense) => expense.split), ...copies];
          draft.skipRecurring = { ...(source.skipRecurring || {}) };
        }
        if (parts.loans) draft.loanPayments = { ...(source.loanPayments || {}) };
        if (parts.goals) draft.contributions = { ...(source.contributions || {}) };
      }
      pruneFixedLinks(plan);
    });
    notify(`Copied ${monthLabel(yearMonth)} into ${targetsText}`);
    onClose();
  };

  return (
    <div className="card repeat-panel copy-panel">
      <div className="repeat-text">
        Copy <strong>from {monthLabel(yearMonth, true)}</strong> <strong>into</strong> the months below. Their ticked parts are replaced by{' '}
        {monthLabel(yearMonth)}'s. Fixed expenses are already in every month, so they don't need copying.
      </div>
      <div className="checks">
        {PARTS.map(([key, label]) => (
          <label key={key} className="row-tight">
            <input type="checkbox" checked={parts[key]} onChange={(event) => setParts({ ...parts, [key]: event.target.checked })} /> {label}
          </label>
        ))}
      </div>
      <div className="row">
        <span className="row-tight">
          into months from{' '}
          <MonthPicker
            value={from}
            label="Copy into months from"
            onChange={(month) => {
              setFrom(month);
              if (until < month) setUntil(month);
            }}
          />
        </span>
        <span className="row-tight">
          until <MonthPicker value={until} min={from} onChange={setUntil} label="Until" />
        </span>
        {until !== planEnd && planEnd >= from && (
          <button className="link small" onClick={() => setUntil(planEnd)}>
            end of plan
          </button>
        )}
        <span className="grow" />
        <button onClick={onClose}>Cancel</button>
        <button className="primary" disabled={!valid} onClick={apply}>
          Copy to {targetsText}
        </button>
      </div>
    </div>
  );
}
