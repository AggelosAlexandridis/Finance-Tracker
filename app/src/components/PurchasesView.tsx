import { useState } from 'react';
import PurchaseForm from './PurchaseForm';
import SplitPreview from './SplitPreview';
import { addMonths, monthLabel, purchasePayments, toNumber } from '../calc';
import { Stat } from './ui';
import { useConfirm } from './ConfirmDialog';
import type { FormatMoney, Purchase, PurchasePayment, ViewProps, YearMonth } from '../types';

const sumPayments = (payments: PurchasePayment[] = []) => payments.reduce((sum, payment) => sum + payment.amount, 0);

export default function PurchasesView({ data, update, derived, formatMoney, notify }: ViewProps) {
  const confirm = useConfirm();

  const [editing, setEditing] = useState<string | null>(null);

  const { paymentsByMonth, now } = derived;
  const nextMonth = addMonths(now, 1);
  const planEnd = data.settings.endMonth;

  const isPaidOff = (purchase: Purchase) => !!purchase.startMonth && addMonths(purchase.startMonth, purchase.parts - 1) < now;
  const undecided = data.purchases.filter((purchase) => !purchase.startMonth);
  const planned = data.purchases.filter((purchase) => purchase.startMonth && !isPaidOff(purchase));
  const paidOff = data.purchases.filter(isPaidOff);

  const upcomingMonths = Object.keys(paymentsByMonth).filter((yearMonth) => yearMonth >= now).sort();
  const leftToPay = upcomingMonths.reduce((sum, yearMonth) => sum + sumPayments(paymentsByMonth[yearMonth]), 0);
  const undecidedTotal = undecided.reduce((sum, purchase) => sum + toNumber(purchase.price), 0);

  const save = (purchase: Purchase) => {
    update((plan) => {
      const index = plan.purchases.findIndex((other) => other.id === purchase.id);
      if (index >= 0) plan.purchases[index] = purchase;
      else plan.purchases.push(purchase);
    });
    setEditing(null);
  };

  const remove = async (purchase: Purchase) => {
    if (!(await confirm(`Delete "${purchase.name}" and all its payments, including past ones?`, { confirmLabel: 'Delete', danger: true }))) return;
    update((plan) => {
      plan.purchases = plan.purchases.filter((other) => other.id !== purchase.id);
    });
    notify(`Deleted ${purchase.name}`);
  };

  const renderSection = (title: string, purchases: Purchase[]) =>
    purchases.length > 0 && (
      <>
        <h3 className="section-title muted">{title}</h3>
        <div className="cards">
          {purchases.map((purchase) =>
            editing === purchase.id ? (
              <PurchaseForm key={purchase.id} initial={purchase} now={now} planEnd={planEnd} formatMoney={formatMoney} onSave={save} onCancel={() => setEditing(null)} />
            ) : (
              <PurchaseCard
                key={purchase.id}
                purchase={purchase}
                now={now}
                planEnd={planEnd}
                formatMoney={formatMoney}
                onEdit={() => setEditing(purchase.id)}
                onDelete={() => remove(purchase)}
              />
            ),
          )}
        </div>
      </>
    );

  return (
    <div>
      <div className="view-head">
        <div>
          <h2>Things to buy</h2>
          <div className="muted small">Once you pick a month, the payments count in the expenses and leftover of each month.</div>
        </div>
        {editing !== 'new' && (
          <button className="primary" onClick={() => setEditing('new')}>
            + Add thing to buy
          </button>
        )}
      </div>

      {data.purchases.length > 0 && (
        <div className="stats cards-stats">
          <Stat label={`Needed in ${monthLabel(now)}`} value={formatMoney(sumPayments(paymentsByMonth[now]))} />
          <Stat label={`Needed in ${monthLabel(nextMonth)}`} value={formatMoney(sumPayments(paymentsByMonth[nextMonth]))} />
          <Stat label={`Left to pay from ${monthLabel(now)}`} value={formatMoney(leftToPay)} />
          {undecided.length > 0 && <Stat label="No month yet" value={formatMoney(undecidedTotal)} />}
        </div>
      )}

      {editing === 'new' && <PurchaseForm now={now} planEnd={planEnd} formatMoney={formatMoney} onSave={save} onCancel={() => setEditing(null)} />}

      {data.purchases.length === 0 && editing !== 'new' && (
        <p className="empty">Nothing here yet. Add something you want to buy, e.g. "Headphones: €300, paid in 3 months".</p>
      )}

      {upcomingMonths.length > 0 && <MonthlyPayments months={upcomingMonths} paymentsByMonth={paymentsByMonth} now={now} formatMoney={formatMoney} />}

      {renderSection('Planned', planned)}
      {renderSection('No month yet', undecided)}
      {renderSection('Paid off', paidOff)}
    </div>
  );
}

interface MonthlyPaymentsProps {
  months: YearMonth[];
  paymentsByMonth: ViewProps['derived']['paymentsByMonth'];
  now: YearMonth;
  formatMoney: FormatMoney;
}

function MonthlyPayments({ months, paymentsByMonth, now, formatMoney }: MonthlyPaymentsProps) {
  return (
    <>
      <h3 className="section-title muted">What you need each month</h3>
      <div className="card table-wrap">
        <table className="purchase-months">
          <thead>
            <tr>
              <th>Month</th>
              <th>Payments</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {months.map((yearMonth) => (
              <tr key={yearMonth} className={yearMonth === now ? 'current' : ''}>
                <td>{monthLabel(yearMonth)}</td>
                <td>{paymentsByMonth[yearMonth]?.map(({ purchase, amount }) => `${purchase.name} ${formatMoney(amount)}`).join(' · ')}</td>
                <td>
                  <strong>{formatMoney(sumPayments(paymentsByMonth[yearMonth]))}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface PurchaseCardProps {
  purchase: Purchase;
  now: YearMonth;
  planEnd: YearMonth;
  formatMoney: FormatMoney;
  onEdit: () => void;
  onDelete: () => void;
}

function PurchaseCard({ purchase, now, planEnd, formatMoney, onEdit, onDelete }: PurchaseCardProps) {
  const { name, price, parts, rate, startMonth } = purchase;
  const paymentNow = purchasePayments(purchase).find((payment) => payment.yearMonth === now);

  return (
    <div className="card">
      <div className="card-head purchase-head">
        <div>
          <h3>
            {name} · {formatMoney(price)}
          </h3>
          {parts > 1 ? (
            <SplitPreview price={toNumber(price)} parts={parts} rate={rate} from={startMonth} planEnd={planEnd} formatMoney={formatMoney} />
          ) : (
            <div className="muted small">{startMonth ? `Paid at once in ${monthLabel(startMonth, true)}` : 'Paid at once'}</div>
          )}
          {paymentNow && parts > 1 && (
            <div className="muted small">
              This month: payment {paymentNow.part} of {parts}
            </div>
          )}
        </div>
        <div className="actions">
          <button onClick={onEdit}>Edit</button>
          <button className="danger" onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
