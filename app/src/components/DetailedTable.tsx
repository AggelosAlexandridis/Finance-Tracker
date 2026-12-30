import { expenseAmount, fixedForMonth, goalBalance, monthLabel, roundToCents, toNumber } from '../calc';
import { monthClass, OpenMonthButton, selectMonthTitle } from './monthCells';
import type { Derived, FormatMoney, Plan, Summary, YearMonth } from '../types';

type ByMonth = Record<YearMonth, number>;

interface Row {
  key: string;
  label: string;
  byMonth: ByMonth;
  fixed?: boolean;
}

type Rows = Map<string, Row>;

function addTo(rowsByKey: Rows, key: string, label: string, yearMonth: YearMonth, amount: number, extra: { fixed?: boolean } = {}) {
  const row: Row = rowsByKey.get(key) ?? { key, label, byMonth: {}, ...extra };
  rowsByKey.set(key, row);
  row.byMonth[yearMonth] = (row.byMonth[yearMonth] || 0) + amount;
}

function expenseRows(data: Plan, { timeline, paymentsByMonth }: Derived) {
  const rowsByKey = new Map() as Rows;
  const nameKey = (name: string) => `expense:${(name || '').trim().toLowerCase()}`;

  for (const yearMonth of timeline) {
    for (const { fixedExpense, skipped } of fixedForMonth(data, yearMonth)) {
      if (!skipped) addTo(rowsByKey, nameKey(fixedExpense.name), fixedExpense.name, yearMonth, expenseAmount(fixedExpense), { fixed: true });
    }
    for (const expense of data.months[yearMonth]?.expenses || []) {
      addTo(rowsByKey, nameKey(expense.name), expense.name || 'Expense', yearMonth, expenseAmount(expense), { fixed: !!expense.fromRecurring });
    }
    for (const { purchase, amount } of paymentsByMonth[yearMonth] || []) addTo(rowsByKey, `purchase:${purchase.id}`, purchase.name, yearMonth, amount);
  }

  return [...rowsByKey.values()].filter((row) => Object.values(row.byMonth).some((amount) => amount)).sort((first, second) => Number(!!second.fixed) - Number(!!first.fixed));
}

function incomeRows(data: Plan, timeline: YearMonth[]) {
  const rowsByKey = new Map() as Rows;
  for (const yearMonth of timeline) {
    for (const line of data.months[yearMonth]?.incomes || []) addTo(rowsByKey, `income:${line.name.trim().toLowerCase()}`, line.name || 'Other income', yearMonth, toNumber(line.amount));
  }
  return [...rowsByKey.values()].filter((row) => Object.values(row.byMonth).some((amount) => amount));
}

interface Props {
  data: Plan;
  derived: Derived;
  formatMoney: FormatMoney;
  upTo: YearMonth | null;
  end: YearMonth;
  onSelectMonth: (yearMonth: YearMonth | null) => void;
  onOpenMonth: (yearMonth: YearMonth) => void;
}

interface RowOptions {
  className?: string;
  atEnd?: boolean;
  tone?: boolean;
}

