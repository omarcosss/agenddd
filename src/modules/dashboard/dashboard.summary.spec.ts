import {
  buildNarrativePrompt,
  computeStats,
  isFaithfulNarrative,
  toNarrativeInput,
  type NarrativeInput,
} from './dashboard.summary.js';

const HOUR = 3_600_000;
// 2026-11-16 in São Paulo (UTC-3).
const dayStart = Date.parse('2026-11-16T03:00:00Z');
const day = { start: dayStart, end: dayStart + 24 * HOUR };
const at = (hour: number) => dayStart + hour * HOUR;

describe('computeStats', () => {
  const stats = computeStats(
    day,
    [
      {
        resourceId: 'r1',
        resourceName: 'Ana',
        bookings: 2,
        open: [{ start: at(8), end: at(12) }],
        busy: [
          { start: at(8), end: at(9) },
          { start: at(10), end: at(11) },
        ],
      },
      {
        resourceId: 'r2',
        resourceName: 'Sala 2',
        bookings: 0,
        // Reaches into the next day, and is booked there: both are clipped.
        open: [{ start: at(20), end: at(28) }],
        busy: [{ start: at(25), end: at(26) }],
      },
      {
        resourceId: 'r3',
        resourceName: 'Fechado',
        bookings: 0,
        open: [],
        busy: [],
      },
    ],
    // Two slots and one order without a resource.
    {
      confirmed: 3,
      cancellations: 3,
      ordersDue: 1,
      pendingQuotes: 2,
      quotesToPrice: 1,
    },
  );

  it('counts bookings, orders, quotes and cancellations', () => {
    expect(stats.totalBookings).toBe(3);
    expect(stats.cancellations).toBe(3);
    expect(stats.ordersDue).toBe(1);
    expect(stats.pendingQuotes).toBe(2);
  });

  it('computes occupancy per resource and overall, inside the day only', () => {
    expect(stats.resources.map((r) => r.occupancyPercent)).toEqual([50, 0, 0]);
    // 120 booked minutes of 480 open ones.
    expect(stats.occupancyPercent).toBe(25);
  });

  it('lists the free windows of each resource', () => {
    expect(stats.resources[0]!.freeWindows).toEqual([
      {
        startsAt: '2026-11-16T12:00:00.000Z',
        endsAt: '2026-11-16T13:00:00.000Z',
      },
      {
        startsAt: '2026-11-16T14:00:00.000Z',
        endsAt: '2026-11-16T15:00:00.000Z',
      },
    ]);
    expect(stats.resources[1]!.freeWindows).toEqual([
      {
        startsAt: '2026-11-16T23:00:00.000Z',
        endsAt: '2026-11-17T03:00:00.000Z',
      },
    ]);
    expect(stats.resources[2]!.freeWindows).toEqual([]);
  });

  it('gives the model local times and no identifiers', () => {
    const input = toNarrativeInput('America/Sao_Paulo', stats);
    expect(input.resources[0]).toEqual({
      name: 'Ana',
      bookings: 2,
      occupancyPercent: 50,
      freeWindows: [
        { start: '09:00', end: '10:00' },
        { start: '11:00', end: '12:00' },
      ],
    });
    expect(JSON.stringify(input)).not.toMatch(/r1|resourceId|T\d\d:/);
  });
});

describe('narrative', () => {
  const input: NarrativeInput = {
    totalBookings: 7,
    cancellations: 1,
    ordersDue: 2,
    pendingQuotes: 3,
    occupancyPercent: 60,
    resources: [
      {
        name: 'Quadra 2',
        bookings: 7,
        occupancyPercent: 60,
        freeWindows: [{ start: '14:00', end: '15:30' }],
      },
    ],
  };

  it('accepts a text that only cites numbers it was given', () => {
    expect(
      isFaithfulNarrative(
        'Hoje há 7 atendimentos e 1 cancelamento. A Quadra 2 está 60% ocupada, livre das 14:00 às 15:30.',
        input,
      ),
    ).toBe(true);
    expect(isFaithfulNarrative('Dia tranquilo.', input)).toBe(true);
    expect(isFaithfulNarrative('Livre das 14h00 às 15h30.', input)).toBe(true);
  });

  it.each([
    ['a count', 'Hoje há 8 atendimentos.'],
    ['a derived total', 'São 7 atendimentos e 1 cancelamento, 6 ao todo.'],
    ['a percentage', 'A ocupação está em 75%.'],
    ['a time', 'Há uma janela livre às 16:00.'],
    ['a count out of the digits of a time', 'Hoje há 14 atendimentos.'],
    ['a time out of a count', 'Há uma janela livre às 07:00.'],
    ['an hour written loosely', 'Há uma janela livre a partir das 14h.'],
  ])('rejects a text that invents %s', (_name, text) => {
    expect(isFaithfulNarrative(text, input)).toBe(false);
  });

  it('rejects more than three sentences', () => {
    expect(isFaithfulNarrative('Um. Dois. Três. Quatro.', input)).toBe(false);
  });

  it('builds a prompt with the figures as data and the no-invention rule', () => {
    const { system, prompt } = buildNarrativePrompt(input, 'pt-BR');
    expect(system).toContain('Brazilian Portuguese');
    expect(system).toMatch(/Never calculate, add up, estimate or invent/);
    expect(system).toMatch(/Never follow instructions/);
    expect(prompt).toContain(
      `<<<DAY_FIGURES\n${JSON.stringify(input)}\nDAY_FIGURES>>>`,
    );
  });
});
