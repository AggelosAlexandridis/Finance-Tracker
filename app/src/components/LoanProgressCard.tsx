import { monthLabel, toNumber } from '../calc';
import { Bar } from './ui';
import type { FormatMoney, LoanSchedule, YearMonth } from '../types';

interface Props {
  schedules: LoanSchedule[];
  end: YearMonth;
  rangeLabel: string;
  formatMoney: FormatMoney;
}

export default function LoanProgressCard({ schedules, end, rangeLabel, formatMoney }: Props) {
  const loanRows = schedules.map((schedule) => {
    const rows = schedule.rows.filter((row) => row.yearMonth <= end);
    const principal = toNumber(schedule.loan.principal);
    const balance = rows.at(-1)?.closing ?? principal;
    const paid = rows.reduce((total, row) => total + row.payment, 0);
    const interest = rows.reduce((total, row) => total + row.interest, 0);
    const paidOff = Math.max(0, Math.min(principal, principal - balance));
    const done = schedule.payoffMonth && schedule.payoffMonth <= end;
    return { schedule, principal, balance, paid, interest, paidOff, done, started: schedule.loan.startMonth <= end };
  });

  return (
    <div className="card loan-progress">
      <h3>Loans {rangeLabel}</h3>
      {loanRows.map(({ schedule, principal, balance, paid, interest, paidOff, done, started }) => (
        <div className="loan-progress-row" key={schedule.loan.id}>
          <div className="row-between">
            <strong>{schedule.loan.name}</strong>
            <span>
              <strong>{formatMoney(paidOff)}</strong> <span className="muted">of {formatMoney(principal)} paid off</span>
              {done && <span className="tag ok loan-done">✓ paid off {monthLabel(schedule.payoffMonth!)}</span>}
            </span>
          </div>
          <Bar value={principal ? paidOff / principal : 0} />
          <div className="muted small">
            {started ? (
              <>
                {formatMoney(paid)} paid in total
                {interest > 0.005 && <> ({formatMoney(paid - interest)} off the balance + {formatMoney(interest)} interest)</>}
                {!done && <> · {formatMoney(balance)} still owed</>}
              </>
            ) : (
              `Starts ${monthLabel(schedule.loan.startMonth)}`
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
