import { useState, type FormEvent, type KeyboardEvent } from 'react';
import MonthPicker from './MonthPicker';
import { addMonths, breakdownText, everyLabel, expenseAmount, fixedForMonth, isYearMonth, monthLabel, nextDue, toNumber, pruneFixedLinks, recurringEvery, splitStart, createId } from '../calc';
import RepeatEvery from './RepeatEvery';
import { Field, ItemsEditor, NumberInput } from './ui';
import { useConfirm } from './ConfirmDialog';
import type { FixedExpense, FormatMoney, ViewProps, YearMonth } from '../types';

function periodLabel(every: number) {
  if (every === 1) return '/month';
  if (every === 12) return '/year';
  return `/${every} months`;
}

export default function FixedView({ data, update, derived, formatMoney, notify }: ViewProps) {
  const confirm = useConfirm();

  const { now } = derived;

  const [editing, setEditing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(() => new Set<string>());

  const hasEnded = (fixedExpense: FixedExpense) => !!fixedExpense.endMonth && fixedExpense.endMonth < now;
  const current = data.recurring.filter((fixedExpense) => !hasEnded(fixedExpense));
  const ended = data.recurring.filter(hasEnded);

  const dueThisMonth =
    fixedForMonth(data, now).reduce((sum, { fixedExpense, skipped }) => sum + (skipped ? 0 : expenseAmount(fixedExpense)), 0) +
    (data.months[now]?.expenses || []).filter((expense) => expense.fromRecurring).reduce((sum, expense) => sum + expenseAmount(expense), 0);
  const averageMonthly = current.reduce((sum, fixedExpense) => sum + expenseAmount(fixedExpense) / recurringEvery(fixedExpense), 0);

  const save = (changed: FixedExpense, applyFrom: YearMonth | null) => {
    update((plan) => {
      const index = plan.recurring.findIndex((fixedExpense) => fixedExpense.id === changed.id);
      if (index < 0) {
        plan.recurring.push(changed);
        return;
      }

      const old = plan.recurring[index];
      if (applyFrom && applyFrom > old.startMonth) {
        const lastOldMonth = addMonths(applyFrom, -1);
        plan.recurring[index] = { ...old, endMonth: old.endMonth && old.endMonth < lastOldMonth ? old.endMonth : lastOldMonth };

        const newId = createId();
        plan.recurring.push({ ...changed, id: newId, startMonth: splitStart(old, changed, applyFrom) });

        for (const [yearMonth, month] of Object.entries(plan.months)) {
          if (yearMonth < applyFrom) continue;
          if (month.skipRecurring?.[old.id]) {
            month.skipRecurring[newId] = true;
            delete month.skipRecurring[old.id];
          }
          for (const expense of month.expenses || []) {
            if (expense.fromRecurring === old.id) expense.fromRecurring = newId;
          }
        }
      } else {
        plan.recurring[index] = changed;
      }
      pruneFixedLinks(plan);
    });
    setEditing(null);
  };

  const toggleExpanded = (id: string) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const editLive = (id: string, change: (fixedExpense: FixedExpense) => unknown) =>
    update((plan) => {
      const fixedExpense = plan.recurring.find((other) => other.id === id);
      if (!fixedExpense) return;
      change(fixedExpense);
      pruneFixedLinks(plan);
    });

  const remove = async (fixedExpense: FixedExpense) => {
    const ok = await confirm(`Delete fixed expense "${fixedExpense.name}" from every month? Months where you edited it are removed too.`, { confirmLabel: 'Delete', danger: true });
    if (!ok) return;

    update((plan) => {
      plan.recurring = plan.recurring.filter((other) => other.id !== fixedExpense.id);
      pruneFixedLinks(plan);
    });
    notify(`Deleted ${fixedExpense.name}`);
  };

  const renderList = (fixedExpenses: FixedExpense[]) =>
    fixedExpenses.map((fixedExpense) =>
      editing === fixedExpense.id ? (
        <FixedForm key={fixedExpense.id} initial={fixedExpense} initialScope="from" now={now} formatMoney={formatMoney} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <FixedCard
          key={fixedExpense.id}
          fixedExpense={fixedExpense}
          now={now}
          formatMoney={formatMoney}
          open={expanded.has(fixedExpense.id)}
          onToggle={() => toggleExpanded(fixedExpense.id)}
          onChange={(change) => editLive(fixedExpense.id, change)}
          onChangeFrom={() => setEditing(fixedExpense.id)}
          onRemove={() => remove(fixedExpense)}
        />
      ),
    );

  return (
    <div>
      <div className="view-head">
        <div>
          <h2>Fixed expenses</h2>
          <div className="muted small">
            Added to every month in their date range. In any month you can skip one or change it for that month only.
          </div>
        </div>
        {editing !== 'new' && (
          <button className="primary" onClick={() => setEditing('new')}>
            + Add fixed expense
          </button>
        )}
      </div>

      {data.recurring.length > 0 && (
        <p className="muted">
          Due in {monthLabel(now, true)}: <strong className="text">{formatMoney(dueThisMonth)}</strong>
          {' · '}On average: <strong className="text">{formatMoney(averageMonthly)}</strong> a month
        </p>
      )}

      {editing === 'new' && <FixedForm now={now} formatMoney={formatMoney} onSave={save} onCancel={() => setEditing(null)} />}

      {data.recurring.length === 0 && editing !== 'new' && (
        <p className="empty">
          No fixed expenses yet. Add things like EFKA €160, a tax consultant €100, or "Living expenses" split into gas, food and
          so on.
        </p>
      )}

      <div className="cards">{renderList(current)}</div>
      {ended.length > 0 && (
        <>
          <h3 className="section-title muted">Ended</h3>
          <div className="cards">{renderList(ended)}</div>
        </>
      )}
    </div>
  );
}

const TrashIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6" />
  </svg>
);

