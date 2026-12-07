import type { Cache } from '@nestjs/cache-manager';
import type { DataSource } from 'typeorm';
import { InMemoryCache } from '../../../test/support/in-memory-manager.js';
import type { AiTextProvider } from '../ai/ai-text-provider.js';
import { AiService } from '../ai/ai.service.js';
import type { AvailabilityService } from '../availability/availability.service.js';
import type { TenantContext } from '../tenants/tenant-context.js';
import type { Tenant } from '../tenants/tenant.entity.js';
import type { DashboardStats } from './dashboard.schemas.js';
import {
  DashboardService,
  NARRATIVE_FAILURE_TTL_MS,
  NARRATIVE_TTL_MS,
} from './dashboard.service.js';

const tenant = { id: 'tenant-1', timezone: 'America/Sao_Paulo' } as Tenant;
const context: TenantContext = { tenant, userId: 'owner', role: 'owner' };
const query = { date: '2026-11-16', narrative: true };

const stats: DashboardStats = {
  totalBookings: 4,
  cancellations: 1,
  ordersDue: 0,
  pendingQuotes: 0,
  quotesToPrice: 0,
  bookedMinutes: 120,
  scheduledMinutes: 240,
  occupancyPercent: 50,
  resources: [
    {
      resourceId: 'r1',
      resourceName: 'Ana',
      bookings: 4,
      occupancyPercent: 50,
      bookedMinutes: 120,
      scheduledMinutes: 240,
      freeWindows: [
        {
          startsAt: '2026-11-16T15:00:00.000Z',
          endsAt: '2026-11-16T17:00:00.000Z',
        },
      ],
    },
  ],
};

function setup(generateJson: AiTextProvider['generateJson'] | null) {
  const cache = new InMemoryCache();
  const provider = generateJson ? vi.fn(generateJson) : null;
  const service = new DashboardService(
    {} as DataSource,
    {} as AvailabilityService,
    new AiService(provider ? { name: 'mock', generateJson: provider } : null),
    cache as unknown as Cache,
  );
  // The figures come from the database; here they are given.
  const current = { stats };
  vi.spyOn(
    service as unknown as { stats: () => Promise<DashboardStats> },
    'stats',
  ).mockImplementation(() => Promise.resolve(current.stats));
  return { service, cache, provider, current };
}

const answer = (summary: string) => () =>
  Promise.resolve(JSON.stringify({ summary }));

describe('DashboardService', () => {
  it('returns the figures with a text that narrates them', async () => {
    const text =
      'Hoje há 4 atendimentos e 1 cancelamento. Ana está livre das 12:00 às 14:00.';
    const { service, provider } = setup(answer(text));
    const summary = await service.summary(context, query, 'pt-BR');
    expect(summary).toEqual({
      date: '2026-11-16',
      timezone: 'America/Sao_Paulo',
      stats,
      narrative: text,
    });
    const sent = provider!.mock.calls[0]![0];
    expect(sent.prompt).toContain('"totalBookings":4');
    expect(sent.prompt).not.toContain('tenant-1');
  });

  it('falls back to the figures alone when the text cites a number that was not given', async () => {
    const { service, cache } = setup(answer('Hoje há 5 atendimentos.'));
    const summary = await service.summary(context, query, 'pt-BR');
    expect(summary.narrative).toBeNull();
    expect(summary.stats).toEqual(stats);
    expect([...cache.ttls.values()]).toEqual([NARRATIVE_FAILURE_TTL_MS]);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('quota'))],
    ['answers something invalid', () => Promise.resolve('{"summary": 3}')],
  ])(
    'falls back to the figures alone when the model %s',
    async (_name, generateJson) => {
      const { service } = setup(generateJson);
      const summary = await service.summary(context, query, 'pt-BR');
      expect(summary.narrative).toBeNull();
      expect(summary.stats).toEqual(stats);
    },
  );

  it('falls back to the figures alone without a provider', async () => {
    const { service } = setup(null);
    expect((await service.summary(context, query, 'en')).narrative).toBeNull();
  });

  it('does not call the model when only the figures are asked for', async () => {
    const { service, provider } = setup(answer('4 atendimentos.'));
    const summary = await service.summary(
      context,
      { ...query, narrative: false },
      'pt-BR',
    );
    expect(summary.narrative).toBeNull();
    expect(provider).not.toHaveBeenCalled();
  });

  it('caches the text for 30 minutes per tenant, day and language', async () => {
    const { service, provider, cache } = setup(answer('4 atendimentos.'));
    await service.summary(context, query, 'pt-BR');
    await service.summary(context, query, 'pt-BR');
    expect(provider).toHaveBeenCalledTimes(1);
    expect([...cache.ttls.entries()]).toEqual([
      ['dashboard-narrative:tenant-1:2026-11-16:pt-BR', NARRATIVE_TTL_MS],
    ]);

    await service.summary(context, query, 'en');
    await service.summary(context, { ...query, date: '2026-11-17' }, 'pt-BR');
    expect(provider).toHaveBeenCalledTimes(3);
  });

  it('generates again after a booking of that day invalidates the cache', async () => {
    const { service, provider } = setup(answer('4 atendimentos.'));
    await service.summary(context, query, 'pt-BR');

    // 23:30 in São Paulo on the 15th: another local day.
    await service.invalidate(tenant, [new Date('2026-11-16T02:30:00Z')]);
    await service.summary(context, query, 'pt-BR');
    expect(provider).toHaveBeenCalledTimes(1);

    await service.invalidate(tenant, [new Date('2026-11-16T15:00:00Z')]);
    await service.summary(context, query, 'pt-BR');
    expect(provider).toHaveBeenCalledTimes(2);
  });

  it('never shows a cached text next to figures that changed', async () => {
    const { service, provider, current } = setup(answer('4 atendimentos.'));
    await service.summary(context, query, 'pt-BR');
    current.stats = {
      ...stats,
      totalBookings: 9,
      resources: [{ ...stats.resources[0]!, bookings: 9 }],
    };
    const summary = await service.summary(context, query, 'pt-BR');
    expect(provider).toHaveBeenCalledTimes(2);
    // "4" is no longer one of the figures.
    expect(summary.narrative).toBeNull();
  });
});
