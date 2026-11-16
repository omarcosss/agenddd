import { serviceShapeProblems, type ServiceShape } from './service-shape.js';

const shape = (overrides: Partial<ServiceShape> = {}): ServiceShape => ({
  schedulingMode: 'slot',
  pricingType: 'fixed',
  priceCents: 5000,
  durationMinutes: 30,
  resourceCount: 1,
  ...overrides,
});

describe('serviceShapeProblems (RF03)', () => {
  it('accepts a complete slot with a fixed price, including a free one', () => {
    expect(serviceShapeProblems(shape())).toEqual([]);
    expect(serviceShapeProblems(shape({ priceCents: 0 }))).toEqual([]);
  });

  it('asks a fixed price for a price', () => {
    expect(serviceShapeProblems(shape({ priceCents: null }))).toEqual([
      { field: 'priceCents', key: 'priceRequired' },
    ]);
  });

  it('lets a quote go without a price, or keep one as a reference', () => {
    expect(
      serviceShapeProblems(shape({ pricingType: 'quote', priceCents: null })),
    ).toEqual([]);
    expect(serviceShapeProblems(shape({ pricingType: 'quote' }))).toEqual([]);
  });

  it('asks a slot for a duration and a resource', () => {
    expect(
      serviceShapeProblems(shape({ durationMinutes: null, resourceCount: 0 })),
    ).toEqual([
      { field: 'durationMinutes', key: 'durationRequired' },
      { field: 'resourceIds', key: 'resourceRequired' },
    ]);
    expect(serviceShapeProblems(shape({ durationMinutes: 0 }))).toEqual([
      { field: 'durationMinutes', key: 'durationRequired' },
    ]);
  });

  it('lets an order go without a duration or a resource', () => {
    expect(
      serviceShapeProblems(
        shape({
          schedulingMode: 'order',
          durationMinutes: null,
          resourceCount: 0,
        }),
      ),
    ).toEqual([]);
  });
});
