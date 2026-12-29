import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';
import { prisma } from './db.ts';
import { saveDocument } from './store.ts';

export async function importLegacyData(dataDir: string, log: (message: string) => void = console.log) {
  const { id: userId } = await prisma.user.findFirstOrThrow({ orderBy: { id: 'asc' } });
  if (await prisma.meta.findUnique({ where: { userId } })) return null;

  const oldDb = path.join(dataDir, 'tracker.db');
  const oldJson = path.join(dataDir, 'data.json');
  const archive = path.join(dataDir, 'migrated');

  const moveAway = (file: string) => {
    mkdirSync(archive, { recursive: true });
    for (const part of [file, `${file}-wal`, `${file}-shm`]) {
      if (existsSync(part)) renameSync(part, path.join(archive, path.basename(part)));
    }
  };

  if (existsSync(oldDb)) {
    const database = new Database(oldDb, { readonly: true, fileMustExist: true });
    const current = database.prepare('SELECT rev, data FROM document WHERE id = 1').get() as { rev: number; data: string } | undefined;
    const history = database.prepare('SELECT rev, saved_at, data, note FROM history ORDER BY id').all() as { rev: number; saved_at: string; data: string; note: string | null }[];
    database.close();
    if (!current) return null;

    const older = history.filter((version) => version.rev !== current.rev);
    if (older.length) {
      await prisma.snapshot.createMany({
        data: older.map((version) => ({ userId, rev: version.rev, savedAt: new Date(version.saved_at), data: version.data, note: version.note })),
      });
    }

    const doc = JSON.parse(current.data);
    await saveDocument(userId, doc, { force: true, rev: current.rev, note: 'imported from the previous database (tracker.db)' });
    moveAway(oldDb);
    log(`Imported the previous database: rev ${current.rev}, ${older.length} older version(s). Old file moved to ${archive}.`);
    return { from: 'tracker.db', rev: current.rev, history: older.length };
  }

  if (existsSync(oldJson)) {
    const doc = JSON.parse(readFileSync(oldJson, 'utf8'));
    const rev = Number(doc.rev) || 1;
    await saveDocument(userId, doc, { force: true, rev, note: 'imported from data.json', savedAt: statSync(oldJson).mtime });
    moveAway(oldJson);
    log(`Imported data.json (rev ${rev}). Old file moved to ${archive}.`);
    return { from: 'data.json', rev, history: 0 };
  }

  return null;
}
