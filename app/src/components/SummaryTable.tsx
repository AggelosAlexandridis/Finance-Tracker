import { monthLabel } from '../calc';
import { monthClass, OpenMonthButton, selectMonthTitle } from './monthCells';
import type { Derived, FormatMoney, YearMonth } from '../types';

export interface Totals {
  income: number;
  expenses: number;
  loans: number;
  goals: number;
  leftover: number;
}

interface Props {
  derived: Derived;
  shown: Totals;
  upTo: YearMonth | null;
  formatMoney: FormatMoney;
  loanBalance: (yearMonth: YearMonth) => number;
  goalSaved: (yearMonth: YearMonth) => number;
  onSelectMonth: (yearMonth: YearMonth | null) => void;
  onOpenMonth: (yearMonth: YearMonth) => void;
}

export default function SummaryTable({ derived, shown, upTo, formatMoney, loanBalance, goalSaved, onSelectMonth, onOpenMonth }: Props) {
  const { timeline, summaries, schedules, goals, now } = derived;

  return (
    <div className="card table-wrap">
      <table className="overview">
        <thead>
          <tr>
            <th>Month</th>
            <th>Income</th>
            <th>Expenses</th>
            <th>Loans</th>
            <th>Goals</th>
            <th>Leftover</th>
            {schedules.length > 0 && <th>Loan balance</th>}
            {goals.length > 0 && <th>Saved in goals</th>}
          </tr>
        </thead>
        <tbody>
          {timeline.map((yearMonth) => {
            const summary = summaries[yearMonth];

            return (
              <tr
                key={yearMonth}
                className={`clickable ${monthClass(yearMonth, now, upTo)}`}
                onClick={() => onSelectMonth(yearMonth === upTo ? null : yearMonth)}
                title={selectMonthTitle(yearMonth, upTo)}
                aria-selected={yearMonth === upTo}
              >
                <td>
                  <span className="row-tight">
                    {monthLabel(yearMonth)}
                    <OpenMonthButton yearMonth={yearMonth} onOpenMonth={onOpenMonth} />
                  </span>
                </td>
                <td>{formatMoney(summary.income)}</td>
                <td>{summary.expenses ? formatMoney(summary.expenses) : '–'}</td>
                <td>{summary.loans ? formatMoney(summary.loans) : '–'}</td>
                <td>{summary.goals ? formatMoney(summary.goals) : '–'}</td>
                <td className={summary.leftover < 0 ? 'neg' : 'pos'}>
                  <strong>{formatMoney(summary.leftover)}</strong>
                </td>
                {schedules.length > 0 && <td>{formatMoney(loanBalance(yearMonth))}</td>}
                {goals.length > 0 && <td>{formatMoney(goalSaved(yearMonth))}</td>}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>{upTo ? `Until ${monthLabel(upTo)}` : 'Total'}</td>
            <td>{formatMoney(shown.income)}</td>
            <td>{formatMoney(shown.expenses)}</td>
            <td>{formatMoney(shown.loans)}</td>
            <td>{formatMoney(shown.goals)}</td>
            <td className={shown.leftover < 0 ? 'neg' : 'pos'}>{formatMoney(shown.leftover)}</td>
            {schedules.length > 0 && <td />}
            {goals.length > 0 && <td />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
