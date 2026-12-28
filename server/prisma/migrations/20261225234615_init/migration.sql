-- CreateTable
CREATE TABLE "Meta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "rev" INTEGER NOT NULL,
    "updatedAt" REAL NOT NULL,
    "savedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "defaultIncome" REAL NOT NULL DEFAULT 0,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "MonthIncome" (
    "planId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" REAL NOT NULL,

    PRIMARY KEY ("planId", "month"),
    CONSTRAINT "MonthIncome_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FixedExpense" (
    "planId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT,
    "every" INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY ("planId", "id"),
    CONSTRAINT "FixedExpense_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FixedExpenseItem" (
    "planId" TEXT NOT NULL,
    "fixedExpenseId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" REAL,

    PRIMARY KEY ("planId", "fixedExpenseId", "id"),
    CONSTRAINT "FixedExpenseItem_planId_fixedExpenseId_fkey" FOREIGN KEY ("planId", "fixedExpenseId") REFERENCES "FixedExpense" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FixedExpenseSkip" (
    "planId" TEXT NOT NULL,
    "fixedExpenseId" TEXT NOT NULL,
    "month" TEXT NOT NULL,

    PRIMARY KEY ("planId", "fixedExpenseId", "month"),
    CONSTRAINT "FixedExpenseSkip_planId_fixedExpenseId_fkey" FOREIGN KEY ("planId", "fixedExpenseId") REFERENCES "FixedExpense" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Expense" (
    "planId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "fromFixedExpenseId" TEXT,

    PRIMARY KEY ("planId", "id"),
    CONSTRAINT "Expense_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExpenseItem" (
    "planId" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" REAL,

    PRIMARY KEY ("planId", "expenseId", "id"),
    CONSTRAINT "ExpenseItem_planId_expenseId_fkey" FOREIGN KEY ("planId", "expenseId") REFERENCES "Expense" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Loan" (
    "planId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "principal" REAL NOT NULL,
    "annualRate" REAL NOT NULL DEFAULT 0,
    "termMonths" INTEGER,
    "installment" REAL,
    "startMonth" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL DEFAULT 'installments',
    "interestMethod" TEXT NOT NULL DEFAULT 'monthly',
    "paymentDay" INTEGER,
    "firstPaymentDay" INTEGER,
    "interestFromDay" INTEGER,

    PRIMARY KEY ("planId", "id"),
    CONSTRAINT "Loan_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoanPayment" (
    "planId" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" REAL NOT NULL,

    PRIMARY KEY ("planId", "loanId", "month"),
    CONSTRAINT "LoanPayment_planId_loanId_fkey" FOREIGN KEY ("planId", "loanId") REFERENCES "Loan" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoanInterestOverride" (
    "planId" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" REAL NOT NULL,

    PRIMARY KEY ("planId", "loanId", "month"),
    CONSTRAINT "LoanInterestOverride_planId_loanId_fkey" FOREIGN KEY ("planId", "loanId") REFERENCES "Loan" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Goal" (
    "planId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "target" REAL NOT NULL,
    "deadline" TEXT,
    "startingAmount" REAL NOT NULL DEFAULT 0,

    PRIMARY KEY ("planId", "id"),
    CONSTRAINT "Goal_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GoalContribution" (
    "planId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" REAL NOT NULL,

    PRIMARY KEY ("planId", "goalId", "month"),
    CONSTRAINT "GoalContribution_planId_goalId_fkey" FOREIGN KEY ("planId", "goalId") REFERENCES "Goal" ("planId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Snapshot" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "rev" INTEGER,
    "savedAt" DATETIME NOT NULL,
    "data" TEXT NOT NULL,
    "note" TEXT
);

-- CreateIndex
CREATE INDEX "Expense_planId_month_idx" ON "Expense"("planId", "month");

-- CreateIndex
CREATE INDEX "Snapshot_savedAt_idx" ON "Snapshot"("savedAt");
