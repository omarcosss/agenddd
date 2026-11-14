import type {
  DeepPartial,
  EntityManager,
  EntityTarget,
  FindManyOptions,
  FindOptionsWhere,
  ObjectLiteral,
} from 'typeorm';

export interface TenantOwned extends ObjectLiteral {
  tenantId: string;
}

type Where<E> = FindOptionsWhere<E>;
type ScopedFindOptions<E> = Omit<FindManyOptions<E>, 'where'> & {
  where?: Where<E>;
};

/**
 * The only way services read and write tenant-owned tables (RNF02).
 *
 * A scope is bound to one tenant, and every statement it issues carries
 * that tenant's id: a caller cannot forget the filter, and cannot widen it,
 * because `tenantId` is applied last. Inserts are stamped the same way.
 */
export class TenantScope<E extends TenantOwned> {
  constructor(
    private readonly manager: EntityManager,
    private readonly entity: EntityTarget<E>,
    readonly tenantId: string,
  ) {}

  private scoped(where: Where<E> = {}): Where<E> {
    return { ...where, tenantId: this.tenantId } as Where<E>;
  }

  find(options: ScopedFindOptions<E> = {}): Promise<E[]> {
    return this.manager.find(this.entity, {
      ...options,
      where: this.scoped(options.where),
    });
  }

  findOne(where: Where<E>): Promise<E | null> {
    return this.manager.findOne(this.entity, { where: this.scoped(where) });
  }

  count(where?: Where<E>): Promise<number> {
    return this.manager.count(this.entity, { where: this.scoped(where) });
  }

  exists(where?: Where<E>): Promise<boolean> {
    return this.manager.exists(this.entity, { where: this.scoped(where) });
  }

  /** Inserts a row owned by this tenant, whatever `tenantId` the values carry. */
  async create(values: DeepPartial<E>): Promise<E> {
    const entity = this.manager.create(this.entity, {
      ...values,
      tenantId: this.tenantId,
    } as DeepPartial<E>);
    return this.manager.save(this.entity, entity);
  }

  /** Updates matching rows of this tenant; resolves to how many there were. */
  async update(
    where: Where<E>,
    patch: Partial<Omit<E, 'tenantId' | 'id'>>,
  ): Promise<number> {
    const result = await this.manager.update(
      this.entity,
      this.scoped(where),
      patch as never,
    );
    return result.affected ?? 0;
  }

  /** Deletes matching rows of this tenant; resolves to how many there were. */
  async delete(where: Where<E>): Promise<number> {
    const result = await this.manager.delete(this.entity, this.scoped(where));
    return result.affected ?? 0;
  }
}

/** Binds an entity to a tenant. Pass a transaction's manager to work inside it. */
export function tenantScope<E extends TenantOwned>(
  manager: EntityManager,
  entity: EntityTarget<E>,
  tenantId: string,
): TenantScope<E> {
  return new TenantScope(manager, entity, tenantId);
}
