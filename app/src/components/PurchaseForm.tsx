import { useState, type FormEvent } from 'react';
import MonthPicker from './MonthPicker';
import SplitPreview from './SplitPreview';
import { createId, toNumber } from '../calc';
import { Field, NumberInput } from './ui';
import type { FormatMoney, Purchase, YearMonth } from '../types';

const MAX_PARTS = 120;

interface Props {
  initial?: Purchase;
  now: YearMonth;
  planEnd: YearMonth;
  formatMoney: FormatMoney;
  onSave: (purchase: Purchase) => void;
  onCancel: () => void;
}

export default function PurchaseForm({ initial, now, planEnd, formatMoney, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Purchase>(() => initial ?? { id: createId(), name: '', price: null, startMonth: now, parts: 1, rate: null });

  const updateForm = (changes: Partial<Purchase>) => setForm((current) => ({ ...current, ...changes }));

  const price = toNumber(form.price);
  const rate = form.parts > 1 ? toNumber(form.rate) : 0;
  const validPayments = price > 0 && form.parts >= 1 && form.parts <= MAX_PARTS && rate >= 0;
  const valid = form.name.trim() && validPayments;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) onSave({ ...form, name: form.name.trim(), price, rate });
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{initial ? `Edit ${initial.name}` : 'New thing to buy'}</h3>
      <div className="form-grid">
        <Field label="Name">
          <input value={form.name} onChange={(event) => updateForm({ name: event.target.value })} placeholder="e.g. Headphones" autoFocus />
        </Field>
        <Field label="Price">
          <NumberInput value={form.price} onChange={(price) => updateForm({ price })} placeholder="300" />
        </Field>
        <Field group label={form.parts > 1 ? 'First payment' : 'Buy in'} hint={form.startMonth ? undefined : "Doesn't count in any month yet"}>
          <MonthPicker
            value={form.startMonth}
            onChange={(startMonth) => updateForm({ startMonth })}
            onClear={() => updateForm({ startMonth: null })}
            clearLabel="Not decided yet"
            label={form.parts > 1 ? 'First payment' : 'Buy in'}
          />
        </Field>
        <Field label="Pay in how many months" hint={form.parts > MAX_PARTS ? `Choose up to ${MAX_PARTS} months` : '1 = all at once, 3 = e.g. Klarna'}>
          <NumberInput integer value={form.parts} onChange={(parts) => updateForm({ parts: parts ?? 0 })} />
        </Field>
        {form.parts > 1 && (
          <Field label="Interest per year (%)" hint="Leave empty if there is none">
            <NumberInput rate value={form.rate} onChange={(rate) => updateForm({ rate })} placeholder="0" />
          </Field>
        )}
      </div>

      {validPayments && form.parts > 1 && (
        <div className="note">
          <SplitPreview price={price} parts={form.parts} rate={rate} from={form.startMonth} planEnd={planEnd} formatMoney={formatMoney} />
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
