import { FindOperator, type DataSource, type EntityManager } from 'typeorm';

type Row = Record<string, unknown>;
type EntityClass = abstract new () => object;

const matches = (row: Row, where: Row = {}): boolean =>
  Object.entries(where).every(([key, expected]) =>
    expected instanceof FindOperator
      ? (expected.value as unknown[]).includes(row[key])
      : row[key] === expected,
  );

/**
 * The few `EntityManager` methods the services use, over arrays in memory:
 * enough to unit-test a service without a database. Only equality and
 * `In()` conditions are understood.
 */
export class InMemoryManager {
  private readonly tables = new Map<EntityClass, Row[]>();
  private sequence = 0;

  rows<T extends object>(entity: abstract new () => T): T[] {
    if (!this.tables.has(entity)) {
      this.tables.set(entity, []);
    }
    return this.tables.get(entity) as T[];
  }

  seed<T extends object>(entity: abstract new () => T, row: Partial<T>): T {
    const stored = { id: `id-${(this.sequence += 1)}`, ...row } as T;
    this.rows(entity).push(stored);
    return stored;
  }

  find(entity: EntityClass, options: { where?: Row } = {}): Promise<Row[]> {
    return Promise.resolve(
      (this.rows(entity) as Row[]).filter((row) => matches(row, options.where)),
    );
  }

  async findOne(entity: EntityClass, options: { where?: Row }) {
    return (await this.find(entity, options))[0] ?? null;
  }

  findOneBy(entity: EntityClass, where: Row) {
    return this.findOne(entity, { where });
  }

  create(_entity: EntityClass, values: Row): Row {
    return { ...values };
  }

  save(entity: EntityClass, row: Row): Promise<Row> {
    return Promise.resolve(this.seed(entity, row) as Row);
  }

  async update(entity: EntityClass, where: Row, patch: Row) {
    const found = await this.find(entity, { where });
    for (const row of found) {
      Object.assign(row, patch);
    }
    return { affected: found.length };
  }

  async delete(entity: EntityClass, where: Row) {
    const table = this.rows(entity) as Row[];
    const found = await this.find(entity, { where });
    for (const row of found) {
      table.splice(table.indexOf(row), 1);
    }
    return { affected: found.length };
  }

  /** A `DataSource` whose manager, and whose transactions, are this object. */
  asDataSource(): DataSource {
    const manager = this as unknown as EntityManager;
    return {
      manager,
      transaction: <T>(work: (inner: EntityManager) => Promise<T>) =>
        work(manager),
    } as unknown as DataSource;
  }
}

/** A cache that keeps everything until it is deleted: TTLs are recorded, not applied. */
export class InMemoryCache {
  readonly entries = new Map<string, unknown>();
  readonly ttls = new Map<string, number | undefined>();

  get<T>(key: string): Promise<T | undefined> {
    return Promise.resolve(this.entries.get(key) as T | undefined);
  }

  set<T>(key: string, value: T, ttl?: number): Promise<T> {
    this.entries.set(key, value);
    this.ttls.set(key, ttl);
    return Promise.resolve(value);
  }

  del(key: string): Promise<boolean> {
    return Promise.resolve(this.entries.delete(key));
  }
}
