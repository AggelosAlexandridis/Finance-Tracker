import { useState, type FormEvent } from 'react';
import MonthPicker from './MonthPicker';
import { isYearMonth, monthLabel, toNumber, createId } from '../calc';
import { Bar, Field, NumberInput, Stat } from './ui';
import { useConfirm } from './ConfirmDialog';
import type { FormatMoney, Goal, GoalStats, ViewProps, YearMonth } from '../types';

export default function GoalsView({ update, derived, formatMoney, notify }: ViewProps) {
  const confirm = useConfirm();

  const [editing, setEditing] = useState<string | null>(null);

  const { goals, now } = derived;

  const save = (goal: Goal) => {
    update((plan) => {
      const index = plan.goals.findIndex((other) => other.id === goal.id);
      if (index >= 0) plan.goals[index] = goal;
      else plan.goals.push(goal);
    });
    setEditing(null);
  };

  const remove = async (goal: Goal) => {
    if (!(await confirm(`Delete goal "${goal.name}" and all its planned contributions?`, { confirmLabel: 'Delete', danger: true }))) return;
    update((plan) => {
      plan.goals = plan.goals.filter((other) => other.id !== goal.id);
      for (const month of Object.values(plan.months)) if (month.contributions) delete month.contributions[goal.id];
    });
    notify(`Deleted ${goal.name}`);
  };

  return (
    <div>
      <div className="view-head">
        <h2>Goals</h2>
        {editing !== 'new' && (
          <button className="primary" onClick={() => setEditing('new')}>
            + Add goal
          </button>
        )}
      </div>

      {editing === 'new' && <GoalForm onSave={save} onCancel={() => setEditing(null)} />}

      {goals.length === 0 && editing !== 'new' && (
        <p className="empty">No goals yet. Add one, e.g. "Savings: €3,000 by June", then plan contributions in the Months tab.</p>
      )}

      <div className="cards">
        {goals.map((stats) =>
          editing === stats.goal.id ? (
            <GoalForm key={stats.goal.id} initial={stats.goal} onSave={save} onCancel={() => setEditing(null)} />
          ) : (
            <GoalCard key={stats.goal.id} stats={stats} formatMoney={formatMoney} now={now} onEdit={() => setEditing(stats.goal.id)} onDelete={() => remove(stats.goal)} />
          ),
        )}
      </div>
    </div>
  );
}

function statusLine(stats: GoalStats, formatMoney: FormatMoney) {
  const { goal } = stats;

  switch (stats.status) {
    case 'reached':
      return { tone: 'ok', text: '🎉 Reached!' };
    case 'on-track':
      return goal.deadline
        ? { tone: 'ok', text: `On track: your plan gets you to ${formatMoney(stats.atDeadline)} by ${monthLabel(goal.deadline, true)}.` }
        : { tone: 'ok', text: `Your plan reaches it in ${monthLabel(stats.reachedMonth!, true)}.` };
    case 'behind':
      return {
        tone: 'warn',
        text: `You're ${formatMoney(stats.shortfall)} short by ${monthLabel(goal.deadline!, true)}. Add about ${formatMoney(stats.extraPerMonth)} a month for the next ${stats.monthsLeft} month${stats.monthsLeft > 1 ? 's' : ''} to catch up.`,
      };
    case 'missed':
      return { tone: 'bad', text: `The deadline has passed. You were ${formatMoney(stats.shortfall)} short.` };
    case 'projected':
      return { tone: '', text: `At your average of ${formatMoney(stats.averagePerMonth)} a month, you'd reach it around ${monthLabel(stats.estimatedMonth!, true)}.` };
    default:
      return { tone: '', text: 'Plan some contributions in the Months tab to see a projection.' };
  }
}

interface GoalCardProps {
  stats: GoalStats;
  formatMoney: FormatMoney;
  now: YearMonth;
  onEdit: () => void;
  onDelete: () => void;
}

