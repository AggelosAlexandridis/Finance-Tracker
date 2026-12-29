import { useState, type FormEvent } from 'react';
import MonthPicker from './MonthPicker';
import { addMonths, fixedInstallment, isYearMonth, loanPaymentDates, monthLabel, toNumber, projectPayoff, createId, roundToCents } from '../calc';
import { Bar, Field, NumberInput, Stat } from './ui';
import { useConfirm } from './ConfirmDialog';
import type { FormatMoney, Loan, LoanSchedule, ViewProps, YearMonth } from '../types';

export default function LoansView({ update, derived, formatMoney, notify }: ViewProps) {
  const confirm = useConfirm();

  const [editing, setEditing] = useState<string | null>(null);

  const { schedules, timeline, now } = derived;
  const lastMonth = timeline.at(-1)!;

  const save = (loan: Loan) => {
    let convertedTo = null as Loan['paymentMode'] | null;

    update((plan) => {
      const index = plan.loans.findIndex((other) => other.id === loan.id);
      const previous = index >= 0 ? plan.loans[index] : null;
      if (previous) plan.loans[index] = loan;
      else plan.loans.push(loan);

      // Planned payments mean installments or euros depending on the mode, so switching modes converts them.
      const oldMode = previous?.paymentMode || 'installments';
      const newMode = loan.paymentMode || 'installments';
      if (!previous || oldMode === newMode) return;

      const installment = fixedInstallment(newMode === 'amount' ? previous : loan);
      for (const month of Object.values(plan.months)) {
        const planned = toNumber(month.loanPayments?.[loan.id]);
        if (!month.loanPayments || !planned) continue;

        if (newMode === 'amount') month.loanPayments[loan.id] = roundToCents(planned * installment);
        else month.loanPayments[loan.id] = installment > 0 ? Math.max(1, Math.round(planned / installment)) : 0;
      }
      convertedTo = newMode;
    });

    if (convertedTo) notify(convertedTo === 'amount' ? 'Planned installments converted to amounts' : 'Planned amounts converted to whole installments');
    setEditing(null);
  };

  const remove = async (loan: Loan) => {
    if (!(await confirm(`Delete "${loan.name}" and all its planned installments?`, { confirmLabel: 'Delete', danger: true }))) return;
    update((plan) => {
      plan.loans = plan.loans.filter((other) => other.id !== loan.id);
      for (const month of Object.values(plan.months)) if (month.loanPayments) delete month.loanPayments[loan.id];
    });
    notify(`Deleted ${loan.name}`);
  };

  const setInterest = (loanId: string, yearMonth: YearMonth, amount: number | null) =>
    update((plan) => {
      const loan = plan.loans.find((other) => other.id === loanId);
      if (!loan) return;
      loan.interestOverrides ??= {};
      if (amount == null) delete loan.interestOverrides[yearMonth];
      else loan.interestOverrides[yearMonth] = amount;
    });

  return (
    <div>
      <div className="view-head">
        <h2>Loans</h2>
        {editing !== 'new' && (
          <button className="primary" onClick={() => setEditing('new')}>
            + Add loan
          </button>
        )}
      </div>

      {editing === 'new' && <LoanForm defaultStart={now} onSave={save} onCancel={() => setEditing(null)} formatMoney={formatMoney} />}

      {schedules.length === 0 && editing !== 'new' && (
        <p className="empty">
          No loans yet. Add one, then pick how many installments you pay each month in the Months tab.
        </p>
      )}

      <div className="cards">
        {schedules.map((schedule) =>
          editing === schedule.loan.id ? (
            <LoanForm key={schedule.loan.id} defaultStart={now} initial={schedule.loan} onSave={save} onCancel={() => setEditing(null)} formatMoney={formatMoney} />
          ) : (
            <LoanCard
              key={schedule.loan.id}
              schedule={schedule}
              formatMoney={formatMoney}
              now={now}
              lastMonth={lastMonth}
              onEdit={() => setEditing(schedule.loan.id)}
              onDelete={() => remove(schedule.loan)}
              onSetInterest={(yearMonth, amount) => setInterest(schedule.loan.id, yearMonth, amount)}
            />
          ),
        )}
      </div>
    </div>
  );
}

