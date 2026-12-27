import { useRef, useState, type FormEvent } from 'react';
import { addMonths, monthLabel, monthsBetween, toNumber, createId } from '../calc';
import { NumberInput, RepeatPanel } from './ui';
import type { EditMonth, FormatMoney, IncomeLine, Plan, Summary, UpdatePlan, YearMonth } from '../types';

interface Props {
  data: Plan;
  yearMonth: YearMonth;
  summary: Summary;
  edit: EditMonth;
  update: UpdatePlan;
  formatMoney: FormatMoney;
  planEnd: YearMonth;
}

export default function IncomeCard({ data, yearMonth, summary, edit, update, formatMoney, planEnd }: Props) {
  const month = data.months[yearMonth] || {};
  const otherIncomes = month.incomes || [];

  const [newName, setNewName] = useState('');
  const [newAmount, setNewAmount] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);

  const nameRef = useRef<HTMLInputElement>(null);

  const setMainIncome = (income: number | null) =>
    edit((draft) => {
      if (income == null) delete draft.income;
      else draft.income = income;
    });

  const addIncome = (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim() && !newAmount) return;

    edit((draft) => (draft.incomes ??= []).push({ id: createId(), name: newName.trim() || 'Other income', amount: newAmount || 0 }));
    setNewName('');
    setNewAmount(null);
    setFormKey((key) => key + 1);
    nameRef.current?.focus();
  };

  const editIncome = (id: string, change: (line: IncomeLine) => unknown) =>
    edit((draft) => {
      const line = draft.incomes?.find((other) => other.id === id);
      if (line) change(line);
    });

  const removeIncome = (id: string) => edit((draft) => (draft.incomes = draft.incomes?.filter((other) => other.id !== id)));

  const repeatIncome = (line: IncomeLine, until: YearMonth) =>
    update((plan) => {
      const sameName = (other: IncomeLine) => other.name.trim().toLowerCase() === line.name.trim().toLowerCase();
      for (const target of monthsBetween(addMonths(yearMonth, 1), until)) {
        const incomes = ((plan.months[target] ??= {}).incomes ??= []);
        const existing = incomes.find(sameName);
        if (existing) existing.amount = line.amount;
        else incomes.push({ id: createId(), name: line.name, amount: line.amount });
      }
    });

  return (
    <section className="card">
      <div className="card-head">
        <h3>Income</h3>
        <span className="total pos">{formatMoney(summary.income)}</span>
      </div>

      <div className="sub-head">
        <span>
          Main income <span className="muted">· {formatMoney(summary.mainIncome)}</span>
        </span>
      </div>
      <div className="row">
        <NumberInput value={month.income ?? null} placeholder={String(toNumber(data.settings.defaultIncome))} onChange={setMainIncome} />
        {month.income != null ? (
          <button className="link" onClick={() => setMainIncome(null)}>
            Reset to default ({formatMoney(data.settings.defaultIncome)})
          </button>
        ) : (
          <span className="muted small">Using your default monthly income. Type to change it for this month only.</span>
        )}
      </div>

      <div className="sub-head">
        <span>
          Other income <span className="muted">· {formatMoney(summary.otherIncome)}</span>
        </span>
      </div>
      {otherIncomes.length > 0 ? (
        <ul className="lines">
          {otherIncomes.map((line) => (
            <IncomeRow
              key={line.id}
              line={line}
              yearMonth={yearMonth}
              planEnd={planEnd}
              formatMoney={formatMoney}
              onEdit={(change) => editIncome(line.id, change)}
              onRemove={() => removeIncome(line.id)}
              onRepeat={(until) => repeatIncome(line, until)}
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">No other income this month, e.g. a side job, rent or a bonus.</p>
      )}

      <form className="add-line" onSubmit={addIncome}>
        <input ref={nameRef} placeholder="Income name, e.g. Freelance" value={newName} onChange={(event) => setNewName(event.target.value)} />
        <NumberInput key={formKey} placeholder="Amount" value={newAmount} onChange={setNewAmount} />
        <button type="submit" className="primary">
          Add
        </button>
      </form>
    </section>
  );
}

interface IncomeRowProps {
  line: IncomeLine;
  yearMonth: YearMonth;
  planEnd: YearMonth;
  formatMoney: FormatMoney;
  onEdit: (change: (line: IncomeLine) => unknown) => void;
  onRemove: () => void;
  onRepeat: (until: YearMonth) => void;
}

function IncomeRow({ line, yearMonth, planEnd, formatMoney, onEdit, onRemove, onRepeat }: IncomeRowProps) {
  const [repeating, setRepeating] = useState(false);
  const nextYearMonth = addMonths(yearMonth, 1);

  return (
    <li className="exp">
      <div className="exp-main">
        <input className="name" value={line.name} onChange={(event) => onEdit((draft) => (draft.name = event.target.value))} />
        <NumberInput value={line.amount} onChange={(amount) => onEdit((draft) => (draft.amount = amount ?? 0))} />
        <button className="icon" title="Copy it to the next months" onClick={() => setRepeating(!repeating)} disabled={nextYearMonth > planEnd}>
          ⟳
        </button>
        <button className="icon del" title="Remove" onClick={onRemove}>
          ×
        </button>
      </div>
      {repeating && (
        <RepeatPanel
          from={nextYearMonth}
          planEnd={planEnd}
          actionLabel="Copy"
          onApply={(until) => {
            onRepeat(until);
            setRepeating(false);
          }}
          onClose={() => setRepeating(false)}
        >
          Copy <strong>{line.name}</strong> ({formatMoney(line.amount)}) to every month from {monthLabel(nextYearMonth)}. A month that already has
          an income with this name gets this amount.
        </RepeatPanel>
      )}
    </li>
  );
}