interface FixedCardProps {
  fixedExpense: FixedExpense;
  now: YearMonth;
  formatMoney: FormatMoney;
  open: boolean;
  onToggle: () => void;
  onChange: (change: (fixedExpense: FixedExpense) => unknown) => void;
  onChangeFrom: () => void;
  onRemove: () => void;
}

function FixedCard({ fixedExpense, now, formatMoney, open, onToggle, onChange, onChangeFrom, onRemove }: FixedCardProps) {
  const every = recurringEvery(fixedExpense);
  const amount = expenseAmount(fixedExpense);
  const next = nextDue(fixedExpense, now);
  const hasItems = !!fixedExpense.items?.length;

  const updateFields = (changes: Partial<FixedExpense>) => onChange((draft) => Object.assign(draft, changes));

  const toggleWithKeyboard = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onToggle();
  };

  return (
    <div className={`card fixed-card ${open ? 'open' : ''}`}>
      <div className="fixed-row">
        <div className="fixed-head" onClick={onToggle} onKeyDown={toggleWithKeyboard} role="button" tabIndex={0} aria-expanded={open}>
          <span className="caret">{open ? '▾' : '▸'}</span>
          <div className="grow">
            <h3>{fixedExpense.name || 'Unnamed'}</h3>
            <div className="muted small">
              {monthLabel(fixedExpense.startMonth)} → {fixedExpense.endMonth ? monthLabel(fixedExpense.endMonth) : 'no end'}
              {every > 1 && (
                <>
                  {' · '}
                  <span className="tag">{everyLabel(fixedExpense)}</span>
                  {next && <> · next due {monthLabel(next)}</>}
                </>
              )}
            </div>
            {hasItems && !open && <div className="small breakdown">{breakdownText(fixedExpense.items!, formatMoney)}</div>}
          </div>
          <div className="amount big">
            {formatMoney(amount)}
            <span className="muted small"> {periodLabel(every)}</span>
            {every > 1 && <div className="muted small">≈ {formatMoney(amount / every)} a month</div>}
          </div>
        </div>
        <button className="icon del" title="Delete" aria-label={`Delete ${fixedExpense.name || 'fixed expense'}`} onClick={onRemove}>
          <TrashIcon />
        </button>
      </div>

      {open && (
        <div className="fixed-body">
          <div className="form-grid">
            <Field label="Name">
              <input
                value={fixedExpense.name}
                onChange={(event) => updateFields({ name: event.target.value })}
                onBlur={(event) => !event.target.value.trim() && updateFields({ name: 'Fixed expense' })}
              />
            </Field>
            <Field label={every > 1 ? 'Amount each time' : 'Amount per month'} hint={hasItems ? 'Calculated from the breakdown below' : undefined}>
              {hasItems ? <input value={formatMoney(amount)} disabled /> : <NumberInput value={fixedExpense.amount} onChange={(value) => updateFields({ amount: value ?? 0 })} />}
            </Field>
            <Field label="Repeats" group>
              <RepeatEvery value={every} onChange={(every) => updateFields({ every })} />
            </Field>
            <Field group label={every > 1 ? 'First payment' : 'From'}>
              <MonthPicker
                value={fixedExpense.startMonth}
                label="From"
                onChange={(startMonth) =>
                  onChange((draft) => {
                    draft.startMonth = startMonth;
                    if (draft.endMonth && draft.endMonth < startMonth) draft.endMonth = startMonth;
                  })
                }
              />
            </Field>
            <Field group label="Until" hint={fixedExpense.endMonth ? undefined : 'Keeps going with no end date'}>
              <MonthPicker value={fixedExpense.endMonth || null} min={fixedExpense.startMonth} clearLabel="No end" onClear={() => updateFields({ endMonth: null })} label="Until" onChange={(endMonth) => updateFields({ endMonth })} />
            </Field>
          </div>

          <div className="field breakdown-field">
            <span className="field-label">Breakdown (optional)</span>
            <ItemsEditor
              items={fixedExpense.items || []}
              formatMoney={formatMoney}
              newId={createId}
              onChange={(items) =>
                onChange((draft) => {
                  if (!items.length && draft.items?.length) draft.amount = expenseAmount(draft);
                  draft.items = items;
                })
              }
            />
          </div>

          <div className="fixed-foot">
            <span className="muted small">Changes apply to every month and save as you type.</span>
            <span className="grow" />
            <button onClick={onChangeFrom}>Change only from a month…</button>
          </div>
        </div>
      )}
    </div>
  );
}