function GoalCard({ stats, formatMoney, now, onEdit, onDelete }: GoalCardProps) {
  const [open, setOpen] = useState(false);

  const { goal } = stats;
  const status = statusLine(stats, formatMoney);
  const planned = goal.deadline ? stats.atDeadline : stats.total;
  const contributions = stats.rows.filter((row) => row.contribution !== 0);

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{goal.name}</h3>
          <div className="muted small">
            Target {formatMoney(stats.target)} · {goal.deadline ? `by ${monthLabel(goal.deadline, true)}` : 'no deadline'}
            {toNumber(goal.startingAmount) > 0 && ` · started with ${formatMoney(goal.startingAmount)}`}
          </div>
        </div>
        <div className="actions">
          <button onClick={onEdit}>Edit</button>
          <button className="danger" onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>

      <div className="stats">
        <Stat label={`Saved by ${monthLabel(now)}`} value={formatMoney(stats.savedToDate)} />
        <Stat label={goal.deadline ? `Planned by ${monthLabel(goal.deadline)}` : 'Planned in total'} value={formatMoney(planned)} />
        <Stat label="Still needed" value={formatMoney(Math.max(0, stats.target - planned))} tone={stats.status === 'behind' ? 'neg' : ''} />
      </div>

      <Bar big value={stats.target ? stats.savedToDate / stats.target : 0} planned={stats.target ? planned / stats.target : 0} />
      <div className="legend muted small">
        <span className="dot fill" /> saved so far <span className="dot planned" /> planned
      </div>

      <p className={`note ${status.tone}`}>{status.text}</p>

      {contributions.length > 0 && (
        <>
          <button className="link" onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Show'} contributions ({contributions.length})
          </button>
          {open && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Contribution</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {contributions.map((row) => (
                    <tr key={row.yearMonth} className={row.yearMonth === now ? 'current' : ''}>
                      <td>{monthLabel(row.yearMonth)}</td>
                      <td className={row.contribution < 0 ? 'neg' : ''}>{row.contribution < 0 ? `${formatMoney(-row.contribution)} taken out` : formatMoney(row.contribution)}</td>
                      <td>{formatMoney(row.saved)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function GoalForm({ initial, onSave, onCancel }: { initial?: Goal; onSave: (goal: Goal) => void; onCancel: () => void }) {
  const [form, setForm] = useState<Goal>(() => initial ?? { id: createId(), name: '', target: null, deadline: '', startingAmount: null });

  const updateForm = (changes: Partial<Goal>) => setForm((current) => ({ ...current, ...changes }));
  const valid = form.name.trim() && toNumber(form.target) > 0 && (!form.deadline || isYearMonth(form.deadline));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    onSave({
      ...form,
      name: form.name.trim(),
      target: toNumber(form.target),
      deadline: form.deadline || null,
      startingAmount: toNumber(form.startingAmount) || 0,
    });
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{initial ? 'Edit goal' : 'New goal'}</h3>
      <div className="form-grid">
        <Field label="Name">
          <input value={form.name} onChange={(event) => updateForm({ name: event.target.value })} placeholder="e.g. Savings" autoFocus />
        </Field>
        <Field label="Target amount">
          <NumberInput value={form.target} onChange={(target) => updateForm({ target })} placeholder="3000" />
        </Field>
        <Field group label="Deadline (optional)" hint="Reach the target by the end of this month">
          <MonthPicker value={form.deadline || null} onChange={(deadline) => updateForm({ deadline })} onClear={() => updateForm({ deadline: null })} clearLabel="No deadline" label="Deadline" />
        </Field>
        <Field label="Already saved" hint="Amount you already have toward it">
          <NumberInput value={form.startingAmount} onChange={(startingAmount) => updateForm({ startingAmount })} placeholder="0" />
        </Field>
      </div>
      <div className="form-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!valid}>
          Save goal
        </button>
      </div>
    </form>
  );
}
