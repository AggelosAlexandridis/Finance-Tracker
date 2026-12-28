import { useEffect, useState } from 'react';
import { monthLabel, roundToCents, toNumber } from '../calc';
import DetailedTable from './DetailedTable';
import GoalProgressCard from './GoalProgressCard';
import LoanProgressCard from './LoanProgressCard';
import SummaryTable, { type Totals } from './SummaryTable';
import { Stat } from './ui';
import type { Derived, ViewProps, YearMonth } from '../types';

function sumSummaries(summaries: Derived['summaries'], months: YearMonth[]) {
  const total: Totals = { income: 0, expenses: 0, loans: 0, goals: 0, leftover: 0 };
  for (const yearMonth of months) {
    const summary = summaries[yearMonth];
    total.income += summary.income;
    total.expenses += summary.expenses;
    total.loans += summary.loans;
    total.goals += summary.goals;
    total.leftover += summary.leftover;
  }
  total.leftover = roundToCents(total.leftover);
  return total;
}

export default function Overview({ data, derived, formatMoney, onOpenMonth }: ViewProps & { onOpenMonth: (yearMonth: YearMonth) => void }) {
  const [selectedMonth, setSelectedMonth] = useState<YearMonth | null>(null);
  const [detailed, setDetailed] = useState(() => localStorage.getItem('tracker-overview') !== 'summary');

  const showDetailed = (on: boolean) => {
    setDetailed(on);
    localStorage.setItem('tracker-overview', on ? 'detailed' : 'summary');
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setSelectedMonth(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { timeline, summaries, schedules, goals } = derived;
  const last = timeline.at(-1)!;
  const upTo = selectedMonth && timeline.includes(selectedMonth) ? selectedMonth : null;
  const end = upTo || last;
  const span = timeline.indexOf(end) + 1;
  const rangeLabel = upTo ? `until ${monthLabel(upTo)}` : `by ${monthLabel(last)}`;

  const totals = sumSummaries(summaries, timeline);
  const shown = upTo ? sumSummaries(summaries, timeline.slice(0, span)) : totals;
  const negativeMonths = timeline.filter((yearMonth) => summaries[yearMonth].leftover < 0);

  const loanBalance = (yearMonth: YearMonth) =>
    schedules.reduce((total, schedule) => {
      if (yearMonth < schedule.loan.startMonth) return total;
      return total + (schedule.byMonth[yearMonth]?.closing ?? schedule.endBalance);
    }, 0);

  const goalSaved = (yearMonth: YearMonth) => goals.reduce((total, stats) => total + (stats.byMonth[yearMonth]?.saved ?? toNumber(stats.goal.startingAmount)), 0);

  return (
    <div>
      <div className="view-head">
        <h2>Overview</h2>
        <div className="overview-range">
          <span className="muted">
            {monthLabel(timeline[0])} to {monthLabel(end)} · {span} month{span > 1 ? 's' : ''}
            {upTo && <> (of {timeline.length})</>}
          </span>
          {upTo ? (
            <button className="link-btn" onClick={() => setSelectedMonth(null)}>
              Show all months
            </button>
          ) : (
            <span className="muted small hide-sm">· click a month to see the totals up to it</span>
          )}
        </div>
        <div className="segmented" role="group" aria-label="Overview layout">
          <button className={detailed ? 'active' : ''} aria-pressed={detailed} onClick={() => showDetailed(true)}>
            Detailed
          </button>
          <button className={detailed ? '' : 'active'} aria-pressed={!detailed} onClick={() => showDetailed(false)}>
            Summary
          </button>
        </div>
      </div>

      <div className={`stats cards-stats ${upTo ? 'stats-until' : ''}`}>
        <Stat label={upTo ? `Income until ${monthLabel(upTo)}` : 'Total income'} value={formatMoney(shown.income)} tone="pos" />
        <Stat label={upTo ? `Expenses until ${monthLabel(upTo)}` : 'Total expenses'} value={formatMoney(shown.expenses)} />
        <Stat label="Paid to loans" value={formatMoney(shown.loans)} />
        <Stat label="Put into goals" value={formatMoney(shown.goals)} />
        <Stat label="Spare cash (leftover)" value={formatMoney(shown.leftover)} tone={shown.leftover < 0 ? 'neg' : 'pos'} />
        {schedules.length > 0 && <Stat label={`Loans left after ${monthLabel(end)}`} value={formatMoney(loanBalance(end))} tone="neg" />}
        {goals.length > 0 && <Stat label={`In goals by ${monthLabel(end)}`} value={formatMoney(goalSaved(end))} tone="pos" />}
      </div>

      {!detailed && schedules.length > 0 && <LoanProgressCard schedules={schedules} end={end} rangeLabel={rangeLabel} formatMoney={formatMoney} />}
      {!detailed && goals.length > 0 && <GoalProgressCard goals={goals} end={end} rangeLabel={rangeLabel} formatMoney={formatMoney} />}

      {negativeMonths.length > 0 && (
        <p className="warn">
          ⚠️ {negativeMonths.length} month{negativeMonths.length > 1 ? 's go' : ' goes'} negative:{' '}
          {negativeMonths.map((yearMonth) => monthLabel(yearMonth)).join(', ')}
        </p>
      )}

      {detailed ? (
        <DetailedTable data={data} derived={derived} formatMoney={formatMoney} upTo={upTo} end={end} onSelectMonth={setSelectedMonth} onOpenMonth={onOpenMonth} />
      ) : (
        <SummaryTable
          derived={derived}
          shown={shown}
          upTo={upTo}
          formatMoney={formatMoney}
          loanBalance={loanBalance}
          goalSaved={goalSaved}
          onSelectMonth={setSelectedMonth}
          onOpenMonth={onOpenMonth}
        />
      )}
    </div>
  );
}
