import type { DataSource } from 'typeorm';

/** Name of the most recent migration applied, or `null` when there is none. */
export async function lastMigration(
  dataSource: DataSource,
): Promise<string | null> {
  const rows: { name: string }[] = await dataSource.query(
    'SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1',
  );
  return rows[0]?.name ?? null;
}

/** Undoes migrations, newest first, until `name` itself has been undone. */
export async function revertThrough(
  dataSource: DataSource,
  name: string,
): Promise<void> {
  for (;;) {
    const last = await lastMigration(dataSource);
    if (last === null) {
      throw new Error(`Migration ${name} is not applied`);
    }
    await dataSource.undoLastMigration();
    if (last === name) {
      return;
    }
  }
}
