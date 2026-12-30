import { addMonths, monthLabel, splitPayments } from '../calc';
import type { FormatMoney, YearMonth } from '../types';

interface Props {
  price: number;
  parts: number;
  rate: number | null;
  from: YearMonth | null;
  planEnd: YearMonth;
  formatMoney: FormatMoney;
}

export default function SplitPreview({ price, parts, rate, from, planEnd, formatMoney }: Props) {
  const payments = splitPayments(price, parts, rate);
  const total = payments.reduce((sum, amount) => sum + amount, 0);
  const sameAmount = payments.every((amount) => amount === payments[0]);

  const lastMonth = from && addMonths(from, parts - 1);

  return (
    <div className="muted small">
      {sameAmount ? `${parts} × ${formatMoney(payments[0])}` : `${parts - 1} × ${formatMoney(payments[0])} + ${formatMoney(payments.at(-1))}`}
      {from && lastMonth && `, ${monthLabel(from)} to ${monthLabel(lastMonth)}`}
      {' · '}
      {formatMoney(total)} in total{total - price > 0.005 && <> ({formatMoney(total - price)} interest)</>}
      {lastMonth && lastMonth > planEnd && <span className="neg"> · the last payments are after the plan ends ({monthLabel(planEnd)})</span>}
    </div>
  );
}
