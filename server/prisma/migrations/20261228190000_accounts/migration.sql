-- Accounts: every plan, revision, version and session belongs to a user.

-- CreateTable
CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- Data from before accounts goes to the first user. The empty hash can't sign in; the server sets the name and password on start.
INSERT INTO "User" ("id", "username", "passwordHash", "admin")
SELECT 1, 'admin', '', true
WHERE EXISTS (SELECT 1 FROM "Meta") OR EXISTS (SELECT 1 FROM "Plan") OR EXISTS (SELECT 1 FROM "Snapshot");

-- Everyone signs in again, now with a username.
DROP TABLE "Session";
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "remember" BOOLEAN NOT NULL DEFAULT false,
    "userAgent" TEXT,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- RedefineTables (foreign keys off, or dropping "Plan" would delete everything inside the plans)
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_Meta" (
    "userId" INTEGER NOT NULL PRIMARY KEY,
    "rev" INTEGER NOT NULL,
    "updatedAt" REAL NOT NULL,
    "savedAt" DATETIME NOT NULL,
    "lastClient" TEXT,
    "lastBaseRev" INTEGER,
    "lastSeq" INTEGER,
    CONSTRAINT "Meta_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Meta" ("userId", "rev", "updatedAt", "savedAt", "lastClient", "lastBaseRev", "lastSeq")
SELECT 1, "rev", "updatedAt", "savedAt", "lastClient", "lastBaseRev", "lastSeq" FROM "Meta" WHERE "id" = 1;
DROP TABLE "Meta";
ALTER TABLE "new_Meta" RENAME TO "Meta";

CREATE TABLE "new_Plan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "defaultIncome" REAL NOT NULL DEFAULT 0,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT NOT NULL,
    CONSTRAINT "Plan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Plan" ("id", "userId", "key", "name", "position", "createdAt", "currency", "defaultIncome", "startMonth", "endMonth")
SELECT "id", 1, "id", "name", "position", "createdAt", "currency", "defaultIncome", "startMonth", "endMonth" FROM "Plan";
DROP TABLE "Plan";
ALTER TABLE "new_Plan" RENAME TO "Plan";
CREATE UNIQUE INDEX "Plan_userId_key_key" ON "Plan"("userId", "key");

CREATE TABLE "new_Snapshot" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "rev" INTEGER,
    "savedAt" DATETIME NOT NULL,
    "data" TEXT NOT NULL,
    "note" TEXT,
    CONSTRAINT "Snapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Snapshot" ("id", "userId", "rev", "savedAt", "data", "note")
SELECT "id", 1, "rev", "savedAt", "data", "note" FROM "Snapshot";
DROP TABLE "Snapshot";
ALTER TABLE "new_Snapshot" RENAME TO "Snapshot";
CREATE INDEX "Snapshot_userId_id_idx" ON "Snapshot"("userId", "id");
CREATE INDEX "Snapshot_savedAt_idx" ON "Snapshot"("savedAt");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
