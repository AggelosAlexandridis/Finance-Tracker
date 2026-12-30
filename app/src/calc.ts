import type { Doc, Expense, FixedExpense, FormatMoney, Goal, GoalStats, Item, Loan, Month, Plan, PlanData, Purchase, PurchasePayment, Settings, YearMonth } from './types';

export const createId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const toNumber = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

// + 0 turns -0 into 0, so it is never shown as a negative amount
export const roundToCents = (amount: number) => Math.round(amount * 100) / 100 + 0;

export const isYearMonth = (value: unknown): value is YearMonth => typeof value === 'string' && /^\d{4}-\d{2}$/.test(value);

export function currentYearMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function addMonths(yearMonth: YearMonth, count: number) {
  const [year, month] = yearMonth.split('-').map(Number);
  const date = new Date(year, month - 1 + count, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthDiff(from: YearMonth, to: YearMonth) {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

export function monthLabel(yearMonth: YearMonth, long = false) {
  const [year, month] = yearMonth.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-GB', {
    month: long ? 'long' : 'short',
    year: 'numeric',
  });
}

export function monthsBetween(from: YearMonth, to: YearMonth) {
  const months: YearMonth[] = [];
  if (!isYearMonth(from) || !isYearMonth(to)) return months;
  for (let yearMonth = from; yearMonth <= to; yearMonth = addMonths(yearMonth, 1)) months.push(yearMonth);
  return months;
}

export function emptyData(): PlanData & { version: number; updatedAt: number } {
  const now = currentYearMonth();
  return {
    version: 2,
    updatedAt: 0,
    settings: { currency: 'EUR', defaultIncome: 2000, startMonth: now, endMonth: addMonths(now, 23) },
    months: {},
    recurring: [],
    loans: [],
    goals: [],
    purchases: [],
  };
}

export function normalize(input: unknown) {
  const base = emptyData();
  if (!input || typeof input !== 'object') return base;

  const data = input as Partial<PlanData> & { settings?: Partial<Settings> & { monthsToShow?: number } };
  const settings: Settings & { monthsToShow?: number } = { ...base.settings, ...(data.settings || {}) };

  // version 1 stored a month count instead of an end month
  if (!data.settings?.endMonth && data.settings?.monthsToShow) {
    settings.endMonth = addMonths(settings.startMonth, Math.max(1, toNumber(data.settings.monthsToShow)) - 1);
  }
  delete settings.monthsToShow;

  if (!isYearMonth(settings.startMonth)) settings.startMonth = base.settings.startMonth;
  if (!isYearMonth(settings.endMonth)) settings.endMonth = addMonths(settings.startMonth, 23);
  if (settings.endMonth < settings.startMonth) settings.endMonth = settings.startMonth;
  if (typeof settings.currency !== 'string' || !settings.currency) settings.currency = 'EUR';

  return {
    ...base,
    ...data,
    settings,
    months: data.months && typeof data.months === 'object' ? data.months : {},
    recurring: Array.isArray(data.recurring) ? data.recurring : [],
    loans: Array.isArray(data.loans) ? data.loans : [],
    goals: Array.isArray(data.goals) ? data.goals : [],
    purchases: Array.isArray(data.purchases) ? data.purchases : [],
  };
}

function planFields(plan: unknown): PlanData {
  const { settings, months, recurring, loans, goals, purchases } = normalize(plan);
  return { settings, months, recurring, loans, goals, purchases };
}

export function emptyPlan(name = 'New plan', from?: Plan): Plan {
  const fields = planFields(null);
  if (from?.settings) fields.settings.currency = from.settings.currency;
  return { id: createId(), name, createdAt: Date.now(), ...fields };
}

export function copyPlan(plan: Plan, name: string): Plan {
  return { ...structuredClone(plan), id: createId(), name, createdAt: Date.now() };
}

export function normalizeDoc(input: unknown): Doc {
  const doc = input as (Partial<Doc> & { settings?: unknown }) | null | undefined;
  if (doc && Array.isArray(doc.plans) && doc.plans.length) {
    const seenIds = new Set();
    const plans = doc.plans.map((plan, index) => {
      let id = typeof plan.id === 'string' && plan.id ? plan.id : createId();
      if (seenIds.has(id)) id = createId();
      seenIds.add(id);
      const name = typeof plan.name === 'string' && plan.name.trim() ? plan.name : `Plan ${index + 1}`;
      return { id, name, createdAt: plan.createdAt || 0, ...planFields(plan) };
    });
    return { version: 3, updatedAt: doc.updatedAt || 0, rev: doc.rev, plans };
  }

  if (doc && typeof doc === 'object' && doc.settings) {
    return { version: 3, updatedAt: doc.updatedAt || 0, rev: doc.rev, plans: [{ id: 'main', name: 'Plan A', createdAt: 0, ...planFields(doc) }] };
  }

  return { version: 3, updatedAt: 0, plans: [{ ...emptyPlan('My plan'), id: 'main' }] };
}

export function hasContent(month: Month | undefined) {
  if (!month) return false;
  return (
    month.income != null ||
    (month.incomes && month.incomes.length > 0) ||
    (month.expenses && month.expenses.length > 0) ||
    Object.values(month.loanPayments || {}).some((payment) => toNumber(payment) > 0) ||
    Object.values(month.contributions || {}).some((contribution) => toNumber(contribution) !== 0)
  );
}

export function buildTimeline(data: PlanData) {
  const { startMonth, endMonth } = data.settings;
  return monthsBetween(startMonth, endMonth < startMonth ? startMonth : endMonth);
}

export function expenseAmount(expense: Pick<Expense, 'amount' | 'items'>) {
  if (!expense.items?.length) return toNumber(expense.amount);
  return roundToCents(expense.items.reduce((sum, item) => sum + toNumber(item.amount), 0));
}

export const breakdownText = (items: Item[], formatMoney: FormatMoney) => items.map((item) => `${item.name || '…'} ${formatMoney(item.amount)}`).join(' · ');

export const cloneItems = (items: Item[] | undefined) => (items || []).map((item) => ({ ...item, id: createId() }));

export const recurringEvery = (fixed: Pick<FixedExpense, 'every'>) => Math.max(1, Math.floor(toNumber(fixed.every)) || 1);

export function recurringActive(fixed: FixedExpense, yearMonth: YearMonth) {
  if (yearMonth < fixed.startMonth || (fixed.endMonth && yearMonth > fixed.endMonth)) return false;
  return monthDiff(fixed.startMonth, yearMonth) % recurringEvery(fixed) === 0;
}

export function nextDue(fixed: FixedExpense, from: YearMonth) {
  const every = recurringEvery(fixed);
  const cyclesUntilDue = Math.max(0, Math.ceil(monthDiff(fixed.startMonth, from) / every));
  const due = addMonths(fixed.startMonth, cyclesUntilDue * every);
  return fixed.endMonth && due > fixed.endMonth ? null : due;
}

export function everyLabel(fixed: FixedExpense) {
  const every = recurringEvery(fixed);
  if (every === 1) return 'every month';
  if (every === 12) return 'every year';
  return `every ${every} months`;
}

/** Start of the changed version when a fixed expense changes "only from" a month: it keeps the old cycle if the cycle didn't change. */
export function splitStart(old: FixedExpense, changed: FixedExpense, applyFrom: YearMonth) {
  return recurringEvery(changed) === recurringEvery(old) ? nextDue({ ...old, endMonth: null }, applyFrom)! : applyFrom;
}

/** Removes skips and "edited for this month" copies in months where their fixed expense no longer applies (deleted, moved or off-cycle). */
export function pruneFixedLinks(plan: Plan) {
  const fixedById = new Map(plan.recurring.map((fixed) => [fixed.id, fixed]));
  const applies = (id: string, yearMonth: YearMonth) => {
    const fixed = fixedById.get(id);
    return !!fixed && recurringActive(fixed, yearMonth);
  };

  for (const [yearMonth, month] of Object.entries(plan.months)) {
    if (month.skipRecurring) {
      for (const id of Object.keys(month.skipRecurring)) if (!applies(id, yearMonth)) delete month.skipRecurring[id];
    }
    if (month.expenses) month.expenses = month.expenses.filter((expense) => !expense.fromRecurring || applies(expense.fromRecurring, yearMonth));
  }
}

export function fixedForMonth(data: PlanData, yearMonth: YearMonth) {
  const skipped = data.months[yearMonth]?.skipRecurring || {};
  return data.recurring.filter((fixed) => recurringActive(fixed, yearMonth)).map((fixed) => ({ fixedExpense: fixed, skipped: !!skipped[fixed.id] }));
}

function equalPayment(amount: number, monthlyRate: number, months: number) {
  if (monthlyRate === 0) return amount / months;
  return (amount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
}

/** Equal monthly payments for a purchase paid in parts; the last one absorbs the rounding so they add up exactly. */
export function splitPayments(price: number | null, parts: number, annualRate: number | null = 0): number[] {
  const count = Math.max(1, Math.floor(toNumber(parts)) || 1);
  const monthlyRate = Math.max(0, toNumber(annualRate)) / 100 / 12;
  const payment = equalPayment(toNumber(price), monthlyRate, count);

  const total = roundToCents(payment * count);
  const regular = roundToCents(payment);
  const last = roundToCents(total - regular * (count - 1));
  return [...Array(count - 1).fill(regular), last];
}

export function purchasePayments(purchase: Purchase): PurchasePayment[] {
  const { startMonth, price, parts, rate } = purchase;
  if (!startMonth) return [];
  return splitPayments(price, parts, rate).map((amount, index) => ({ purchase, yearMonth: addMonths(startMonth, index), part: index + 1, amount }));
}

export function fixedInstallment(loan: Loan) {
  if (toNumber(loan.installment) > 0) return toNumber(loan.installment);

  const principal = toNumber(loan.principal);
  const months = toNumber(loan.termMonths);
  const monthlyRate = toNumber(loan.annualRate) / 100 / 12;
  if (principal <= 0 || months <= 0) return 0;
  return equalPayment(principal, monthlyRate, months);
}

const DAY_MS = 24 * 60 * 60 * 1000;

const clampDay = (day: number | null, fallback: number) => Math.min(28, Math.max(1, Math.floor(toNumber(day)) || fallback));

// UTC, so daylight saving can't shift the day count
function daysBetween(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  return Math.round((Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)) / DAY_MS);
}

/** Daily-interest loans: payments fall on payDay, the first one on firstDay; the first period's interest counts from fromDay of the month before the start. */
export function loanPaymentDates(loan: Loan) {
  const payDay = clampDay(loan.paymentDay, 20);
  return {
    payDay,
    firstDay: clampDay(loan.firstPaymentDay, payDay),
    fromDay: clampDay(loan.interestFromDay, payDay),
  };
}

interface LoanRow {
  yearMonth: YearMonth;
  opening: number;
  installments: number;
  interest: number;
  payment: number;
  closing: number;
  days: number | null;
}

/**
 * Month-by-month simulation: interest accrues on the opening balance, then the payment
 * (installments × installment, or a free € amount) is taken, capped at what is owed.
 * Monthly interest is balance × rate / 12; daily is balance × rate × days / 365 rounded to cents, as banks do.
 */
export function loanSchedule(loan: Loan, months: PlanData['months'], until: YearMonth) {
  const byAmount = loan.paymentMode === 'amount';
  const installment = byAmount ? 0 : fixedInstallment(loan);
  const rate = toNumber(loan.annualRate) / 100 / 12;
  const daily = loan.interestMethod === 'daily';
  const { payDay, firstDay, fromDay } = loanPaymentDates(loan);

  let lastDate = `${addMonths(loan.startMonth, -1)}-${String(fromDay).padStart(2, '0')}`;
  let balance = toNumber(loan.principal);
  let totalInterest = 0;
  let totalPaid = 0;
  let installmentsPaid = 0;
  let payoffMonth: YearMonth | null = null;

  const rows: LoanRow[] = [];
  const byMonth: Record<YearMonth, LoanRow | undefined> = {};
  const span = monthDiff(loan.startMonth, until);

  for (let monthIndex = 0; monthIndex <= span; monthIndex++) {
    const yearMonth = addMonths(loan.startMonth, monthIndex);
    const opening = balance;
    const planned = Math.max(0, toNumber(months[yearMonth]?.loanPayments?.[loan.id]));
    const installments = byAmount ? planned : Math.floor(planned);

    let interest = 0;
    let payment = 0;
    let days: number | null = null;

    if (daily) {
      const date = `${yearMonth}-${String(monthIndex === 0 ? firstDay : payDay).padStart(2, '0')}`;
      days = daysBetween(lastDate, date);
      lastDate = date;
    }

    if (opening > 0.005) {
      interest = daily ? roundToCents((opening * toNumber(loan.annualRate)) / 100 * toNumber(days) / 365 + Number.EPSILON) : opening * rate;
      const statementInterest = loan.interestOverrides?.[yearMonth];
      if (statementInterest != null && Number.isFinite(Number(statementInterest))) {
        interest = Math.max(0, Number(statementInterest));
      }

      payment = Math.min(byAmount ? installments : installments * installment, opening + interest);
      balance = opening + interest - payment;
      if (balance < 0.005) {
        balance = 0;
        payoffMonth ??= yearMonth;
      }
      if (payment > 0 && !byAmount) installmentsPaid += Math.min(installments, Math.ceil(payment / installment - 1e-9));
    } else {
      balance = 0;
    }

    totalInterest += interest;
    totalPaid += payment;
    const row = { yearMonth, opening, installments, interest, payment, closing: balance, days };
    rows.push(row);
    byMonth[yearMonth] = row;
  }

  return { loan, byAmount, installment, rate, rows, byMonth, endBalance: balance, totalInterest, totalPaid, installmentsPaid, payoffMonth };
}

export function projectPayoff(balance: number, rate: number, installment: number) {
  if (balance <= 0.005) return { months: 0, interest: 0 };
  if (installment <= balance * rate) return null;

  let remaining = balance;
  let months = 0;
  let interest = 0;
  while (remaining > 0.005 && months < 1200) {
    const monthInterest = remaining * rate;
    interest += monthInterest;
    remaining = remaining + monthInterest - Math.min(installment, remaining + monthInterest);
    months++;
  }
  return { months, interest };
}

interface GoalRow {
  yearMonth: YearMonth;
  contribution: number;
  saved: number;
}

type GoalStatus = 'reached' | 'on-track' | 'missed' | 'behind' | 'projected' | 'no-plan';

export function goalStats(goal: Goal, months: PlanData['months'], timeline: YearMonth[], now: YearMonth) {
  const target = toNumber(goal.target);
  const start = toNumber(goal.startingAmount);

  let saved = start;
  let savedToDate = start;
  let atDeadline = start;
  let reachedMonth: YearMonth | null = target > 0 && start >= target ? timeline[0] : null;

  let contributionSum = 0;
  let contributionCount = 0;
  let lastContributionMonth: YearMonth | null = null;

  const rows: GoalRow[] = [];
  const byMonth: Record<YearMonth, GoalRow | undefined> = {};

  for (const yearMonth of timeline) {
    const contribution = toNumber(months[yearMonth]?.contributions?.[goal.id]);
    saved += contribution;

    if (contribution > 0) {
      contributionSum += contribution;
      contributionCount++;
      lastContributionMonth = yearMonth;
    }

    if (yearMonth <= now) savedToDate = saved;
    if (goal.deadline && yearMonth <= goal.deadline) atDeadline = saved;
    if (!reachedMonth && target > 0 && saved >= target) reachedMonth = yearMonth;

    const row = { yearMonth, contribution, saved };
    rows.push(row);
    byMonth[yearMonth] = row;
  }

  const stats = {
    goal,
    target,
    total: saved,
    savedToDate,
    remaining: Math.max(0, target - saved),
    reachedMonth,
    rows,
    byMonth,
    status: 'no-plan' as GoalStatus,
    atDeadline,
    shortfall: 0,
    monthsLeft: 0,
    extraPerMonth: 0,
    averagePerMonth: 0,
    estimatedMonth: null as YearMonth | null,
  };

  if (goal.deadline) {
    const shortfall = Math.max(0, target - atDeadline);
    const monthsLeft = monthDiff(now, goal.deadline) + 1;
    stats.shortfall = shortfall;
    stats.monthsLeft = monthsLeft;
    stats.extraPerMonth = shortfall > 0 && monthsLeft > 0 ? shortfall / monthsLeft : 0;

    if (savedToDate >= target) stats.status = 'reached';
    else if (shortfall <= 0) stats.status = 'on-track';
    else if (monthsLeft <= 0) stats.status = 'missed';
    else stats.status = 'behind';
  } else {
    const average = contributionCount ? contributionSum / contributionCount : 0;
    stats.averagePerMonth = average;
    if (!reachedMonth && stats.remaining > 0 && average > 0) {
      stats.estimatedMonth = addMonths(lastContributionMonth || timeline.at(-1)!, Math.ceil(stats.remaining / average));
    }

    if (savedToDate >= target) stats.status = 'reached';
    else if (reachedMonth) stats.status = 'on-track';
    else if (stats.estimatedMonth) stats.status = 'projected';
  }

  return stats;
}

export function goalBalance(stats: GoalStats, yearMonth: YearMonth) {
  return stats.byMonth[yearMonth]?.saved ?? toNumber(stats.goal.startingAmount);
}

interface Summary {
  income: number;
  mainIncome: number;
  otherIncome: number;
  fixed: number;
  oneOff: number;
  purchases: number;
  expenses: number;
  loans: number;
  goals: number;
  goalsIn: number;
  goalsOut: number;
  leftover: number;
}

export function derive(data: PlanData, now: YearMonth = currentYearMonth()) {
  const timeline = buildTimeline(data);
  const last = timeline.at(-1)!;
  const schedules = data.loans.map((loan) => loanSchedule(loan, data.months, last));

  // contributions made before the visible range still count toward a goal
  let earliest = timeline[0];
  for (const [yearMonth, month] of Object.entries(data.months)) if (isYearMonth(yearMonth) && hasContent(month) && yearMonth < earliest) earliest = yearMonth;
  const goalTimeline = earliest < timeline[0] ? monthsBetween(earliest, last) : timeline;
  const goals = data.goals.map((goal) => goalStats(goal, data.months, goalTimeline, now));
  const goalIds = new Set(data.goals.map((goal) => goal.id));

  const paymentsByMonth: Record<YearMonth, PurchasePayment[] | undefined> = {};
  for (const payment of data.purchases.flatMap(purchasePayments)) (paymentsByMonth[payment.yearMonth] ??= []).push(payment);

  const summaries: Record<YearMonth, Summary> = {};
  for (const yearMonth of timeline) {
    const month = data.months[yearMonth] || {};
    const mainIncome = month.income ?? toNumber(data.settings.defaultIncome);
    const otherIncome = (month.incomes || []).reduce((sum, line) => sum + toNumber(line.amount), 0);
    const income = mainIncome + otherIncome;

    const fixed = fixedForMonth(data, yearMonth).reduce((sum, { fixedExpense, skipped }) => sum + (skipped ? 0 : expenseAmount(fixedExpense)), 0);
    const oneOff = (month.expenses || []).reduce((sum, expense) => sum + expenseAmount(expense), 0);
    const purchases = (paymentsByMonth[yearMonth] || []).reduce((sum, payment) => sum + payment.amount, 0);
    const expenses = fixed + oneOff + purchases;

    const loans = schedules.reduce((sum, schedule) => sum + (schedule.byMonth[yearMonth]?.payment || 0), 0);

    const contributions = Object.entries(month.contributions || {}).filter(([id]) => goalIds.has(id)).map(([, amount]) => toNumber(amount));
    const goalsIn = contributions.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
    const goalsOut = -contributions.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
    const goalsTotal = goalsIn - goalsOut;

    summaries[yearMonth] = {
      income,
      mainIncome,
      otherIncome,
      fixed,
      oneOff,
      purchases,
      expenses,
      loans,
      goals: goalsTotal,
      goalsIn,
      goalsOut,
      leftover: roundToCents(income - expenses - loans - goalsTotal),
    };
  }

  return { timeline, schedules, goals, paymentsByMonth, summaries, now };
}
