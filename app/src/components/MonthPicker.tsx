import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { currentYearMonth, monthLabel } from '../calc';
import type { YearMonth } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const POPOVER_WIDTH = 272;

const CalendarIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);

interface Props {
  value: YearMonth | null;
  onChange: (yearMonth: YearMonth) => void;
  min?: YearMonth;
  max?: YearMonth;
  placeholder?: string;
  onClear?: () => void;
  clearLabel?: string;
  disabled?: boolean;
  label?: string;
}

export default function MonthPicker({ value, onChange, min, max, placeholder = 'Pick a month', onClear, clearLabel, disabled, label }: Props) {
  const now = currentYearMonth();
  const initialMonth = value || (min && now < min ? min : max && now > max ? max : now);

  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(initialMonth.slice(0, 4)));
  const [alignRight, setAlignRight] = useState(false);

  const wrapper = useRef<HTMLSpanElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  const minYear = min ? Number(min.slice(0, 4)) : -Infinity;
  const maxYear = max ? Number(max.slice(0, 4)) : Infinity;
  const outOfRange = (yearMonth: YearMonth) => (!!min && yearMonth < min) || (!!max && yearMonth > max);

  useEffect(() => {
    if (open) setYear(Number(initialMonth.slice(0, 4)));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!open || !wrapper.current) return;
    const { left } = wrapper.current.getBoundingClientRect();
    setAlignRight(left + POPOVER_WIDTH > window.innerWidth - 8);
    popover.current?.querySelector<HTMLElement>('.mp-month.selected, .mp-month:not(:disabled)')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onMouseDown = (event: MouseEvent) => wrapper.current && !wrapper.current.contains(event.target as Node) && setOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      wrapper.current?.querySelector<HTMLElement>('.mp-button')?.focus();
    };

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const pick = (yearMonth: YearMonth) => {
    onChange(yearMonth);
    setOpen(false);
  };

  return (
    <span className={`mp ${open ? 'open' : ''}`} ref={wrapper}>
      <button
        type="button"
        className={`mp-button ${value ? '' : 'empty'}`}
        onClick={() => setOpen(!open)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label ? `${label}: ${value ? monthLabel(value, true) : placeholder}` : undefined}
      >
        <CalendarIcon />
        <span>{value ? monthLabel(value) : clearLabel || placeholder}</span>
      </button>
      {open && (
        <div className={`mp-pop ${alignRight ? 'right' : ''}`} role="dialog" aria-label={label || 'Choose a month'} ref={popover}>
          <div className="mp-head">
            <button type="button" className="mp-nav" onClick={() => setYear(year - 1)} disabled={year - 1 < minYear} aria-label="Previous year">
              ‹
            </button>
            <strong>{year}</strong>
            <button type="button" className="mp-nav" onClick={() => setYear(year + 1)} disabled={year + 1 > maxYear} aria-label="Next year">
              ›
            </button>
          </div>
          <div className="mp-grid">
            {MONTHS.map((name, index) => {
              const yearMonth = `${year}-${String(index + 1).padStart(2, '0')}`;
              return (
                <button
                  type="button"
                  key={yearMonth}
                  className={`mp-month ${yearMonth === value ? 'selected' : ''} ${yearMonth === now ? 'now' : ''}`}
                  disabled={outOfRange(yearMonth)}
                  onClick={() => pick(yearMonth)}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <div className="mp-foot">
            <button type="button" className="link small" disabled={outOfRange(now)} onClick={() => pick(now)}>
              This month
            </button>
            {onClear && (
              <button
                type="button"
                className="link small"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
              >
                {clearLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </span>
  );
}
