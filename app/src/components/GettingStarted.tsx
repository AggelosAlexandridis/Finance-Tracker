interface Props {
  defaultIncomeText: string;
  onNavigate: (tab: string) => void;
}

export default function GettingStarted({ defaultIncomeText, onNavigate }: Props) {
  return (
    <section className="card start-card">
      <h3>👋 Getting started</h3>
      <p className="muted small">Set things up once, then plan each month here.</p>
      <div className="start-steps">
        <button onClick={() => onNavigate('settings')}>
          <strong>1. Your income</strong>
          <span>Set your default monthly income ({defaultIncomeText} now)</span>
        </button>
        <button onClick={() => onNavigate('fixed')}>
          <strong>2. Fixed expenses</strong>
          <span>EFKA, accountant, insurance every 6 months…</span>
        </button>
        <button onClick={() => onNavigate('loans')}>
          <strong>3. Loans</strong>
          <span>Amount, interest and term. Then plan installments per month.</span>
        </button>
        <button onClick={() => onNavigate('goals')}>
          <strong>4. Goals</strong>
          <span>e.g. €3,000 in savings by June</span>
        </button>
      </div>
    </section>
  );
}
