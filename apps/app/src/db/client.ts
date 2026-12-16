import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseAsync } from 'expo-sqlite';

import migrations from '../../drizzle/migrations';
import { seedCommonFoods } from '../data/foods';
import { seedExercises } from '../data/training';
import * as schema from './schema';

// Async open: on web the sync API throws until the SQLite worker has loaded.
export const dbReady = (async () => {
  const db = drizzle(await openDatabaseAsync('kiln.db', { enableChangeListener: true }), { schema });
  await migrate(db, migrations);
  await seedExercises(db);
  await seedCommonFoods(db);
  return db;
})();
