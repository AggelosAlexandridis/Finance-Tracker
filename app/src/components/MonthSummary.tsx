import { useState } from 'react';
import { goalBalance, monthLabel, roundToCents } from '../calc';
import { NumberInput } from './ui';
import type { FormatMoney, Goal, GoalStats, Summary, YearMonth } from '../types';

interface Props {
  yearMonth: YearMonth;
  summary: Summary;
  goals: GoalStats[];
  shortBy: number;
  formatMoney: FormatMoney;
  onTakeOut: (goal: Goal, amount: number) => void;
}

export default function MonthSummary({ yearMonth, summary, goals, shortBy, formatMoney, onTakeOut }: Props) {
  const sources = goals
    .map((stats) => ({ goal: stats.goal, available: goalBalance(stats, yearMonth) }))
    .filter(({ available }) => available > 0);

  return (
    <aside className="card summary">
      <h3>{monthLabel(yearMonth, true)}</h3>
      <dl>
        <div>
          <dt>Income</dt>
          <dd className="pos">{formatMoney(summary.income)}</dd>
        </div>
        <div>
          <dt>Fixed expenses</dt>
          <dd>−{formatMoney(summary.fixed)}</dd>
        </div>
        <div>
          <dt>Other expenses</dt>
          <dd>−{formatMoney(summary.oneOff)}</dd>
        </div>
        {summary.purchases > 0 && (
          <div>
            <dt>Things to buy</dt>
            <dd>−{formatMoney(summary.purchases)}</dd>
          </div>
        )}
        <div>
          <dt>Loan payments</dt>
          <dd>−{formatMoney(summary.loans)}</dd>
        </div>
        <div>
          <dt>Goal contributions</dt>
          <dd>−{formatMoney(summary.goalsIn)}</dd>
        </div>
        {summary.goalsOut > 0 && (
          <div>
            <dt>Taken from goals</dt>
            <dd className="pos">+{formatMoney(summary.goalsOut)}</dd>
          </div>
        )}
        <div className="leftover">
          <dt>Leftover</dt>
          <dd className={summary.leftover < 0 ? 'neg' : 'pos'}>{formatMoney(summary.leftover)}</dd>
        </div>
      </dl>
      {shortBy > 0 && (
        <div className="warn">
          You're planning {formatMoney(shortBy)} more than you have this month.
          <TakeFromForm
            key={`${yearMonth}:${shortBy}`}
            sources={sources}
            shortBy={shortBy}
            formatMoney={formatMoney}
            onTake={onTakeOut}
          />
        </div>
      )}
    </aside>
  );
}

interface TakeFromProps {
  sources: { goal: Goal; available: number }[];
  shortBy: number;
  formatMoney: FormatMoney;
  onTake: (goal: Goal, amount: number) => void;
}

function TakeFromForm({ sources, shortBy, formatMoney, onTake }: TakeFromProps) {
  const [goalId, setGoalId] = useState(sources[0]?.goal.id);
  const source = sources.find((option) => option.goal.id === goalId) || sources[0];
  const suggested = source ? roundToCents(Math.min(shortBy, source.available)) : 0;
  const [typed, setAmount] = useState<number | null>(suggested);
  const amount = typed ?? 0;

  if (!source) return <div className="small">None of your goals has money in it yet.</div>;

  const valid = amount > 0 && amount <= source.available + 0.005;

  const pickGoal = (id: string) => {
    const picked = sources.find((option) => option.goal.id === id);
    if (!picked) return;
    setGoalId(id);
    setAmount(roundToCents(Math.min(shortBy, picked.available)));
  };

  return (
    <div className="take-from">
      <span>Take</span>
      <NumberInput value={typed} onChange={setAmount} aria-label="Amount to take" />
      <span>from</span>
      <select value={source.goal.id} onChange={(event) => pickGoal(event.target.value)} aria-label="Goal to take from">
        {sources.map(({ goal, available }) => (
          <option key={goal.id} value={goal.id}>
            {goal.name} ({formatMoney(available)})
          </option>
        ))}
      </select>
      <button className="primary" disabled={!valid} onClick={() => onTake(source.goal, amount)}>
        Take
      </button>
      {amount > source.available + 0.005 && <span className="neg small">Only {formatMoney(source.available)} in {source.goal.name}.</span>}
    </div>
  );
}