function ordinal(day: number) {
  if (day >= 11 && day <= 13) return `${day}th`;
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`;
}

interface LoanCardProps {
  schedule: LoanSchedule;
  formatMoney: FormatMoney;
  now: YearMonth;
  lastMonth: YearMonth;
  onEdit: () => void;
  onDelete: () => void;
  onSetInterest: (yearMonth: YearMonth, amount: number | null) => void;
}

function LoanCard({ schedule, formatMoney, now, lastMonth, onEdit, onDelete, onSetInterest }: LoanCardProps) {
  const [open, setOpen] = useState(false);

  const { loan } = schedule;
  const principal = toNumber(loan.principal);
  const balanceNow = now < loan.startMonth ? principal : (schedule.byMonth[now]?.opening ?? schedule.endBalance);
  const projectedAfter = loan.startMonth > lastMonth ? addMonths(loan.startMonth, -1) : lastMonth;
  const projection = schedule.payoffMonth ? null : projectPayoff(schedule.endBalance, schedule.rate, schedule.installment);
  const rows = schedule.rows.filter((row) => row.opening > 0.005);

  const daily = loan.interestMethod === 'daily';
  const { payDay } = loanPaymentDates(loan);
  const overrides = loan.interestOverrides || {};
  const overrideCount = Object.keys(overrides).length;

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{loan.name}</h3>
          <div className="muted small">
            {formatMoney(principal)} {toNumber(loan.annualRate) ? `at ${toNumber(loan.annualRate)}% a year` : 'with no interest'}
            {loan.termMonths ? ` · ${loan.termMonths} months` : ''} · starts {monthLabel(loan.startMonth)}
            {schedule.byAmount && ' · you pay any amount each month'}
            {toNumber(loan.annualRate) > 0 && (daily ? ` · interest by actual days, paid on the ${ordinal(payDay)}` : ' · interest: yearly rate ÷ 12')}
            {overrideCount > 0 && ` · ${overrideCount} month${overrideCount > 1 ? 's' : ''} with interest from your statement`}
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
        {schedule.byAmount ? <Stat label="Paid in your plan" value={formatMoney(schedule.totalPaid)} /> : <Stat label="Fixed installment" value={formatMoney(schedule.installment)} />}
        <Stat label={`Balance at start of ${monthLabel(now)}`} value={formatMoney(balanceNow)} />
        <Stat label={`Balance after ${monthLabel(lastMonth)}`} value={formatMoney(schedule.endBalance)} />
        <Stat label="Interest in your plan" value={formatMoney(schedule.totalInterest)} tone="neg" />
      </div>

      <Bar big value={principal ? 1 - schedule.endBalance / principal : 0} />

      <p className="note">
        {schedule.payoffMonth ? (
          <>
            🎉 Your plan pays it off in <strong>{monthLabel(schedule.payoffMonth, true)}</strong>:{' '}
            {schedule.byAmount ? '' : `${schedule.installmentsPaid} installments, `}
            {formatMoney(schedule.totalPaid)} in total.
          </>
        ) : schedule.byAmount ? (
          <>
            {formatMoney(schedule.endBalance)} is still owed after {monthLabel(lastMonth)}. Plan more payments in the Months tab.
          </>
        ) : projection ? (
          <>
            Your plan doesn't pay it off yet. If you pay 1 installment a month after {monthLabel(projectedAfter)}, it would be paid
            off in <strong>{monthLabel(addMonths(projectedAfter, projection.months), true)}</strong>, with {formatMoney(projection.interest)}{' '}
            more interest.
          </>
        ) : (
          <>⚠️ The installment doesn't cover the monthly interest, so the balance never goes down.</>
        )}
      </p>

      <button className="link" onClick={() => setOpen(!open)}>
        {open ? 'Hide' : 'Show'} month-by-month schedule
      </button>
      {open && (
        <p className="muted small">
          Interest is calculated for you. If your bank statement shows a different amount for a month, type it in that month's
          Interest box and it will be used instead (marked •).
        </p>
      )}
      {open && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Opening</th>
                <th>{schedule.byAmount ? 'Planned' : 'Installments'}</th>
                {daily && <th>Days</th>}
                <th>Interest</th>
                <th>Paid</th>
                <th>Closing</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.yearMonth} className={row.yearMonth === now ? 'current' : ''}>
                  <td>{monthLabel(row.yearMonth)}</td>
                  <td>{formatMoney(row.opening)}</td>
                  <td>{row.installments ? (schedule.byAmount ? formatMoney(row.installments) : row.installments) : '–'}</td>
                  {daily && <td className="muted">{row.days}</td>}
                  <td className="interest-cell">
                    {overrides[row.yearMonth] != null && (
                      <button className="icon reset" title="Use the calculated interest again" onClick={() => onSetInterest(row.yearMonth, null)}>
                        •
                      </button>
                    )}
                    <NumberInput
                      className={overrides[row.yearMonth] != null ? 'overridden' : ''}
                      value={overrides[row.yearMonth] ?? null}
                      placeholder={row.interest.toFixed(2)}
                      onChange={(amount) => onSetInterest(row.yearMonth, amount)}
                      aria-label={`Interest for ${monthLabel(row.yearMonth)}`}
                    />
                  </td>
                  <td>{formatMoney(row.payment)}</td>
                  <td>{formatMoney(row.closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface LoanFormProps {
  initial?: Loan;
  defaultStart: YearMonth;
  onSave: (loan: Loan) => void;
  onCancel: () => void;
  formatMoney: FormatMoney;
}

function LoanForm({ initial, defaultStart, onSave, onCancel, formatMoney }: LoanFormProps) {
  const [form, setForm] = useState<Loan>(
    () =>
      initial ?? {
        id: createId(),
        name: '',
        principal: null,
        annualRate: null,
        termMonths: null,
        installment: null,
        startMonth: defaultStart,
        interestMethod: 'monthly',
        paymentMode: 'installments',
        paymentDay: 20,
        firstPaymentDay: null,
        interestFromDay: null,
      },
  );

  const updateForm = (changes: Partial<Loan>) => setForm((current) => ({ ...current, ...changes }));

  const computed = fixedInstallment({ ...form, installment: null });
  const byAmount = form.paymentMode === 'amount';
  const valid =
    form.name.trim() && toNumber(form.principal) > 0 && isYearMonth(form.startMonth) && (byAmount || toNumber(form.installment) > 0 || toNumber(form.termMonths) > 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    onSave({
      ...form,
      name: form.name.trim(),
      principal: toNumber(form.principal),
      annualRate: toNumber(form.annualRate),
      termMonths: toNumber(form.termMonths) || null,
      installment: toNumber(form.installment) || null,
      paymentDay: form.interestMethod === 'daily' ? Math.min(28, Math.max(1, toNumber(form.paymentDay) || 20)) : form.paymentDay,
      firstPaymentDay: toNumber(form.firstPaymentDay) || null,
      interestFromDay: toNumber(form.interestFromDay) || null,
    });
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{initial ? 'Edit loan' : 'New loan'}</h3>
      <div className="form-grid">
        <Field label="Name">
          <input value={form.name} onChange={(event) => updateForm({ name: event.target.value })} placeholder="e.g. Car loan" autoFocus />
        </Field>
        <Field label="Amount owed" hint="Balance at the start month">
          <NumberInput value={form.principal} onChange={(principal) => updateForm({ principal })} placeholder="10000" />
        </Field>
        <Field label="Annual interest %" hint="0 for an interest-free loan">
          <NumberInput rate value={form.annualRate} onChange={(annualRate) => updateForm({ annualRate })} placeholder="15" />
        </Field>
        <Field label="How you pay it back">
          <select value={form.paymentMode || 'installments'} onChange={(event) => updateForm({ paymentMode: event.target.value as Loan['paymentMode'] })}>
            <option value="installments">Fixed installments</option>
            <option value="amount">Any amount each month</option>
          </select>
        </Field>
        {!byAmount && (
          <Field label="Term (months)" hint="Used to calculate the installment">
            <NumberInput integer value={form.termMonths} onChange={(termMonths) => updateForm({ termMonths })} placeholder="60" />
          </Field>
        )}
        <Field group label="Start month">
          <MonthPicker value={form.startMonth} onChange={(startMonth) => updateForm({ startMonth })} label="Start month" />
        </Field>
        {!byAmount && (
          <Field
            label="Fixed installment (optional)"
            hint={computed ? `Leave empty to use the calculated ${formatMoney(computed)}` : 'Set this or a term'}
          >
            <NumberInput value={form.installment} onChange={(installment) => updateForm({ installment })} placeholder={computed ? computed.toFixed(2) : ''} />
          </Field>
        )}
        <Field label="How interest is charged">
          <select value={form.interestMethod || 'monthly'} onChange={(event) => updateForm({ interestMethod: event.target.value as Loan['interestMethod'] })}>
            <option value="monthly">Monthly: rate ÷ 12</option>
            <option value="daily">Daily: actual days ÷ 365</option>
          </select>
        </Field>
      </div>
      {form.interestMethod === 'daily' && (
        <div className="form-grid sub-grid">
          <Field label="Payment day of month" hint="Installments are paid on this day">
            <NumberInput integer value={form.paymentDay ?? 20} onChange={(paymentDay) => updateForm({ paymentDay })} placeholder="20" />
          </Field>
          <Field
            label={`First payment day (${isYearMonth(form.startMonth) ? monthLabel(form.startMonth) : 'start month'})`}
            hint="Only if the first payment was on a different day"
          >
            <NumberInput integer value={form.firstPaymentDay} onChange={(firstPaymentDay) => updateForm({ firstPaymentDay })} placeholder={String(form.paymentDay || 20)} />
          </Field>
          <Field
            label={`Interest counted from day (${isYearMonth(form.startMonth) ? monthLabel(addMonths(form.startMonth, -1)) : 'month before'})`}
            hint="Usually the previous payment day"
          >
            <NumberInput integer value={form.interestFromDay} onChange={(interestFromDay) => updateForm({ interestFromDay })} placeholder={String(form.paymentDay || 20)} />
          </Field>
        </div>
      )}
      <div className="form-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!valid}>
          Save loan
        </button>
      </div>
    </form>
  );
}
