import type * as Db from '../generated/prisma/client.ts';

type Loose = Record<string, any>;

export interface DocInput extends Loose {
  rev?: number;
  updatedAt?: number;
  client?: string;
  seq?: number;
  plans?: Loose[];
}

export interface Rows {
  plans: Db.Plan[];
  monthIncomes: Db.MonthIncome[];
  incomeLines: Db.IncomeLine[];
  fixedExpenses: Db.FixedExpense[];
  fixedExpenseItems: Db.FixedExpenseItem[];
  fixedExpenseSkips: Db.FixedExpenseSkip[];
  expenses: Db.Expense[];
  expenseItems: Db.ExpenseItem[];
  loans: Db.Loan[];
  loanPayments: Db.LoanPayment[];
  loanInterestOverrides: Db.LoanInterestOverride[];
  goals: Db.Goal[];
  goalContributions: Db.GoalContribution[];
  purchases: Db.Purchase[];
}

interface KnownIds {
  fixedExpenses: Set<string>;
  loans: Set<string>;
  goals: Set<string>;
}

interface Positioned {
  position: number;
}

interface MonthPositioned extends Positioned {
  month: string;
}

interface ItemRow extends Positioned {
  id: string;
  name: string;
  amount: number | null;
}

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toNumberOrNull = (value: unknown) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));

const toIntegerOrNull = (value: unknown) => {
  const parsed = toNumberOrNull(value);
  return parsed == null ? null : Math.round(parsed);
};

const toText = (value: unknown, fallback = '') => {
  if (typeof value === 'string') return value;
  return value == null ? fallback : String(value);
};

function uniqueIds() {
  const seen = new Set<string>();
  let counter = 0;

  return (id: unknown) => {
    let unique = typeof id === 'string' && id ? id : `gen-${++counter}`;
    while (seen.has(unique)) unique = `${id || 'gen'}~${++counter}`;
    seen.add(unique);
    return unique;
  };
}

function splitColumns(split: Loose | undefined) {
  if (!split || typeof split !== 'object' || !split.id) {
    return { splitId: null, splitPart: null, splitParts: null, splitPrice: null, splitRate: null };
  }
  return {
    splitId: toText(split.id),
    splitPart: toIntegerOrNull(split.part),
    splitParts: toIntegerOrNull(split.parts),
    splitPrice: toNumberOrNull(split.price),
    splitRate: toNumberOrNull(split.rate),
  };
}

function toItemRows(items: Loose[] | undefined) {
  const itemIds = uniqueIds();
  return (items || []).map((item, position) => ({
    id: itemIds(item.id),
    position,
    name: toText(item.name),
    amount: toNumberOrNull(item.amount),
  }));
}

function addFixedExpenses(rows: Rows, planId: string, fixedExpenses: Loose[] | undefined) {
  const fixedExpenseIds = uniqueIds();
  const knownIds = new Set<string>();

  (fixedExpenses || []).forEach((fixedExpense, position) => {
    const id = fixedExpenseIds(fixedExpense.id);
    knownIds.add(id);

    rows.fixedExpenses.push({
      planId,
      id,
      position,
      name: toText(fixedExpense.name),
      amount: toNumber(fixedExpense.amount),
      startMonth: toText(fixedExpense.startMonth),
      endMonth: fixedExpense.endMonth || null,
      every: Math.max(1, Math.round(toNumber(fixedExpense.every, 1)) || 1),
    });
    for (const item of toItemRows(fixedExpense.items)) rows.fixedExpenseItems.push({ planId, fixedExpenseId: id, ...item });
  });
  return knownIds;
}

function addLoans(rows: Rows, planId: string, loans: Loose[] | undefined) {
  const loanIds = uniqueIds();
  const knownIds = new Set<string>();

  (loans || []).forEach((loan, position) => {
    const id = loanIds(loan.id);
    knownIds.add(id);

    rows.loans.push({
      planId,
      id,
      position,
      name: toText(loan.name),
      principal: toNumber(loan.principal),
      annualRate: toNumber(loan.annualRate),
      termMonths: toIntegerOrNull(loan.termMonths),
      installment: toNumberOrNull(loan.installment),
      startMonth: toText(loan.startMonth),
      paymentMode: loan.paymentMode === 'amount' ? 'amount' : 'installments',
      interestMethod: loan.interestMethod === 'daily' ? 'daily' : 'monthly',
      paymentDay: toIntegerOrNull(loan.paymentDay),
      firstPaymentDay: toIntegerOrNull(loan.firstPaymentDay),
      interestFromDay: toIntegerOrNull(loan.interestFromDay),
    });
    for (const [month, interest] of Object.entries(loan.interestOverrides || {})) {
      const amount = toNumberOrNull(interest);
      if (amount != null) rows.loanInterestOverrides.push({ planId, loanId: id, month, amount });
    }
  });
  return knownIds;
}

