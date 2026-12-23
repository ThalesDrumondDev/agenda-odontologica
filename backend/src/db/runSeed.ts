import { loadConfig } from '../config';
import { createDatabase } from './database';
import { seedDatabase } from './seed';

const config = loadConfig();
const db = createDatabase(config.dbPath);
seedDatabase(db, config);
db.close();
console.log(`Seed concluído em ${config.dbPath}`);
