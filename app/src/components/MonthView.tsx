import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import MonthPicker from './MonthPicker';
import { isYearMonth, monthLabel, monthsBetween, roundToCents, toNumber } from '../calc';
import CopyMonthPanel from './CopyMonthPanel';
import ExpensesCard from './ExpensesCard';
import GettingStarted from './GettingStarted';
import GoalContributionsCard from './GoalContributionsCard';
import IncomeCard from './IncomeCard';
import LoanPaymentsCard from './LoanPaymentsCard';
import MonthSummary from './MonthSummary';
import { useKeepPlace } from '../keepPlace';
import type { EditMonth, EditMonthRange, Goal, MonthDraft, ViewProps, YearMonth } from '../types';

interface Props extends ViewProps {
  selected: YearMonth;
  onSelect: (yearMonth: YearMonth) => void;
  onManageFixed: () => void;
  onNavigate: (tab: string) => void;
}

export default function MonthView({ data, update, derived, formatMoney, notify, selected, onSelect, onManageFixed, onNavigate }: Props) {
  const { timeline, schedules, goals, paymentsByMonth, summaries, now } = derived;

  const yearMonth = timeline.includes(selected) ? selected : timeline.includes(now) ? now : timeline[0];
  const index = timeline.indexOf(yearMonth);
  const planEnd = data.settings.endMonth;

  const summary = summaries[yearMonth];
  const isEmpty = !data.recurring.length && !data.loans.length && !data.goals.length && !data.purchases.length && !Object.keys(data.months).length;
  const shortBy = Math.max(0, -summary.leftover);

  const [panel, setPanel] = useState<string | null>(null);

  const keyState = useRef({ index, timeline, panel });
  keyState.current = { index, timeline, panel };

  const viewRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const rememberPlace = useKeepPlace(gridRef, pickRef, yearMonth);

  const goTo = useCallback(
    (target: YearMonth) => {
      rememberPlace();
      setPanel(null);
      onSelect(target);
    },
    [rememberPlace, onSelect],
  );

  useLayoutEffect(() => {
    const view = viewRef.current;
    const bar = barRef.current;
    const pick = pickRef.current;
    const topbar = document.querySelector<HTMLElement>('.topbar');
    if (!view || !bar || !pick || !topbar) return;

    const measure = () => {
      view.style.setProperty('--topbar-height', `${topbar.offsetHeight}px`);
      view.style.setProperty('--month-bar-height', `${bar.offsetHeight || pick.offsetHeight}px`);
    };
    measure();

    const observer = new ResizeObserver(measure);
    for (const element of [topbar, bar, pick]) observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (target instanceof HTMLElement && target.closest('.mp-pop')) return;

      const { index, timeline, panel } = keyState.current;
      if (event.key === 'ArrowLeft' && index > 0) goTo(timeline[index - 1]);
      else if (event.key === 'ArrowRight' && index < timeline.length - 1) goTo(timeline[index + 1]);
      else if (event.key === 'Escape' && panel) setPanel(null);
      else return;
      event.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goTo]);

  useEffect(() => {
    setPanel(null);
    const strip = stripRef.current;
    const chip = strip?.querySelector('.chip.active');
    if (!strip || !chip) return;
    const stripBox = strip.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    strip.scrollBy({ left: chipBox.left + chipBox.width / 2 - stripBox.left - stripBox.width / 2, behavior: 'smooth' });
  }, [yearMonth]);

  useEffect(() => {
    if (panel === 'copy') viewRef.current?.querySelector('.copy-panel')?.scrollIntoView({ block: 'nearest' });
  }, [panel]);

  const togglePanel = (name: string) => setPanel(panel === name ? null : name);

  const edit: EditMonth = (change) =>
    update((plan) => {
      const draft = (plan.months[yearMonth] ??= {}) as MonthDraft;
      draft.expenses ??= [];
      draft.loanPayments ??= {};
      draft.contributions ??= {};
      draft.skipRecurring ??= {};
      change(draft, plan);
    });

  const editRange: EditMonthRange = (from, until, change) =>
    update((plan) => {
      for (const target of monthsBetween(from, until)) {
        const draft = (plan.months[target] ??= {}) as MonthDraft;
        draft.loanPayments ??= {};
        draft.contributions ??= {};
        change(draft);
      }
    });

  const takeOut = (goal: Goal, amount: number) => {
    edit((draft) => {
      const next = roundToCents(toNumber(draft.contributions[goal.id]) - amount);
      if (next) draft.contributions[goal.id] = next;
      else delete draft.contributions[goal.id];
    });
    setPanel(null);
    notify(`Took ${formatMoney(amount)} out of ${goal.name} in ${monthLabel(yearMonth)}`);
  };

  const setRange = (key: 'startMonth' | 'endMonth', value: YearMonth) => {
    if (!isYearMonth(value)) return;

    update((plan) => {
      plan.settings[key] = value;
      if (plan.settings.endMonth < plan.settings.startMonth) {
        if (key === 'startMonth') plan.settings.endMonth = value;
        else plan.settings.startMonth = value;
      }
    });
  };

  return (
    <div className="month-view" ref={viewRef}>
      <div className="month-bar" ref={barRef}>
        <div className="toolbar">
          <div className="range">
            <span className="muted small">Showing</span>
            <MonthPicker value={data.settings.startMonth} onChange={(value) => setRange('startMonth', value)} label="Show from" />
            <span className="muted">→</span>
            <MonthPicker value={planEnd} min={data.settings.startMonth} onChange={(value) => setRange('endMonth', value)} label="Show until" />
            <span className="muted small">{timeline.length} months</span>
          </div>
          <button onClick={() => togglePanel('copy')}>⧉ Copy this month to…</button>
        </div>

        <div className="month-pick" ref={pickRef}>
          <div className="strip" ref={stripRef}>
            {timeline.map((chipYearMonth) => (
              <button key={chipYearMonth} className={`chip ${chipYearMonth === yearMonth ? 'active' : ''} ${chipYearMonth === now ? 'now' : ''}`} onClick={() => goTo(chipYearMonth)}>
                <span className="chip-month">{monthLabel(chipYearMonth)}</span>
                <span className={`chip-left ${summaries[chipYearMonth].leftover < 0 ? 'neg' : ''}`}>{formatMoney(summaries[chipYearMonth].leftover)}</span>
              </button>
            ))}
          </div>

          <div className="month-head">
            <button className="nav" onClick={() => goTo(timeline[index - 1])} disabled={index <= 0} aria-label="Previous month">
              ‹
            </button>
            <div className="head-center">
              <h2>{monthLabel(yearMonth, true)}</h2>
              {yearMonth === now ? (
                <span className="tag">this month</span>
              ) : (
                timeline.includes(now) && (
                  <button className="today" onClick={() => goTo(now)}>
                    Today
                  </button>
                )
              )}
            </div>
            <button className="nav" onClick={() => goTo(timeline[index + 1])} disabled={index >= timeline.length - 1} aria-label="Next month">
              ›
            </button>
          </div>

          <div className="kbd-hint">
            <kbd>←</kbd> <kbd>→</kbd> to change month
          </div>
        </div>
      </div>

      {isEmpty && <GettingStarted defaultIncomeText={formatMoney(data.settings.defaultIncome)} onNavigate={onNavigate} />}

      {panel === 'copy' && (
        <CopyMonthPanel yearMonth={yearMonth} planEnd={planEnd} update={update} notify={notify} onClose={() => setPanel(null)} />
      )}

      <div className="month-grid" key={yearMonth} ref={gridRef}>
        <div className="month-main">
          <IncomeCard data={data} yearMonth={yearMonth} summary={summary} edit={edit} update={update} formatMoney={formatMoney} planEnd={planEnd} />

          <ExpensesCard
            data={data}
            yearMonth={yearMonth}
            summary={summary}
            edit={edit}
            update={update}
            formatMoney={formatMoney}
            planEnd={planEnd}
            onManageFixed={onManageFixed}
            purchasePayments={paymentsByMonth[yearMonth] || []}
            onManagePurchases={() => onNavigate('purchases')}
          />

          <LoanPaymentsCard
            schedules={schedules}
            total={summary.loans}
            yearMonth={yearMonth}
            month={data.months[yearMonth]}
            planEnd={planEnd}
            panel={panel}
            onTogglePanel={togglePanel}
            onClosePanel={() => setPanel(null)}
            edit={edit}
            editRange={editRange}
            formatMoney={formatMoney}
            notify={notify}
          />

          <GoalContributionsCard
            goals={goals}
            total={summary.goals}
            yearMonth={yearMonth}
            month={data.months[yearMonth]}
            planEnd={planEnd}
            panel={panel}
            onTogglePanel={togglePanel}
            onClosePanel={() => setPanel(null)}
            edit={edit}
            editRange={editRange}
            formatMoney={formatMoney}
            notify={notify}
            shortBy={shortBy}
            onTakeOut={takeOut}
          />
        </div>

        <MonthSummary yearMonth={yearMonth} summary={summary} goals={goals} shortBy={shortBy} formatMoney={formatMoney} onTakeOut={takeOut} />
      </div>

      <div className="leftover-bar" aria-live="polite">
        <div className="grow">
          <div className="small">
            <strong>{monthLabel(yearMonth)}</strong> leftover
          </div>
          <div className="muted small">
            in {formatMoney(summary.income)} · out {formatMoney(summary.expenses + summary.loans + summary.goals)}
          </div>
        </div>
        <strong className={summary.leftover < 0 ? 'neg' : 'pos'}>{formatMoney(summary.leftover)}</strong>
      </div>
    </div>
  );
}