function addGoals(rows: Rows, planId: string, goals: Loose[] | undefined) {
  const goalIds = uniqueIds();
  const knownIds = new Set<string>();

  (goals || []).forEach((goal, position) => {
    const id = goalIds(goal.id);
    knownIds.add(id);

    rows.goals.push({
      planId,
      id,
      position,
      name: toText(goal.name),
      target: toNumber(goal.target),
      deadline: goal.deadline || null,
      startingAmount: toNumber(goal.startingAmount),
    });
  });
  return knownIds;
}

function addPurchases(rows: Rows, planId: string, purchases: Loose[] | undefined) {
  const purchaseIds = uniqueIds();

  (purchases || []).forEach((purchase, position) => {
    rows.purchases.push({
      planId,
      id: purchaseIds(purchase.id),
      position,
      name: toText(purchase.name),
      price: toNumber(purchase.price),
      startMonth: purchase.startMonth || null,
      parts: Math.max(1, Math.round(toNumber(purchase.parts, 1))),
      rate: toNumber(purchase.rate),
    });
  });
}

function addMonths(rows: Rows, planId: string, months: Loose | undefined, knownIds: KnownIds) {
  const expenseIds = uniqueIds();
  const incomeIds = uniqueIds();

  for (const [month, monthData] of Object.entries<Loose>(months || {})) {
    if (!monthData || typeof monthData !== 'object') continue;

    const mainIncome = toNumberOrNull(monthData.income);
    if (mainIncome != null) rows.monthIncomes.push({ planId, month, amount: mainIncome });

    (monthData.incomes || []).forEach((line: Loose, position: number) => {
      rows.incomeLines.push({ planId, id: incomeIds(line.id), month, position, name: toText(line.name), amount: toNumber(line.amount) });
    });

    (monthData.expenses || []).forEach((expense: Loose, position: number) => {
      const id = expenseIds(expense.id);
      rows.expenses.push({
        planId,
        id,
        month,
        position,
        name: toText(expense.name),
        amount: toNumber(expense.amount),
        fromFixedExpenseId: knownIds.fixedExpenses.has(expense.fromRecurring) ? expense.fromRecurring : null,
        ...splitColumns(expense.split),
      });
      for (const item of toItemRows(expense.items)) rows.expenseItems.push({ planId, expenseId: id, ...item });
    });

    for (const [fixedExpenseId, skipped] of Object.entries(monthData.skipRecurring || {})) {
      if (skipped && knownIds.fixedExpenses.has(fixedExpenseId)) rows.fixedExpenseSkips.push({ planId, fixedExpenseId, month });
    }
    for (const [loanId, payment] of Object.entries(monthData.loanPayments || {})) {
      const amount = toNumber(payment);
      if (knownIds.loans.has(loanId) && amount !== 0) rows.loanPayments.push({ planId, loanId, month, amount });
    }
    for (const [goalId, contribution] of Object.entries(monthData.contributions || {})) {
      const amount = toNumber(contribution);
      if (knownIds.goals.has(goalId) && amount !== 0) rows.goalContributions.push({ planId, goalId, month, amount });
    }
  }
}

export function docToRows(doc: DocInput, userId: number): Rows {
  const rows: Rows = {
    plans: [],
    monthIncomes: [],
    incomeLines: [],
    fixedExpenses: [],
    fixedExpenseItems: [],
    fixedExpenseSkips: [],
    expenses: [],
    expenseItems: [],
    loans: [],
    loanPayments: [],
    loanInterestOverrides: [],
    goals: [],
    goalContributions: [],
    purchases: [],
  };
  const planKeys = uniqueIds();

  // old versions of the app, and the files they left behind, hold a single plan without a list
  const plans = doc.plans ?? [{ id: 'main', name: 'Plan A', ...doc }];

  plans.forEach((plan, position) => {
    const key = planKeys(plan.id);
    const planId = `${userId}:${key}`;
    const settings = plan.settings || {};

    rows.plans.push({
      id: planId,
      userId,
      key,
      name: toText(plan.name, `Plan ${position + 1}`),
      position,
      createdAt: new Date(toNumber(plan.createdAt)),
      currency: toText(settings.currency, 'EUR') || 'EUR',
      defaultIncome: toNumber(settings.defaultIncome),
      startMonth: toText(settings.startMonth),
      endMonth: toText(settings.endMonth),
    });

    const knownIds: KnownIds = {
      fixedExpenses: addFixedExpenses(rows, planId, plan.recurring),
      loans: addLoans(rows, planId, plan.loans),
      goals: addGoals(rows, planId, plan.goals),
    };
    addMonths(rows, planId, plan.months, knownIds);
    addPurchases(rows, planId, plan.purchases);
  });
  return rows;
}

