import type { Plan } from './types';

const SERVER_DEFAULTS: Record<string, unknown> = { interestMethod: 'monthly', paymentMode: 'installments', every: 1, parts: 1 };

function isBlank(key: string, value: unknown) {
  if (value == null) return true;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  if (key === 'income') return false;
  return !value || value === SERVER_DEFAULTS[key];
}

function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable);
  if (!value || typeof value !== 'object') return value;

  const entries = Object.entries(value)
    .map(([key, child]): [string, unknown] => [key, comparable(child)])
    .filter(([key, child]) => !isBlank(key, child))
    .sort(([first], [second]) => first.localeCompare(second));
  return Object.fromEntries(entries);
}

// The server returns fields in its own order, fills in defaults and drops empty values, so the raw JSON of equal plans can differ.
export function samePlans(first: Plan[], second: Plan[]) {
  return JSON.stringify(comparable(first)) === JSON.stringify(comparable(second));
}
