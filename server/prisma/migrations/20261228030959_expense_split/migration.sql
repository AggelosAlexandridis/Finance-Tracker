-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "splitId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "splitPart" INTEGER;
ALTER TABLE "Expense" ADD COLUMN "splitParts" INTEGER;
ALTER TABLE "Expense" ADD COLUMN "splitPrice" REAL;
ALTER TABLE "Expense" ADD COLUMN "splitRate" REAL;
