import { DataSource } from 'typeorm';
import './env.js';

/**
 * Runs once before the end-to-end suites: creates the test database if it
 * does not exist, empties it, and applies every migration, so each run also
 * proves that the migrations work on a clean database.
 */
export default async function setup(): Promise<void> {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  const database = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(database)) {
    throw new Error(
      `Refusing to reset "${database}": the test database name must end in _test`,
    );
  }

  const admin = new DataSource({
    type: 'postgres',
    url: withDatabase(url, 'postgres'),
  });
  await admin.initialize();
  const existing: unknown[] = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [database],
  );
  if (existing.length === 0) {
    await admin.query(`CREATE DATABASE "${database}"`);
  }
  await admin.destroy();

  const { dataSourceOptions } =
    await import('../../src/database/data-source.js');
  const dataSource = new DataSource(dataSourceOptions(url.toString()));
  await dataSource.initialize();
  await dataSource.query('DROP SCHEMA public CASCADE');
  await dataSource.query('CREATE SCHEMA public');
  await dataSource.runMigrations();
  await dataSource.destroy();
}

function withDatabase(url: URL, database: string): string {
  const copy = new URL(url);
  copy.pathname = `/${database}`;
  return copy.toString();
}
