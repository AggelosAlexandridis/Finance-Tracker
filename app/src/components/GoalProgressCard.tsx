import { monthLabel, toNumber } from '../calc';
import { Bar } from './ui';
import type { FormatMoney, GoalStats, YearMonth } from '../types';

function deadlineNote(stats: GoalStats, deadline: YearMonth, deadlinePassed: boolean) {
  const { reachedMonth } = stats;
  if (deadlinePassed) return `missed the ${monthLabel(deadline)} deadline${reachedMonth ? `, reached ${monthLabel(reachedMonth)}` : ''}`;
  if (!reachedMonth) return 'not reached in this plan';
  if (reachedMonth <= deadline) return `on track for ${monthLabel(deadline)}`;
  return `on course to reach it ${monthLabel(reachedMonth)}, after the deadline`;
}

interface Props {
  goals: GoalStats[];
  end: YearMonth;
  rangeLabel: string;
  formatMoney: FormatMoney;
}

export default function GoalProgressCard({ goals, end, rangeLabel, formatMoney }: Props) {
  const goalRows = goals.map((stats) => {
    const { goal } = stats;
    const start = toNumber(goal.startingAmount);
    const saved = stats.rows.filter((row) => row.yearMonth <= end).at(-1)?.saved ?? start;
    const target = toNumber(goal.target);
    const reached = stats.reachedMonth && stats.reachedMonth <= end;
    const deadlinePassed = !!goal.deadline && goal.deadline <= end;
    return { stats, goal, start, saved, target, reached, deadlinePassed };
  });

  return (
    <div className="card loan-progress">
      <h3>Savings goals {rangeLabel}</h3>
      {goalRows.map(({ stats, goal, start, saved, target, reached, deadlinePassed }) => (
        <div className="loan-progress-row" key={goal.id}>
          <div className="row-between">
            <strong>
              {goal.name}{' '}
              <span className="muted small">{goal.deadline ? `· by ${monthLabel(goal.deadline)}` : '· no deadline'}</span>
            </strong>
            <span>
              <strong>{formatMoney(saved)}</strong>
              {target > 0 && <span className="muted"> of {formatMoney(target)} saved</span>}
              {reached &&
                (goal.deadline && stats.reachedMonth! > goal.deadline ? (
                  <span className="tag late loan-done" title={`The deadline was ${monthLabel(goal.deadline)}`}>
                    reached {monthLabel(stats.reachedMonth!)}, after the deadline
                  </span>
                ) : (
                  <span className="tag ok loan-done">✓ reached {monthLabel(stats.reachedMonth!)}</span>
                ))}
            </span>
          </div>
          {target > 0 && <Bar value={saved / target} />}
          <div className="muted small">
            {formatMoney(saved - start)} put in{start > 0 && <> + {formatMoney(start)} you started with</>}
            {target > 0 && !reached && <> · {formatMoney(target - saved)} to go</>}
            {target > 0 && saved > target + 0.005 && <> · {formatMoney(saved - target)} over the target</>}
            {goal.deadline && !reached && target > 0 && (
              <span className={deadlinePassed ? 'neg' : ''}>
                {' · '}
                {deadlineNote(stats, goal.deadline, deadlinePassed)}
              </span>
            )}
            {!goal.deadline && target > 0 && !reached && stats.reachedMonth && <> · on course to reach it {monthLabel(stats.reachedMonth)}</>}
          </div>
        </div>
      ))}
    </div>
  );
}
