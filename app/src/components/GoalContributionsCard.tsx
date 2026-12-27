import { useState } from 'react';
import { addMonths, goalBalanceBefore, monthLabel, roundToCents, toNumber } from '../calc';
import { Bar, NumberInput, RepeatPanel } from './ui';
import type { EditMonth, EditMonthRange, FormatMoney, Goal, GoalStats, Month, Notify, YearMonth } from '../types';

interface RowSharedProps {
  month: Month | undefined;
  yearMonth: YearMonth;
  planEnd: YearMonth;
  panel: string | null;
  onTogglePanel: (name: string) => void;
  onClosePanel: () => void;
  edit: EditMonth;
  editRange: EditMonthRange;
  formatMoney: FormatMoney;
  notify: Notify;
  shortBy: number;
  onTakeOut: (goal: Goal, amount: number) => void;
}

interface Props extends RowSharedProps {
  goals: GoalStats[];
  total: number;
}

export default function GoalContributionsCard({ goals, total, ...rowProps }: Props) {
  const { month, yearMonth, formatMoney } = rowProps;

  const isVisible = (stats: GoalStats) => {
    const { id, deadline } = stats.goal;
    const isOpen = !deadline || deadline >= yearMonth;
    return isOpen || toNumber(month?.contributions?.[id]) !== 0 || goalBalanceBefore(stats, yearMonth) > 0;
  };

  return (
    <section className="card">
      <div className="card-head">
        <h3>Goals</h3>
        <span className="total">{formatMoney(total)}</span>
      </div>
      {goals.length === 0 && <p className="muted">No goals yet. Add one in the Goals tab.</p>}
      {goals.filter(isVisible).map((stats) => (
        <GoalContributionRow key={stats.goal.id} stats={stats} {...rowProps} />
      ))}
    </section>
  );
}

interface GoalContributionRowProps extends RowSharedProps {
  stats: GoalStats;
}

function GoalContributionRow({
  stats,
  month,
  yearMonth,
  planEnd,
  panel,
  onTogglePanel,
  onClosePanel,
  edit,
  editRange,
  formatMoney,
  notify,
  shortBy,
  onTakeOut,
}: GoalContributionRowProps) {
  const { goal, target, byMonth } = stats;
  const nextYearMonth = addMonths(yearMonth, 1);

  const row = byMonth[yearMonth];
  const amount = toNumber(month?.contributions?.[goal.id]);
  const available = goalBalanceBefore(stats, yearMonth);
  const panelName = `goal:${goal.id}`;
  const takePanelName = `take:${goal.id}`;
  const repeatUntil = goal.deadline && goal.deadline < planEnd && goal.deadline >= nextYearMonth ? goal.deadline : planEnd;

  const setContribution = (newAmount: number | null) =>
    edit((draft) => {
      if (newAmount) draft.contributions[goal.id] = newAmount;
      else delete draft.contributions[goal.id];
    });

  return (
    <div className="line-block">
      <div className="goal-line">
        <div className="grow">
          <strong>{goal.name}</strong>
          <div className="muted small">
            {formatMoney(row?.saved)} of {formatMoney(target)} after this month
            {goal.deadline && ` · deadline ${monthLabel(goal.deadline)}`}
            {amount < 0 && <span className="neg"> · taking out {formatMoney(-amount)}</span>}
          </div>
          <Bar value={target && row ? row.saved / target : 0} />
        </div>
        <NumberInput value={month?.contributions?.[goal.id] ?? null} placeholder="0" onChange={setContribution} />
        <button className="icon" title="Repeat in the next months" onClick={() => onTogglePanel(panelName)}>
          ⟳
        </button>
        <button className="link small" onClick={() => onTogglePanel(takePanelName)} disabled={available <= 0} title={available > 0 ? `Up to ${formatMoney(available)} is in it` : 'Nothing saved in it yet'}>
          Take out
        </button>
      </div>
      {panel === takePanelName && (
        <TakeOutPanel
          goal={goal}
          available={available}
          suggested={Math.min(available, shortBy || available)}
          formatMoney={formatMoney}
          onApply={(value) => onTakeOut(goal, value)}
          onClose={onClosePanel}
        />
      )}
      {panel === panelName && (
        <RepeatPanel
          from={nextYearMonth}
          planEnd={repeatUntil}
          actionLabel="Apply"
          onClose={onClosePanel}
          onApply={(until) => {
            editRange(nextYearMonth, until, (draft) => {
              if (amount) draft.contributions[goal.id] = amount;
              else delete draft.contributions[goal.id];
            });
            notify(`${goal.name}: ${formatMoney(amount)} a month until ${monthLabel(until)}`);
            onClosePanel();
          }}
        >
          Put <strong>{formatMoney(amount)}</strong> into {goal.name} every month from {monthLabel(nextYearMonth)}
          <span className="muted"> (replaces what's planned in those months)</span>
        </RepeatPanel>
      )}
    </div>
  );
}

interface TakeOutProps {
  goal: Goal;
  available: number;
  suggested: number;
  formatMoney: FormatMoney;
  onApply: (amount: number) => void;
  onClose: () => void;
}

function TakeOutPanel({ goal, available, suggested, formatMoney, onApply, onClose }: TakeOutProps) {
  const [typed, setAmount] = useState<number | null>(roundToCents(suggested));
  const amount = typed ?? 0;

  const valid = amount > 0 && amount <= available + 0.005;

  return (
    <div className="repeat-panel">
      <div className="row-tight wrap">
        Take
        <NumberInput value={typed} onChange={setAmount} aria-label="Amount to take out" autoFocus />
        out of <strong>{goal.name}</strong> to spend this month
        <span className="muted">({formatMoney(available)} in it)</span>
      </div>
      {amount > available + 0.005 && <span className="neg small">There's only {formatMoney(available)} in it.</span>}
      <div className="row">
        <span className="grow" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!valid} onClick={() => onApply(amount)}>
          Take out
        </button>
      </div>
    </div>
  );
}
