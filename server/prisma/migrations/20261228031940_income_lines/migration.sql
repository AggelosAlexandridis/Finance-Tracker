-- CreateTable
CREATE TABLE "IncomeLine" (
    "planId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" REAL NOT NULL,

    PRIMARY KEY ("planId", "id"),
    CONSTRAINT "IncomeLine_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "IncomeLine_planId_month_idx" ON "IncomeLine"("planId", "month");
