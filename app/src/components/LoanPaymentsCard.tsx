import { addMonths, monthLabel, toNumber } from '../calc';
import { NumberInput, RepeatPanel } from './ui';
import type { EditMonth, EditMonthRange, FormatMoney, LoanSchedule, Month, Notify, YearMonth } from '../types';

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
}

interface Props extends RowSharedProps {
  schedules: LoanSchedule[];
  total: number;
}

export default function LoanPaymentsCard({ schedules, total, ...rowProps }: Props) {
  const activeSchedules = schedules.filter((schedule) => rowProps.yearMonth >= schedule.loan.startMonth);

  return (
    <section className="card">
      <div className="card-head">
        <h3>Loan payments</h3>
        <span className="total">{rowProps.formatMoney(total)}</span>
      </div>
      {schedules.length === 0 && <p className="muted">No loans yet. Add one in the Loans tab.</p>}
      {schedules.length > 0 && activeSchedules.length === 0 && <p className="muted">No loan is active in this month.</p>}
      {activeSchedules.map((schedule) => (
        <LoanPaymentRow key={schedule.loan.id} schedule={schedule} {...rowProps} />
      ))}
    </section>
  );
}

interface LoanPaymentRowProps extends RowSharedProps {
  schedule: LoanSchedule;
}

function LoanPaymentRow({ schedule, month, yearMonth, planEnd, panel, onTogglePanel, onClosePanel, edit, editRange, formatMoney, notify }: LoanPaymentRowProps) {
  const { loan, byAmount, installment, byMonth } = schedule;
  const nextYearMonth = addMonths(yearMonth, 1);

  const row = byMonth[yearMonth];
  const planned = row?.installments || 0;
  const paidOff = row && row.opening <= 0.005;
  const panelName = `loan:${loan.id}`;
  const plannedText = byAmount ? formatMoney(planned) : `${planned} installment${planned === 1 ? '' : 's'}`;

  const setPayment = (value: number | null) =>
    edit((draft) => {
      const payment = Math.max(0, toNumber(value));
      if (payment) draft.loanPayments[loan.id] = payment;
      else delete draft.loanPayments[loan.id];
    });

  return (
    <div className="line-block">
      <div className="loan-line">
        <div className="grow">
          <strong>{loan.name}</strong>
          <div className="muted small">
            {byAmount ? 'any amount' : `${formatMoney(installment)} per installment`} · balance {formatMoney(row?.opening)}
          </div>
        </div>
        {paidOff ? (
          <span className="tag ok">Paid off</span>
        ) : byAmount ? (
          <NumberInput
            value={month?.loanPayments?.[loan.id] ?? null}
            placeholder="0"
            onChange={setPayment}
            aria-label={`Amount paid to ${loan.name}`}
          />
        ) : (
          <div className="stepper">
            <button onClick={() => setPayment(planned - 1)} disabled={planned <= 0}>
              −
            </button>
            <NumberInput integer value={planned} onChange={setPayment} aria-label="Installments" />
            <button onClick={() => setPayment(planned + 1)}>+</button>
          </div>
        )}
        <div className="right">
          <div>{formatMoney(row?.payment)}</div>
          {row && !paidOff && (
            <div className="muted small">
              {row.payment > 0 && row.closing <= 0 ? 'clears the loan 🎉' : `→ ${formatMoney(row.closing)} left`}
            </div>
          )}
        </div>
        {!paidOff && (
          <button className="icon" title="Repeat in the next months" onClick={() => onTogglePanel(panelName)}>
            ⟳
          </button>
        )}
      </div>
      {panel === panelName && (
        <RepeatPanel
          from={nextYearMonth}
          planEnd={planEnd}
          actionLabel="Apply"
          onClose={onClosePanel}
          onApply={(until) => {
            editRange(nextYearMonth, until, (draft) => {
              if (planned) draft.loanPayments[loan.id] = planned;
              else delete draft.loanPayments[loan.id];
            });
            notify(`${loan.name}: ${plannedText} a month until ${monthLabel(until)}`);
            onClosePanel();
          }}
        >
          Pay <strong>{plannedText}</strong> {byAmount ? 'to' : 'of'} {loan.name} every month from {monthLabel(nextYearMonth)}
          <span className="muted"> (replaces what's planned in those months)</span>
        </RepeatPanel>
      )}
    </div>
  );
}
