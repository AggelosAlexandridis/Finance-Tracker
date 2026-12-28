import { monthLabel } from '../calc';
import type { YearMonth } from '../types';

export function monthClass(yearMonth: YearMonth, now: YearMonth, upTo: YearMonth | null) {
  return [yearMonth === now && 'current', yearMonth === upTo && 'selected', upTo && yearMonth > upTo && 'after'].filter(Boolean).join(' ');
}

export const selectMonthTitle = (yearMonth: YearMonth, upTo: YearMonth | null) => (yearMonth === upTo ? 'Show all months again' : `Show totals up to ${monthLabel(yearMonth)}`);

export function OpenMonthButton({ yearMonth, onOpenMonth }: { yearMonth: YearMonth; onOpenMonth: (yearMonth: YearMonth) => void }) {
  return (
    <button
      className="open-month"
      title={`Open ${monthLabel(yearMonth)}`}
      aria-label={`Open ${monthLabel(yearMonth)}`}
      onClick={(event) => {
        event.stopPropagation();
        onOpenMonth(yearMonth);
      }}
    >
      ›
    </button>
  );
}
