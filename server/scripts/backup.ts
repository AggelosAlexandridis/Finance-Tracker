import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../src/config.ts';
import { prisma } from '../src/db.ts';

const timestamp = new Date().toLocaleString('sv-SE').replace(' ', '_').replaceAll(':', '-');
const target = path.resolve(process.argv[2] || path.join(DATA_DIR, 'backups', `app-${timestamp}.db`));

mkdirSync(path.dirname(target), { recursive: true });
await prisma.$executeRaw`VACUUM INTO ${target}`;
await prisma.$disconnect();
console.log(`Backup written to ${target}`);
