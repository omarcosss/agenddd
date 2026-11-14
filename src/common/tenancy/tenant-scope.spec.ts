import type { EntityManager } from 'typeorm';
import { tenantScope } from './tenant-scope.js';

class Thing {
  id: string;
  tenantId: string;
  name: string;
}

const TENANT = 'tenant-a';

function fakeManager() {
  return {
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue(null),
    count: vi.fn().mockResolvedValue(0),
    exists: vi.fn().mockResolvedValue(false),
    create: vi.fn((_entity: unknown, values: object) => ({ ...values })),
    save: vi.fn((_entity: unknown, value: object) => Promise.resolve(value)),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    delete: vi.fn().mockResolvedValue({ affected: 2 }),
  };
}

describe('TenantScope (RNF02)', () => {
  let manager: ReturnType<typeof fakeManager>;
  const scope = () =>
    tenantScope(manager as unknown as EntityManager, Thing, TENANT);

  beforeEach(() => {
    manager = fakeManager();
  });

  it('adds the tenant to every read', async () => {
    await scope().find();
    await scope().find({ where: { name: 'x' }, order: { name: 'ASC' } });
    await scope().findOne({ id: '1' });
    await scope().count();
    await scope().exists({ name: 'x' });

    expect(manager.find).toHaveBeenNthCalledWith(1, Thing, {
      where: { tenantId: TENANT },
    });
    expect(manager.find).toHaveBeenNthCalledWith(2, Thing, {
      where: { name: 'x', tenantId: TENANT },
      order: { name: 'ASC' },
    });
    expect(manager.findOne).toHaveBeenCalledWith(Thing, {
      where: { id: '1', tenantId: TENANT },
    });
    expect(manager.count).toHaveBeenCalledWith(Thing, {
      where: { tenantId: TENANT },
    });
    expect(manager.exists).toHaveBeenCalledWith(Thing, {
      where: { name: 'x', tenantId: TENANT },
    });
  });

  it('cannot be widened to another tenant by the caller', async () => {
    await scope().findOne({ id: '1', tenantId: 'tenant-b' });
    await scope().update({ id: '1', tenantId: 'tenant-b' }, { name: 'y' });
    await scope().delete({ tenantId: 'tenant-b' });

    expect(manager.findOne).toHaveBeenCalledWith(Thing, {
      where: { id: '1', tenantId: TENANT },
    });
    expect(manager.update).toHaveBeenCalledWith(
      Thing,
      { id: '1', tenantId: TENANT },
      { name: 'y' },
    );
    expect(manager.delete).toHaveBeenCalledWith(Thing, { tenantId: TENANT });
  });

  it('stamps inserts with its own tenant', async () => {
    const created = await scope().create({ name: 'x', tenantId: 'tenant-b' });
    expect(created).toEqual({ name: 'x', tenantId: TENANT });
  });

  it('reports how many rows a write touched', async () => {
    expect(await scope().update({ id: '1' }, { name: 'y' })).toBe(1);
    expect(await scope().delete({ id: '1' })).toBe(2);
  });
});
