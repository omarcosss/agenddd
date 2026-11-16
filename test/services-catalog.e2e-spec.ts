import type {
  ServiceCategoryResponse,
  ServiceHintsResponse,
  ServiceResponse,
} from '../src/modules/services/services.schemas.js';
import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import {
  createTenant,
  createTestApp,
  signUp,
  type TenantFixture,
  type TestApp,
} from './support/app.js';

const CHECK_VIOLATION = '23514';

describe('Categories and services (RF03, RF15)', () => {
  let test: TestApp;
  let bakery: TenantFixture;
  let other: TenantFixture;
  let client: SessionResponse;
  let cakes: ServiceCategoryResponse;
  let sweets: ServiceCategoryResponse;

  const asOwner = () => test.api(bakery.owner.accessToken);
  const createService = (body: object) =>
    asOwner().post(`${bakery.path}/services`, { name: 'Serviço', ...body });

  beforeAll(async () => {
    test = await createTestApp();
    bakery = await createTenant(test, 'catalog-bakery');
    other = await createTenant(test, 'catalog-other');
    client = await signUp(test);
  });
  afterAll(() => test.close());

  describe('categories', () => {
    it('are created in order, with names unique regardless of case', async () => {
      cakes = (
        await asOwner()
          .post(`${bakery.path}/service-categories`, { name: 'Bolos' })
          .expect(201)
      ).body as ServiceCategoryResponse;
      sweets = (
        await asOwner()
          .post(`${bakery.path}/service-categories`, { name: 'Docinhos' })
          .expect(201)
      ).body as ServiceCategoryResponse;
      expect([cakes.position, sweets.position]).toEqual([0, 1]);

      const taken = await asOwner()
        .post(`${bakery.path}/service-categories`, { name: 'BOLOS' })
        .expect(409);
      expect(taken.body).toMatchObject({ code: 'category.nameTaken' });
      // The same name in another tenant is fine.
      await test
        .api(other.owner.accessToken)
        .post(`${other.path}/service-categories`, { name: 'Bolos' })
        .expect(201);
    });

    it('are reordered as a whole', async () => {
      const reordered = (
        await asOwner()
          .put(`${bakery.path}/service-categories/order`, {
            ids: [sweets.id, cakes.id],
          })
          .expect(200)
      ).body as ServiceCategoryResponse[];
      expect(reordered.map((category) => category.name)).toEqual([
        'Docinhos',
        'Bolos',
      ]);
      const incomplete = await asOwner()
        .put(`${bakery.path}/service-categories/order`, { ids: [cakes.id] })
        .expect(422);
      expect(incomplete.body).toMatchObject({
        code: 'category.incompleteOrder',
      });
    });

    it('hide inactive ones from clients, and belong to their tenant', async () => {
      await asOwner()
        .patch(`${bakery.path}/service-categories/${sweets.id}`, {
          active: false,
        })
        .expect(200);
      const seen = (
        await test
          .api(client.accessToken)
          .get(`${bakery.path}/service-categories`)
          .expect(200)
      ).body as ServiceCategoryResponse[];
      expect(seen.map((category) => category.id)).toEqual([cakes.id]);
      await asOwner()
        .patch(`${bakery.path}/service-categories/${sweets.id}`, {
          active: true,
        })
        .expect(200);
      await test
        .api(other.owner.accessToken)
        .patch(`${bakery.path}/service-categories/${cakes.id}`, { name: 'X' })
        .expect(403);
      await test
        .api(other.owner.accessToken)
        .delete(`${other.path}/service-categories/${cakes.id}`)
        .expect(404);
    });
  });

  describe('services', () => {
    let brigadeiro: ServiceResponse;
    let decorated: ServiceResponse;

    it('creates an order with a fixed price and no resource', async () => {
      brigadeiro = (
        await createService({
          name: 'Cento de brigadeiro',
          schedulingMode: 'order',
          priceCents: 15000,
          productionTimeMinutes: 2880,
          categoryId: sweets.id,
        }).expect(201)
      ).body as ServiceResponse;
      expect(brigadeiro).toMatchObject({
        schedulingMode: 'order',
        pricingType: 'fixed',
        durationMinutes: null,
        productionTimeMinutes: 2880,
        priceCents: 15000,
        resourceIds: [],
        category: { id: sweets.id, name: 'Docinhos' },
      });
    });

    it('creates an order on a quote, with or without a reference price', async () => {
      decorated = (
        await createService({
          name: 'Bolo decorado',
          schedulingMode: 'order',
          pricingType: 'quote',
          productionTimeMinutes: 4320,
          categoryId: cakes.id,
        }).expect(201)
      ).body as ServiceResponse;
      expect(decorated).toMatchObject({
        pricingType: 'quote',
        priceCents: null,
      });
      const withReference = (
        await createService({
          name: 'Bolo de festa',
          schedulingMode: 'order',
          pricingType: 'quote',
          priceCents: 20000,
        }).expect(201)
      ).body as ServiceResponse;
      expect(withReference).toMatchObject({
        priceCents: 20000,
        category: null,
      });
    });

    it('refuses an incomplete service, field by field', async () => {
      const missing = await createService({ durationMinutes: 30 }).expect(400);
      expect(missing.body).toMatchObject({ code: 'validation.failed' });
      const fields = (
        missing.body as { errors: { path: string }[] }
      ).errors.map((error) => error.path);
      expect(fields).toEqual(['priceCents', 'resourceIds']);

      const noDuration = await createService({
        priceCents: 5000,
        resourceIds: [bakery.resource.id],
      }).expect(400);
      expect(
        (noDuration.body as { errors: { path: string }[] }).errors.map(
          (error) => error.path,
        ),
      ).toEqual(['durationMinutes']);
    });

    it("refuses another tenant's category", async () => {
      const [foreign] = (
        await test
          .api(other.owner.accessToken)
          .get(`${other.path}/service-categories`)
          .expect(200)
      ).body as ServiceCategoryResponse[];
      const response = await createService({
        schedulingMode: 'order',
        priceCents: 100,
        categoryId: foreign!.id,
      }).expect(422);
      expect(response.body).toMatchObject({ code: 'service.categoryNotFound' });
    });

    it('lists services by category order, uncategorized last', async () => {
      const services = (
        await asOwner().get(`${bakery.path}/services`).expect(200)
      ).body as ServiceResponse[];
      expect(
        services.map((service) => [
          service.category?.name ?? null,
          service.name,
        ]),
      ).toEqual([
        ['Docinhos', 'Cento de brigadeiro'],
        ['Bolos', 'Bolo decorado'],
        [null, 'Bolo de festa'],
        [null, 'Service catalog-bakery'],
      ]);
    });

    it('checks an update against the rules once merged', async () => {
      // A fixed slot becomes a quote: the price may now go.
      const quoted = (
        await asOwner()
          .patch(`${bakery.path}/services/${bakery.service.id}`, {
            pricingType: 'quote',
            priceCents: null,
          })
          .expect(200)
      ).body as ServiceResponse;
      expect(quoted).toMatchObject({ pricingType: 'quote', priceCents: null });
      // An order cannot become a slot without a duration and a resource.
      const response = await asOwner()
        .patch(`${bakery.path}/services/${brigadeiro.id}`, {
          schedulingMode: 'slot',
        })
        .expect(422);
      expect(response.body).toMatchObject({ code: 'service.durationRequired' });
      await asOwner()
        .patch(`${bakery.path}/services/${bakery.service.id}`, {
          pricingType: 'fixed',
          priceCents: 15000,
        })
        .expect(200);
    });

    it('deleting a category keeps its services, without one', async () => {
      await asOwner()
        .delete(`${bakery.path}/service-categories/${cakes.id}`)
        .expect(204);
      const service = (
        await asOwner()
          .get(`${bakery.path}/services/${decorated.id}`)
          .expect(200)
      ).body as ServiceResponse;
      expect(service.category).toBeNull();
    });
  });

  describe('hints', () => {
    const hintsFor = async (draft: object) =>
      (
        (
          await asOwner()
            .post(`${bakery.path}/services/hints`, draft)
            .expect(200)
        ).body as ServiceHintsResponse
      ).hints.map((hint) => hint.type);

    it('ignore the price of a quote and the duration of an order', async () => {
      expect(
        await hintsFor({ priceCents: 9_000_000, durationMinutes: 2 }),
      ).toEqual(['price_outlier', 'duration_too_short']);
      expect(
        await hintsFor({
          priceCents: 9_000_000,
          durationMinutes: 2,
          pricingType: 'quote',
          schedulingMode: 'order',
        }),
      ).toEqual([]);
    });
  });

  describe('database checks', () => {
    const expectCheckViolation = (sql: string, parameters: unknown[]) =>
      expect(test.dataSource.query(sql, parameters)).rejects.toMatchObject({
        driverError: { code: CHECK_VIOLATION },
      });

    it('refuse a fixed price without a price and a slot without a duration', async () => {
      await expectCheckViolation(
        `INSERT INTO "service" ("tenant_id", "name", "currency", "duration_minutes") VALUES ($1, 'x', 'BRL', 30)`,
        [bakery.tenant.id],
      );
      await expectCheckViolation(
        `INSERT INTO "service" ("tenant_id", "name", "currency", "price_cents") VALUES ($1, 'x', 'BRL', 100)`,
        [bakery.tenant.id],
      );
    });
  });
});
