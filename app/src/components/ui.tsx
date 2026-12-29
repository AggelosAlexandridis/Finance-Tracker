import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import MonthPicker from './MonthPicker';
import { isYearMonth } from '../calc';
import type { FormatMoney, Item, YearMonth } from '../types';

export function parseAmount(input: string, loneSeparatorIsDecimal = false) {
  let text = String(input).replace(/[\s€$£ ]/g, '');
  if (text === '') return null;

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    text = text.split(thousands).join('').replace(decimal, '.');
  } else if (lastComma >= 0 || lastDot >= 0) {
    // A lone separator followed by exactly 3 digits ("2,750", "1.000") is a thousands separator, otherwise a decimal point.
    const separator = lastComma >= 0 ? ',' : '.';
    const parts = text.split(separator);
    const isThousands = !loneSeparatorIsDecimal && (parts.length > 2 || new RegExp(`^[-+]?[1-9]\\d{0,2}\\${separator}\\d{3}$`).test(text));
    text = isThousands ? parts.join('') : text.replace(separator, '.');
  }

  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(text)) return NaN;
  return Number(text);
}

const toText = (value: number | null | undefined) => (value == null || Number.isNaN(value) ? '' : String(value));

interface NumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  integer?: boolean;
  /** for percentages, where 4.125 is never four thousand */
  rate?: boolean;
}

export function NumberInput({ value, onChange, className = '', integer = false, rate = false, ...rest }: NumberInputProps) {
  const [text, setText] = useState(toText(value));
  const focused = useRef(false);

  const invalid = Number.isNaN(parseAmount(text, rate));

  useEffect(() => {
    if (!focused.current) setText(toText(value));
  }, [value]);

  return (
    <input
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      className={`num ${className} ${invalid ? 'invalid' : ''}`}
      aria-invalid={invalid || undefined}
      title={invalid ? 'Not a number, so it was not saved' : rest.title}
      value={text}
      onFocus={(event) => {
        focused.current = true;
        event.target.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(toText(value));
      }}
      onChange={(event) => {
        setText(event.target.value);
        const amount = parseAmount(event.target.value, rate);
        if (amount === null) return onChange(null);
        if (Number.isFinite(amount)) onChange(integer ? Math.floor(amount) : amount);
      }}
      {...rest}
    />
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone || ''}`}>{value}</div>
    </div>
  );
}

const percent = (fraction: number | null | undefined) => `${Math.max(0, Math.min(1, fraction || 0)) * 100}%`;

export function Bar({ value, planned, big }: { value: number | null | undefined; planned?: number; big?: boolean }) {
  return (
    <div className={`bar ${big ? 'big' : ''}`}>
      {planned != null && <div className="bar-planned" style={{ width: percent(planned) }} />}
      <div className="bar-fill" style={{ width: percent(value) }} />
    </div>
  );
}

export function Field({ label, hint, children, group }: { label: string; hint?: string; children: ReactNode; group?: boolean }) {
  const Tag = group ? 'div' : 'label';

  return (
    <Tag className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </Tag>
  );
}

interface ItemsEditorProps {
  items: Item[];
  onChange: (items: Item[]) => void;
  formatMoney: FormatMoney;
  newId: () => string;
}

export function ItemsEditor({ items, onChange, formatMoney, newId }: ItemsEditorProps) {
  const updateItem = (id: string, patch: Partial<Item>) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <div className="items-editor">
      {items.map((item) => (
        <div className="item-row" key={item.id}>
          <input className="name" value={item.name} placeholder="e.g. Gas" onChange={(event) => updateItem(item.id, { name: event.target.value })} />
          <NumberInput value={item.amount} placeholder="0" onChange={(amount) => updateItem(item.id, { amount: amount ?? 0 })} />
          <button type="button" className="icon" title="Remove" onClick={() => onChange(items.filter((other) => other.id !== item.id))}>
            ×
          </button>
        </div>
      ))}
      <div className="item-foot">
        <button type="button" className="link" onClick={() => onChange([...items, { id: newId(), name: '', amount: null }])}>
          + Add breakdown item
        </button>
        {items.length > 0 && <span className="muted small">Total {formatMoney(total)}</span>}
      </div>
    </div>
  );
}

interface RepeatPanelProps {
  children: ReactNode;
  from: YearMonth;
  planEnd: YearMonth;
  actionLabel: string;
  onApply: (until: YearMonth) => void;
  onApplyNoEnd?: () => void;
  onClose: () => void;
}

export function RepeatPanel({ children, from, planEnd, actionLabel, onApply, onApplyNoEnd, onClose }: RepeatPanelProps) {
  const [until, setUntil] = useState<YearMonth | null>(planEnd >= from ? planEnd : from);

  const valid = until === null || (isYearMonth(until) && until >= from);

  const apply = () => {
    if (until === null) onApplyNoEnd?.();
    else onApply(until);
  };

  return (
    <div className="repeat-panel">
      <div className="repeat-text">{children}</div>
      <div className="row">
        <span className="row-tight">
          until
          <MonthPicker value={until} onChange={setUntil} min={from} onClear={onApplyNoEnd ? () => setUntil(null) : undefined} clearLabel={onApplyNoEnd ? 'No end' : undefined} label="Until" />
        </span>
        {planEnd >= from && until !== planEnd && (
          <button type="button" className="link small" onClick={() => setUntil(planEnd)}>
            end of plan
          </button>
        )}
        <span className="grow" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!valid} onClick={apply}>
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