export default function DetailedTable({ data, derived, formatMoney, upTo, end, onSelectMonth, onOpenMonth }: Props) {
  const { timeline, summaries, schedules, goals, now } = derived;
  const counted = timeline.slice(0, timeline.indexOf(end) + 1);

  const expenses = expenseRows(data, derived);
  const otherIncomes = incomeRows(data, timeline);

  const loanPayments = schedules.map((schedule) => ({
    key: `loan:${schedule.loan.id}`,
    label: schedule.loan.name,
    byMonth: Object.fromEntries(timeline.map((yearMonth) => [yearMonth, schedule.byMonth[yearMonth]?.payment || 0])),
  }));

  const goalContributions = data.goals.map((goal) => ({
    key: `goal:${goal.id}`,
    label: goal.name,
    byMonth: Object.fromEntries(timeline.map((yearMonth) => [yearMonth, toNumber(data.months[yearMonth]?.contributions?.[goal.id])])),
  }));

  let runningLeftover = 0;
  const leftoverSoFar = Object.fromEntries(timeline.map((yearMonth) => [yearMonth, (runningLeftover = roundToCents(runningLeftover + summaries[yearMonth].leftover))]));

  const loanBalances = schedules.map((schedule) => ({
    key: `balance:${schedule.loan.id}`,
    label: `${schedule.loan.name} still owed`,
    byMonth: Object.fromEntries(
      timeline.filter((yearMonth) => yearMonth >= schedule.loan.startMonth).map((yearMonth) => [yearMonth, schedule.byMonth[yearMonth]?.closing ?? schedule.endBalance]),
    ),
  }));

  const goalBalances = goals.map((stats) => ({
    key: `saved:${stats.goal.id}`,
    label: `${stats.goal.name} saved`,
    byMonth: Object.fromEntries(timeline.map((yearMonth) => [yearMonth, goalBalance(stats, yearMonth)])),
  }));

  const totalOf = (byMonth: ByMonth) => counted.reduce((total, yearMonth) => total + (byMonth[yearMonth] || 0), 0);
  const summaryRow = (field: keyof Summary) => Object.fromEntries(timeline.map((yearMonth) => [yearMonth, summaries[yearMonth][field]]));
  const amount = (value: number | undefined) => (value ? formatMoney(value) : '');

  const renderRow = ({ key, label, byMonth, fixed }: Row, { className = '', atEnd = false, tone }: RowOptions = {}) => (
    <tr key={key} className={className}>
      <th scope="row">
        {label}
        {fixed && <span className="muted small"> · fixed</span>}
      </th>
      {timeline.map((yearMonth) => {
        const value = byMonth[yearMonth];
        const toneClass = tone && value != null ? (value < 0 ? 'neg' : 'pos') : '';
        return (
          <td key={yearMonth} className={`${monthClass(yearMonth, now, upTo)} ${toneClass}`}>
            {amount(value)}
          </td>
        );
      })}
      <td className="total-col">{atEnd ? amount(byMonth[end]) : amount(totalOf(byMonth))}</td>
    </tr>
  );

  const renderSectionHead = (title: string) => (
    <tr key={`${title}-head`} className="section-head">
      <th scope="rowgroup">{title}</th>
      <td colSpan={timeline.length + 1} />
    </tr>
  );

  const renderSection = (title: string, rows: Row[], totalField: keyof Summary) =>
    rows.length > 0 && [
      renderSectionHead(title),
      ...rows.map((row) => renderRow(row)),
      rows.length > 1 && renderRow({ key: `${title}-total`, label: `Total ${title.toLowerCase()}`, byMonth: summaryRow(totalField) }, { className: 'subtotal' }),
    ];

  return (
    <div className="card table-wrap detailed-wrap">
      <table className="detailed">
        <thead>
          <tr>
            <th scope="col" className="corner">
              {upTo ? `Totals until ${monthLabel(upTo)}` : 'Click a month for totals up to it'}
            </th>
            {timeline.map((yearMonth) => (
              <th
                key={yearMonth}
                scope="col"
                className={`clickable ${monthClass(yearMonth, now, upTo)}`}
                onClick={() => onSelectMonth(yearMonth === upTo ? null : yearMonth)}
                title={selectMonthTitle(yearMonth, upTo)}
                aria-selected={yearMonth === upTo}
              >
                <span className="row-tight">
                  {monthLabel(yearMonth)}
                  <OpenMonthButton yearMonth={yearMonth} onOpenMonth={onOpenMonth} />
                </span>
              </th>
            ))}
            <th scope="col" className="total-col">
              {upTo ? `Until ${monthLabel(upTo)}` : 'Total'}
            </th>
          </tr>
        </thead>
        <tbody>
          {otherIncomes.length === 0
            ? renderRow({ key: 'income', label: 'Income', byMonth: summaryRow('income') }, { className: 'income-row' })
            : renderSection('Income', [{ key: 'main-income', label: 'Main income', byMonth: summaryRow('mainIncome') }, ...otherIncomes], 'income')}
          {renderSection('Expenses', expenses, 'expenses')}
          {renderSection('Loans', loanPayments, 'loans')}
          {renderSection('Goals', goalContributions, 'goals')}
          {renderSectionHead('Result')}
          {renderRow({ key: 'out', label: 'Total going out', byMonth: Object.fromEntries(timeline.map((yearMonth) => [yearMonth, summaries[yearMonth].income - summaries[yearMonth].leftover])) })}
          {renderRow({ key: 'leftover', label: 'Leftover', byMonth: summaryRow('leftover') }, { className: 'leftover-row', tone: true })}
          {renderRow({ key: 'leftover-so-far', label: 'Leftover so far', byMonth: leftoverSoFar }, { atEnd: true, tone: true })}
          {(loanBalances.length > 0 || goalBalances.length > 0) && (
            renderSectionHead('Balances at the end of each month')
          )}
          {loanBalances.map((row) => renderRow(row, { atEnd: true }))}
          {goalBalances.map((row) => renderRow(row, { atEnd: true }))}
        </tbody>
      </table>
    </div>
  );
}