const byPosition = (first: Positioned, second: Positioned) => first.position - second.position;

const byMonthAndPosition = (first: MonthPositioned, second: MonthPositioned) => first.month.localeCompare(second.month) || byPosition(first, second);

const pairKey = (planId: string, id: string) => `${planId}\u0000${id}`;

const toItems = (items: ItemRow[] = []) => items.sort(byPosition).map(({ id, name, amount }) => ({ id, name, amount }));

function monthsOfPlan(rows: Rows, planId: string, expenseItems: Map<string, Db.ExpenseItem[]>) {
  const months: Record<string, Loose> = {};
  const month = (yearMonth: string) => (months[yearMonth] ??= { expenses: [], loanPayments: {}, contributions: {}, skipRecurring: {} });
  const inPlan = (row: { planId: string }) => row.planId === planId;

  for (const income of rows.monthIncomes.filter(inPlan)) month(income.month).income = income.amount;

  for (const line of rows.incomeLines.filter(inPlan).sort(byMonthAndPosition)) {
    (month(line.month).incomes ??= []).push({ id: line.id, name: line.name, amount: line.amount });
  }

  for (const row of rows.expenses.filter(inPlan).sort(byMonthAndPosition)) {
    const expense: Loose = { id: row.id, name: row.name, amount: row.amount };
    const items = toItems(expenseItems.get(pairKey(planId, row.id)));

    if (items.length) expense.items = items;
    if (row.fromFixedExpenseId) expense.fromRecurring = row.fromFixedExpenseId;
    if (row.splitId) expense.split = { id: row.splitId, part: row.splitPart, parts: row.splitParts, price: row.splitPrice, rate: row.splitRate ?? 0 };
    month(row.month).expenses.push(expense);
  }

  for (const skip of rows.fixedExpenseSkips.filter(inPlan)) month(skip.month).skipRecurring[skip.fixedExpenseId] = true;
  for (const payment of rows.loanPayments.filter(inPlan)) month(payment.month).loanPayments[payment.loanId] = payment.amount;
  for (const contribution of rows.goalContributions.filter(inPlan)) month(contribution.month).contributions[contribution.goalId] = contribution.amount;

  return months;
}

export function rowsToDoc(rows: Rows, meta: Pick<Db.Meta, 'rev' | 'updatedAt'> | null) {
  const fixedExpenseItems = Map.groupBy(rows.fixedExpenseItems, (item) => pairKey(item.planId, item.fixedExpenseId));
  const expenseItems = Map.groupBy(rows.expenseItems, (item) => pairKey(item.planId, item.expenseId));
  const interestOverrides = Map.groupBy(rows.loanInterestOverrides, (override) => pairKey(override.planId, override.loanId));

  const plans = [...rows.plans].sort(byPosition).map((plan) => {
    const inPlan = (row: { planId: string }) => row.planId === plan.id;

    return {
      id: plan.key,
      name: plan.name,
      createdAt: plan.createdAt.getTime(),
      settings: { currency: plan.currency, defaultIncome: plan.defaultIncome, startMonth: plan.startMonth, endMonth: plan.endMonth },
      months: monthsOfPlan(rows, plan.id, expenseItems),
      recurring: rows.fixedExpenses.filter(inPlan).sort(byPosition).map(({ planId, position, ...fixedExpense }) => ({
        ...fixedExpense,
        items: toItems(fixedExpenseItems.get(pairKey(planId, fixedExpense.id))),
      })),
      loans: rows.loans.filter(inPlan).sort(byPosition).map(({ planId, position, ...loan }) => ({
        ...loan,
        interestOverrides: Object.fromEntries((interestOverrides.get(pairKey(planId, loan.id)) || []).map(({ month, amount }) => [month, amount])),
      })),
      goals: rows.goals.filter(inPlan).sort(byPosition).map(({ planId, position, ...goal }) => goal),
      purchases: rows.purchases.filter(inPlan).sort(byPosition).map(({ planId, position, ...purchase }) => purchase),
    };
  });

  return { version: 3, rev: meta?.rev ?? 0, updatedAt: meta?.updatedAt ?? 0, plans };
}
