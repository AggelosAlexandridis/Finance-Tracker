import { useRef, useState, type FormEvent } from 'react';
import { addMonths, breakdownText, cloneItems, everyLabel, expenseAmount, fixedForMonth, monthLabel, recurringEvery, splitPayments, createId } from '../calc';
import RepeatEvery from './RepeatEvery';
import SplitPreview from './SplitPreview';
import { ItemsEditor, NumberInput, RepeatPanel } from './ui';
import type { EditMonth, Expense, FixedExpense, FormatMoney, Month, Plan, PurchasePayment, Summary, UpdatePlan, YearMonth } from '../types';

interface SplitOptions {
  parts: number;
  rate: number;
}

function addSplitPayments(plan: Plan, { name, price, parts, rate, from }: SplitOptions & { name: string; price: number; from: YearMonth }) {
  const splitId = createId();
  splitPayments(price, parts, rate).forEach((amount, index) => {
    const month = (plan.months[addMonths(from, index)] ??= {});
    month.expenses ??= [];
    month.expenses.push({ id: createId(), name, amount, split: { id: splitId, part: index + 1, parts, price, rate: rate || 0 } });
  });
}

function forEachSplitPart(plan: Plan, splitId: string, visit: (expense: Expense, month: Month) => void) {
  for (const month of Object.values(plan.months)) {
    for (const expense of month.expenses || []) if (expense.split?.id === splitId) visit(expense, month);
  }
}

interface Props {
  data: Plan;
  yearMonth: YearMonth;
  summary: Summary;
  edit: EditMonth;
  update: UpdatePlan;
  formatMoney: FormatMoney;
  planEnd: YearMonth;
  onManageFixed: () => void;
  purchasePayments: PurchasePayment[];
  onManagePurchases: () => void;
}