interface FixedFormProps {
  initial?: FixedExpense;
  initialScope?: 'all' | 'from';
  now: YearMonth;
  formatMoney: FormatMoney;
  onSave: (fixedExpense: FixedExpense, applyFrom: YearMonth | null) => void;
  onCancel: () => void;
}

function FixedForm({ initial, initialScope = 'all', now, formatMoney, onSave, onCancel }: FixedFormProps) {
  const [form, setForm] = useState<FixedExpense>(() => initial ?? { id: createId(), name: '', amount: null, items: [], startMonth: now, endMonth: null, every: 1 });
  const [scope, setScope] = useState(initialScope);
  const [applyFrom, setApplyFrom] = useState(() => (initial && now <= initial.startMonth ? addMonths(initial.startMonth, 1) : now));

  const updateForm = (changes: Partial<FixedExpense>) => setForm((previous) => ({ ...previous, ...changes }));

  const hasItems = !!form.items?.length;
  const every = recurringEvery(form);

  const newStart = initial && scope === 'from' && isYearMonth(applyFrom) ? splitStart(initial, form, applyFrom) : null;
  const neverRuns = newStart && form.endMonth && newStart > form.endMonth;
  const validApplyFrom = !!initial && isYearMonth(applyFrom) && applyFrom > initial.startMonth && (!initial.endMonth || applyFrom <= initial.endMonth);
  const valid =
    !neverRuns &&
    form.name.trim() &&
    isYearMonth(form.startMonth) &&
    (!form.endMonth || (isYearMonth(form.endMonth) && form.endMonth >= form.startMonth)) &&
    (scope === 'all' || validApplyFrom);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;

    const items = (form.items || []).filter((item) => item.name.trim() || toNumber(item.amount));
    onSave(
      { ...form, name: form.name.trim(), amount: toNumber(form.amount), items, endMonth: form.endMonth || null, every },
      scope === 'from' ? applyFrom : null,
    );
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{initial ? `Edit ${initial.name}` : 'New fixed expense'}</h3>
      <div className="form-grid">
        <Field label="Name">
          <input value={form.name} onChange={(event) => updateForm({ name: event.target.value })} placeholder="e.g. EFKA" autoFocus />
        </Field>
        <Field label={every > 1 ? 'Amount each time' : 'Amount per month'} hint={hasItems ? 'Calculated from the breakdown below' : 'Or split it into a breakdown below'}>
          {hasItems ? (
            <input value={formatMoney(expenseAmount(form))} disabled />
          ) : (
            <NumberInput value={form.amount} onChange={(amount) => updateForm({ amount })} placeholder="160" />
          )}
        </Field>
        <Field label="Repeats" group>
          <RepeatEvery value={every} onChange={(every) => updateForm({ every })} />
        </Field>
        <Field group label={every > 1 ? 'First payment' : 'From'} hint={every > 1 ? `Then ${everyLabel(form)} after that` : undefined}>
          <MonthPicker
            value={form.startMonth}
            label="From"
            onChange={(startMonth) => setForm((previous) => ({ ...previous, startMonth, endMonth: previous.endMonth && previous.endMonth < startMonth ? startMonth : previous.endMonth }))}
          />
        </Field>
        <Field group label="Until" hint={form.endMonth ? undefined : 'Keeps going with no end date'}>
          <MonthPicker value={form.endMonth || null} min={form.startMonth} clearLabel="No end" onClear={() => updateForm({ endMonth: null })} label="Until" onChange={(endMonth) => updateForm({ endMonth })} />
        </Field>
      </div>

      <div className="field breakdown-field">
        <span className="field-label">Breakdown (optional)</span>
        <span className="field-hint">e.g. Living expenses: gas €70, groceries €150, eating out €50</span>
        <ItemsEditor
          items={form.items || []}
          formatMoney={formatMoney}
          newId={createId}
          onChange={(items) => setForm((previous) => ({ ...previous, items, amount: !items.length && previous.items?.length ? expenseAmount(previous) : previous.amount }))}
        />
      </div>

      {initial && (
        <div className="scope">
          <label className="row-tight">
            <input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} /> Change it in all months
          </label>
          <div className="row-tight wrap">
            <label className="row-tight">
              <input type="radio" checked={scope === 'from'} onChange={() => setScope('from')} /> Change it only from
            </label>
            <MonthPicker
              value={applyFrom}
              min={addMonths(initial.startMonth, 1)}
              max={initial.endMonth || undefined}
              label="Change from"
              onChange={(month) => {
                setApplyFrom(month);
                setScope('from');
              }}
            />
            <span>on (earlier months keep the old values)</span>
          </div>
          {scope === 'from' && initial.endMonth && applyFrom > initial.endMonth && (
            <span className="neg small">It ends in {monthLabel(initial.endMonth)}, so pick a month up to then.</span>
          )}
          {neverRuns && (
            <span className="neg small">
              The changed version would first be due in {monthLabel(newStart)}, after it ends in {monthLabel(form.endMonth!)}. Pick a later end month.
            </span>
          )}
        </div>
      )}

      <div className="form-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!valid}>
          Save
        </button>
      </div>
    </form>
  );
}
