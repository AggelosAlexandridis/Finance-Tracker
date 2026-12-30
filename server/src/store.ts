import { prisma } from './db.ts';
import { docToRows, rowsToDoc, type DocInput, type Rows } from './document.ts';
import type { Prisma } from '../generated/prisma/client.ts';

const DAY = 24 * 60 * 60 * 1000;
const PRUNE_EVERY_SAVES = 50;

// parents first, so rows are inserted after the rows they point to
const TABLES: [keyof Rows, string][] = [
  ['plans', 'plan'],
  ['monthIncomes', 'monthIncome'],
  ['incomeLines', 'incomeLine'],
  ['fixedExpenses', 'fixedExpense'],
  ['fixedExpenseItems', 'fixedExpenseItem'],
  ['fixedExpenseSkips', 'fixedExpenseSkip'],
  ['expenses', 'expense'],
  ['expenseItems', 'expenseItem'],
  ['loans', 'loan'],
  ['loanPayments', 'loanPayment'],
  ['loanInterestOverrides', 'loanInterestOverride'],
  ['goals', 'goal'],
  ['goalContributions', 'goalContribution'],
  ['purchases', 'purchase'],
];

type Database = Prisma.TransactionClient;

interface Table {
  findMany(args: { where: { planId: { in: string[] } } }): Promise<unknown[]>;
  createMany(args: { data: unknown[] }): Promise<unknown>;
}

const table = (database: Database, model: string) => (database as unknown as Record<string, Table>)[model];

async function readRows(database: Database, userId: number) {
  const plans = await database.plan.findMany({ where: { userId } });
  const planId = { in: plans.map((plan) => plan.id) };
  const inPlans = TABLES.filter(([key]) => key !== 'plans');
  const entries = await Promise.all(inPlans.map(async ([key, model]) => [key, await table(database, model).findMany({ where: { planId } })]));
  return { plans, ...Object.fromEntries(entries) } as Rows;
}

export async function getDocument(userId: number, database: Database = prisma) {
  const meta = await database.meta.findUnique({ where: { userId } });
  if (!meta) return null;
  return rowsToDoc(await readRows(database, userId), meta);
}

interface SaveOptions {
  note?: string | null;
  force?: boolean;
  rev?: number;
  savedAt?: Date;
}

export async function saveDocument(userId: number, doc: DocInput, { note = null, force = false, rev: forcedRev, savedAt = new Date() }: SaveOptions = {}) {
  const rows = docToRows(doc, userId);
  const baseRev = Number(doc.rev) || 0;
  const client = typeof doc.client === 'string' && doc.client ? doc.client.slice(0, 64) : null;
  const seq = Number.isInteger(doc.seq) ? (doc.seq as number) : null;

  const result = await prisma.$transaction(async (transaction) => {
    const meta = await transaction.meta.findUnique({ where: { userId } });
    // A tab closing mid-save may send a newer state on top of its own unconfirmed save; that state already contains it.
    const isOwnFollowUp =
      client && seq != null && meta?.lastClient === client && meta.lastBaseRev === baseRev && seq > (meta.lastSeq ?? Infinity);
    if (!force && meta && baseRev !== meta.rev && !isOwnFollowUp) return { conflict: true, current: await getDocument(userId, transaction) };

    const rev = forcedRev ?? (meta?.rev || 0) + 1;
    const updatedAt = Number(doc.updatedAt) || Date.now();
    const lastSave = { lastClient: client, lastBaseRev: client ? baseRev : null, lastSeq: client ? seq : null };

    await transaction.plan.deleteMany({ where: { userId } });
    for (const [key, model] of TABLES) if (rows[key].length) await table(transaction, model).createMany({ data: rows[key] });
    await transaction.meta.upsert({
      where: { userId },
      create: { userId, rev, updatedAt, savedAt, ...lastSave },
      update: { rev, updatedAt, savedAt, ...lastSave },
    });

    const stored = await getDocument(userId, transaction);
    await transaction.snapshot.create({ data: { userId, rev, savedAt, data: JSON.stringify(stored), note } });
    return { rev };
  });
  if (!('conflict' in result)) maybePrune();
  return result;
}

let savesSincePrune = 0;

function maybePrune() {
  if (++savesSincePrune < PRUNE_EVERY_SAVES) return;
  savesSincePrune = 0;
  pruneHistory().catch((error) => console.error('pruning history failed:', error));
}

// For each user, keeps every version for 7 days, then the newest per hour (an ISO "YYYY-MM-DDTHH" bucket) until 90 days, then per day.
export async function pruneHistory(now = Date.now()) {
  const weekAgo = new Date(now - 7 * DAY);
  const ninetyDaysAgo = new Date(now - 90 * DAY);
  const olderSnapshots = await prisma.snapshot.findMany({
    where: { savedAt: { lt: weekAgo } },
    select: { id: true, userId: true, savedAt: true },
    orderBy: { id: 'asc' },
  });

  const newestPerBucket = new Map<string, number>();
  for (const snapshot of olderSnapshots) {
    const iso = snapshot.savedAt.toISOString();
    const bucket = snapshot.savedAt < ninetyDaysAgo ? iso.slice(0, 10) : iso.slice(0, 13);
    newestPerBucket.set(`${snapshot.userId} ${bucket}`, snapshot.id);
  }

  const keepIds = new Set(newestPerBucket.values());
  const removeIds = olderSnapshots.filter((snapshot) => !keepIds.has(snapshot.id)).map((snapshot) => snapshot.id);
  if (removeIds.length) await prisma.snapshot.deleteMany({ where: { id: { in: removeIds } } });
  return removeIds.length;
}

function planNames(json: string): string[] {
  try {
    const doc = JSON.parse(json);
    return Array.isArray(doc.plans) ? doc.plans.map((plan: { name: string }) => plan.name) : ['(single plan)'];
  } catch {
    return [];
  }
}

export async function listHistory(userId: number, limit = 50, offset = 0) {
  const [total, list] = await Promise.all([
    prisma.snapshot.count({ where: { userId } }),
    prisma.snapshot.findMany({ where: { userId }, orderBy: { id: 'desc' }, take: limit, skip: offset }),
  ]);

  const versions = list.map(({ id, rev, savedAt, note, data }) => ({
    id,
    rev,
    saved_at: savedAt.toISOString(),
    size: data.length,
    note,
    plans: planNames(data),
  }));
  return { total, versions };
}

export async function getVersion(userId: number, id: number) {
  return (await prisma.snapshot.findFirst({ where: { id, userId } }))?.data ?? null;
}
