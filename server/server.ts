import { buildApp } from './src/app.ts';
import { DATA_DIR, DB_FILE, HOST, PORT } from './src/config.ts';
import { importLegacyData } from './src/legacy.ts';
import { ensureFirstAccount } from './src/users.ts';

const app = await buildApp();
await ensureFirstAccount((message) => app.log.info(message));
await importLegacyData(DATA_DIR, (message) => app.log.info(message));
await app.listen({ host: HOST, port: PORT });
app.log.info(`Tracker on http://${HOST}:${PORT} (database: ${DB_FILE})`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
