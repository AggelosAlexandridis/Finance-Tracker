import { mkdirSync } from 'node:fs';
import { defineConfig } from 'prisma/config';
import { DATA_DIR, DATABASE_URL } from './src/config.ts';

mkdirSync(DATA_DIR, { recursive: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: DATABASE_URL },
});
