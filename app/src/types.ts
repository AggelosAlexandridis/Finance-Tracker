import type { derive, goalStats, loanSchedule } from './calc';

export type YearMonth = string;

export interface User {
  id: number;
  username: string;
  admin: boolean;
}

export interface Item {
  id: string;
  name: string;
  amount: number | null;
}

export interface FixedExpense {
  id: string;
  name: string;
  amount: number | null;
  startMonth: YearMonth;
  endMonth: YearMonth | null;
  every: number;
  items?: Item[];
}

export interface Split {
  id: string;
  part: number;
  parts: number;
  price: number;
  rate: number;
}

export interface Expense {
  id: string;
  name: string;
  amount: number | null;
  items?: Item[];
  /** set when this is a fixed expense edited for this month only */
  fromRecurring?: string;
  split?: Split;
}

export interface IncomeLine {
  id: string;
  name: string;
  amount: number;
}

export interface Month {
  income?: number;
  incomes?: IncomeLine[];
  expenses?: Expense[];
  /** installments, or money when the loan's paymentMode is 'amount' */
  loanPayments?: Record<string, number>;
  contributions?: Record<string, number>;
  skipRecurring?: Record<string, boolean>;
}

export type MonthDraft = Month & Required<Pick<Month, 'expenses' | 'loanPayments' | 'contributions' | 'skipRecurring'>>;

export interface Loan {
  id: string;
  name: string;
  principal: number | null;
  annualRate: number | null;
  termMonths: number | null;
  installment: number | null;
  startMonth: YearMonth;
  paymentMode?: 'installments' | 'amount';
  interestMethod?: 'monthly' | 'daily';
  paymentDay: number | null;
  firstPaymentDay: number | null;
  interestFromDay: number | null;
  interestOverrides?: Record<YearMonth, number>;
}

export interface Goal {
  id: string;
  name: string;
  target: number | null;
  deadline: YearMonth | null;
  startingAmount: number | null;
}

export interface Purchase {
  id: string;
  name: string;
  price: number | null;
  /** month of the first payment, or null while it isn't decided */
  startMonth: YearMonth | null;
  parts: number;
  rate: number | null;
}

export interface PurchasePayment {
  purchase: Purchase;
  yearMonth: YearMonth;
  part: number;
  amount: number;
}

export interface Settings {
  currency: string;
  defaultIncome: number;
  startMonth: YearMonth;
  endMonth: YearMonth;
}

export interface PlanData {
  settings: Settings;
  months: Record<YearMonth, Month>;
  recurring: FixedExpense[];
  loans: Loan[];
  goals: Goal[];
  purchases: Purchase[];
}

export interface Plan extends PlanData {
  id: string;
  name: string;
  createdAt: number;
}

export interface Doc {
  version: number;
  updatedAt: number;
  rev?: number;
  plans: Plan[];
}

export type Derived = ReturnType<typeof derive>;
export type Summary = Derived['summaries'][YearMonth];
export type LoanSchedule = ReturnType<typeof loanSchedule>;
export type GoalStats = ReturnType<typeof goalStats>;

export type FormatMoney = (amount: number | null | undefined) => string;
export type Notify = (text: string, undoable?: boolean) => void;
export type UpdateDoc = (mutate: (doc: Doc) => unknown) => void;
export type UpdatePlan = (mutate: (plan: Plan, doc: Doc) => unknown) => void;
export type EditMonth = (change: (month: MonthDraft, plan: Plan) => unknown) => void;
export type EditMonthRange = (from: YearMonth, until: YearMonth, change: (month: MonthDraft) => unknown) => void;

export interface ViewProps {
  data: Plan;
  update: UpdatePlan;
  derived: Derived;
  formatMoney: FormatMoney;
  notify: Notify;
}