export default function ExpensesCard({ data, yearMonth, summary, edit, update, formatMoney, planEnd, onManageFixed, purchasePayments, onManagePurchases }: Props) {
  const fixed = fixedForMonth(data, yearMonth);
  const oneOff = data.months[yearMonth]?.expenses || [];

  const previousYearMonth = addMonths(yearMonth, -1);
  const previousExpenses = (data.months[previousYearMonth]?.expenses || []).filter((expense) => !expense.fromRecurring && !expense.split);

  const [newName, setNewName] = useState('');
  const [newAmount, setNewAmount] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [splitting, setSplitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setNewName('');
    setNewAmount(null);
    setFormKey((key) => key + 1);
    setSplitting(false);
    nameRef.current?.focus();
  };

  const addExpense = (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim() && !newAmount) return;

    edit((month) => month.expenses.push({ id: createId(), name: newName.trim() || 'Expense', amount: newAmount || 0 }));
    resetForm();
  };

  const addSplitExpense = ({ parts, rate }: SplitOptions) => {
    update((plan) => addSplitPayments(plan, { name: newName.trim() || 'Expense', price: newAmount ?? 0, parts, rate, from: yearMonth }));
    resetForm();
  };

  const splitExisting = (expense: Expense, { parts, rate }: SplitOptions) =>
    update((plan) => {
      const month = plan.months[yearMonth];
      month.expenses = month.expenses?.filter((other) => other.id !== expense.id);
      addSplitPayments(plan, { name: expense.name, price: expenseAmount(expense), parts, rate, from: yearMonth });
    });

  const renameSplit = (splitId: string, name: string) => update((plan) => forEachSplitPart(plan, splitId, (expense) => (expense.name = name)));

  const removeSplit = (splitId: string) =>
    update((plan) =>
      forEachSplitPart(plan, splitId, (expense, month) => {
        month.expenses = month.expenses?.filter((other) => other !== expense);
      }),
    );

  const copyPreviousExpenses = () =>
    edit((month) => {
      const existing = new Set(month.expenses.map((expense) => expense.name.trim().toLowerCase()));
      for (const expense of previousExpenses) {
        if (!existing.has(expense.name.trim().toLowerCase())) month.expenses.push({ ...expense, id: createId(), items: cloneItems(expense.items) });
      }
    });

  const skip = (fixedExpense: FixedExpense) => edit((month) => (month.skipRecurring[fixedExpense.id] = true));

  const restore = (fixedExpense: FixedExpense) =>
    edit((month) => {
      delete month.skipRecurring[fixedExpense.id];
      month.expenses = month.expenses.filter((expense) => expense.fromRecurring !== fixedExpense.id);
    });

  const editForThisMonth = (fixedExpense: FixedExpense) =>
    edit((month) => {
      month.skipRecurring[fixedExpense.id] = true;
      month.expenses.push({
        id: createId(),
        name: fixedExpense.name,
        amount: fixedExpense.amount,
        items: cloneItems(fixedExpense.items),
        fromRecurring: fixedExpense.id,
      });
    });

  const editExpense = (id: string, change: (expense: Expense) => unknown) =>
    edit((month) => {
      const expense = month.expenses.find((other) => other.id === id);
      if (expense) change(expense);
    });

  const removeExpense = (expense: Expense) =>
    edit((month) => {
      month.expenses = month.expenses.filter((other) => other.id !== expense.id);
      if (expense.fromRecurring) delete month.skipRecurring[expense.fromRecurring];
    });

  const makeFixed = (expense: Expense, until: YearMonth | null, every: number) =>
    update((plan) => {
      plan.recurring.push({
        id: createId(),
        every,
        name: expense.name,
        amount: expense.amount ?? 0,
        items: cloneItems(expense.items),
        startMonth: yearMonth,
        endMonth: until,
      });
      const month = plan.months[yearMonth];
      if (month?.expenses) month.expenses = month.expenses.filter((other) => other.id !== expense.id);
    });

  return (
    <section className="card">
      <div className="card-head">
        <h3>Expenses</h3>
        <span className="total">{formatMoney(summary.expenses)}</span>
      </div>

      <div className="sub-head">
        <span>
          Fixed <span className="muted">· {formatMoney(summary.fixed)}</span>
        </span>
        <button className="link small" onClick={onManageFixed}>
          Manage fixed expenses →
        </button>
      </div>
      {fixed.length === 0 ? (
        <p className="muted small">
          No fixed expenses. Add one in the Fixed tab, or press ⟳ on any expense below to repeat it every month.
        </p>
      ) : (
        <ul className="lines fixed-lines">
          {fixed.map(({ fixedExpense, skipped }) => {
            const edited = skipped && oneOff.some((expense) => expense.fromRecurring === fixedExpense.id);
            return (
              <li key={fixedExpense.id} className={skipped ? 'skipped' : ''}>
                <div className="grow">
                  <span className="fixed-name">{fixedExpense.name}</span>
                  {recurringEvery(fixedExpense) > 1 && <span className="tag every">{everyLabel(fixedExpense)}</span>}
                  {!!fixedExpense.items?.length && <div className="muted small">{breakdownText(fixedExpense.items, formatMoney)}</div>}
                  {edited && <div className="muted small">edited for this month, see below</div>}
                  {skipped && !edited && <div className="muted small">skipped this month</div>}
                </div>
                <span className="amount">{formatMoney(expenseAmount(fixedExpense))}</span>
                <span className="line-actions">
                  {skipped ? (
                    <button className="link small" onClick={() => restore(fixedExpense)}>
                      {edited ? 'Undo edit' : 'Restore'}
                    </button>
                  ) : (
                    <>
                      <button className="link small" onClick={() => editForThisMonth(fixedExpense)} title="Change it for this month only">
                        Edit this month
                      </button>
                      <button className="link small" onClick={() => skip(fixedExpense)} title="Don't pay it this month">
                        Skip
                      </button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {purchasePayments.length > 0 && (
        <>
          <div className="sub-head">
            <span>
              Things to buy <span className="muted">· {formatMoney(summary.purchases)}</span>
            </span>
            <button className="link small" onClick={onManagePurchases}>
              Manage things to buy →
            </button>
          </div>
          <ul className="lines fixed-lines">
            {purchasePayments.map(({ purchase, part, amount }) => (
              <li key={purchase.id}>
                <div className="grow">
                  {purchase.name}
                  {purchase.parts > 1 && (
                    <div className="muted small">
                      payment {part} of {purchase.parts}
                    </div>
                  )}
                </div>
                <span className="amount">{formatMoney(amount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="sub-head">
        <span>
          This month only <span className="muted">· {formatMoney(summary.oneOff)}</span>
        </span>
      </div>
      {oneOff.length > 0 ? (
        <ul className="lines">
          {oneOff.map((expense) => (
            <ExpenseRow
              key={expense.id}
              expense={expense}
              formatMoney={formatMoney}
              yearMonth={yearMonth}
              planEnd={planEnd}
              onEdit={(change) => editExpense(expense.id, change)}
              onRemove={() => removeExpense(expense)}
              onMakeFixed={(until, every) => makeFixed(expense, until, every)}
              onSplit={(options) => splitExisting(expense, options)}
              onRenameSplit={(name) => expense.split && renameSplit(expense.split.id, name)}
              onRemoveSplit={() => expense.split && removeSplit(expense.split.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">No other expenses this month.</p>
      )}

      <form className="add-line" onSubmit={addExpense}>
        <input ref={nameRef} placeholder="Expense name, e.g. Dentist" value={newName} onChange={(event) => setNewName(event.target.value)} />
        <NumberInput key={formKey} placeholder="Amount" value={newAmount} onChange={setNewAmount} />
        <button type="button" className={splitting ? 'active' : ''} onClick={() => setSplitting(!splitting)} title="Pay it in parts over several months, e.g. Klarna">
          Pay in parts
        </button>
        <button type="submit" className="primary" disabled={splitting}>
          Add
        </button>
      </form>
      {splitting && (
        <SplitPanel name={newName.trim() || 'Expense'} price={newAmount} from={yearMonth} planEnd={planEnd} formatMoney={formatMoney} onApply={addSplitExpense} onClose={() => setSplitting(false)} />
      )}
      {previousExpenses.length > 0 && (
        <button className="link" onClick={copyPreviousExpenses}>
          ⧉ Copy {previousExpenses.length} expense{previousExpenses.length > 1 ? 's' : ''} from {monthLabel(previousYearMonth)}
        </button>
      )}
    </section>
  );
}

interface SplitPanelProps {
  name: string;
  price: number | null;
  from: YearMonth;
  planEnd: YearMonth;
  formatMoney: FormatMoney;
  onApply: (options: SplitOptions) => void;
  onClose: () => void;
}

function SplitPanel({ name, price: givenPrice, from, planEnd, formatMoney, onApply, onClose }: SplitPanelProps) {
  const price = givenPrice ?? 0;
  const [parts, setParts] = useState(3);
  const [rate, setRate] = useState<number | null>(null);

  const count = Math.floor(parts) || 0;
  const valid = price > 0 && count >= 2 && count <= 120 && !((rate ?? 0) < 0);

  return (
    <div className="repeat-panel split-panel">
      <div className="row-tight wrap">
        Pay <strong>{name}</strong> {price > 0 ? <>({formatMoney(price)})</> : <span className="muted">(enter an amount first)</span>} in
        <NumberInput integer className="short" value={parts} onChange={(value) => setParts(value ?? 0)} aria-label="Number of payments" />
        monthly payments, with
        <NumberInput rate className="short" placeholder="0" value={rate} onChange={setRate} aria-label="Interest per year" />% interest a year
      </div>
      {valid && <SplitPreview price={price} parts={count} rate={rate} from={from} planEnd={planEnd} formatMoney={formatMoney} />}
      {!valid && price > 0 && <div className="muted small">Choose 2 to 120 payments.</div>}
      <div className="row">
        <span className="grow" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!valid} onClick={() => onApply({ parts: count, rate: rate || 0 })}>
          Split into {count >= 2 ? count : ''} payments
        </button>
      </div>
    </div>
  );
}

interface ExpenseRowProps {
  expense: Expense;
  formatMoney: FormatMoney;
  yearMonth: YearMonth;
  planEnd: YearMonth;
  onEdit: (change: (expense: Expense) => unknown) => void;
  onRemove: () => void;
  onMakeFixed: (until: YearMonth | null, every: number) => void;
  onSplit: (options: SplitOptions) => void;
  onRenameSplit: (name: string) => void;
  onRemoveSplit: () => void;
}

function ExpenseRow({ expense, formatMoney, yearMonth, planEnd, onEdit, onRemove, onMakeFixed, onSplit, onRenameSplit, onRemoveSplit }: ExpenseRowProps) {
  const hasItems = !!expense.items?.length;
  const { split } = expense;

  const [open, setOpen] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [every, setEvery] = useState(1);

  return (
    <li className="exp">
      <div className="exp-main">
        <button className={`icon caret ${hasItems ? 'has' : ''}`} onClick={() => setOpen(!open)} title="Split into a breakdown">
          {open ? '▾' : '▸'}
        </button>
        <input className="name" value={expense.name} onChange={(event) => (split ? onRenameSplit(event.target.value) : onEdit((draft) => (draft.name = event.target.value)))} />
        {hasItems ? (
          <span className="amount static" title="Sum of the breakdown">
            {formatMoney(expenseAmount(expense))}
          </span>
        ) : (
          <NumberInput value={expense.amount} onChange={(amount) => onEdit((draft) => (draft.amount = amount ?? 0))} />
        )}
        {!expense.fromRecurring && !split && (
          <>
            <button className="icon" title="Pay in parts over several months" onClick={() => setSplitting(!splitting)}>
              ÷
            </button>
            <button className="icon" title="Repeat every month (make it a fixed expense)" onClick={() => setRepeat(!repeat)}>
              ⟳
            </button>
          </>
        )}
        <button className="icon del" title={expense.fromRecurring ? 'Remove the edit and use the fixed amount again' : 'Remove'} onClick={onRemove}>
          ×
        </button>
      </div>
      {expense.fromRecurring && <div className="muted small indent">fixed expense, edited for this month only</div>}
      {split && (
        <div className="muted small indent">
          payment {split.part} of {split.parts} · {formatMoney(split.price)}
          {split.rate > 0 && <> at {split.rate}% a year</>}
          {' · '}
          <button className="link small" onClick={onRemoveSplit}>
            Remove all {split.parts} payments
          </button>
        </div>
      )}
      {hasItems && !open && (
        <div className="muted small indent">{breakdownText(expense.items!, formatMoney)}</div>
      )}
      {open && (
        <div className="indent">
          <ItemsEditor
            items={expense.items || []}
            formatMoney={formatMoney}
            newId={createId}
            onChange={(items) =>
              onEdit((draft) => {
                if (!items.length && draft.items?.length) draft.amount = expenseAmount(draft);
                draft.items = items;
              })
            }
          />
        </div>
      )}
      {splitting && (
        <SplitPanel
          name={expense.name}
          price={expenseAmount(expense)}
          from={yearMonth}
          planEnd={planEnd}
          formatMoney={formatMoney}
          onApply={(options) => {
            setSplitting(false);
            onSplit(options);
          }}
          onClose={() => setSplitting(false)}
        />
      )}
      {repeat && (
        <RepeatPanel
          from={yearMonth}
          planEnd={planEnd}
          actionLabel="Make fixed"
          onApply={(until) => onMakeFixed(until, every)}
          onApplyNoEnd={() => onMakeFixed(null, every)}
          onClose={() => setRepeat(false)}
        >
          <div className="row-tight wrap">
            Repeat <strong>{expense.name}</strong> ({formatMoney(expenseAmount(expense))})
            <RepeatEvery value={every} onChange={setEvery} />
            starting {monthLabel(yearMonth)}
          </div>
        </RepeatPanel>
      )}
    </li>
  );
}
