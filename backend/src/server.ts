import { loadConfig } from './config';
import { createDatabase } from './db/database';
import { seedDatabase } from './db/seed';
import { createApp } from './app';

const config = loadConfig();
const db = createDatabase(config.dbPath);
seedDatabase(db, config);

const app = createApp({ db, config });
const server = app.listen(config.port, () => {
  console.log(`API agenda-odontologica ouvindo na porta ${config.port} (${config.nodeEnv})`);
});

const shutdown = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
