import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Optional service categories (RF15) and the two ways a service is sold
 * (RF03): booked at a time (`slot`, with a duration) or ordered for a date
 * (`order`, with a production time), at a fixed price or on a quote.
 *
 * Existing services become `slot` and `fixed`, with no category, and keep
 * their price and duration.
 */
export class ServiceCatalog1790000004000 implements MigrationInterface {
  name = 'ServiceCatalog1790000004000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "service_category" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "position" integer NOT NULL DEFAULT 0,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "service_category_tenant_id_id_key" UNIQUE ("tenant_id", "id"),
        CONSTRAINT "service_category_name_length" CHECK (char_length("name") BETWEEN 1 AND 80)
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "service_category_tenant_name_key"
        ON "service_category" ("tenant_id", lower("name"))
    `);

    await queryRunner.query(`
      ALTER TABLE "service"
        ADD COLUMN "category_id" uuid,
        ADD COLUMN "scheduling_mode" text NOT NULL DEFAULT 'slot',
        ADD COLUMN "pricing_type" text NOT NULL DEFAULT 'fixed',
        ADD COLUMN "production_time_minutes" integer NOT NULL DEFAULT 0,
        ALTER COLUMN "price_cents" DROP NOT NULL,
        ALTER COLUMN "duration_minutes" DROP NOT NULL,
        -- Deleting a category leaves its services without one; tenant_id stays.
        ADD CONSTRAINT "service_category_fkey" FOREIGN KEY ("tenant_id", "category_id")
          REFERENCES "service_category" ("tenant_id", "id") ON DELETE SET NULL ("category_id"),
        ADD CONSTRAINT "service_scheduling_mode_valid" CHECK ("scheduling_mode" IN ('slot', 'order')),
        ADD CONSTRAINT "service_pricing_type_valid" CHECK ("pricing_type" IN ('fixed', 'quote')),
        ADD CONSTRAINT "service_production_time_not_negative" CHECK ("production_time_minutes" >= 0),
        ADD CONSTRAINT "service_fixed_has_price"
          CHECK ("pricing_type" <> 'fixed' OR "price_cents" IS NOT NULL),
        ADD CONSTRAINT "service_slot_has_duration"
          CHECK ("scheduling_mode" <> 'slot' OR ("duration_minutes" IS NOT NULL AND "duration_minutes" > 0))
    `);
    await queryRunner.query(
      `CREATE INDEX "service_tenant_category_idx" ON "service" ("tenant_id", "category_id")`,
    );
  }

  /**
   * Services that the old schema cannot hold get the values it requires:
   * a quote without a reference price costs 0, and an order without a
   * duration lasts 60 minutes. Categories are dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "service"
         SET "price_cents" = COALESCE("price_cents", 0),
             "duration_minutes" = COALESCE("duration_minutes", 60)
       WHERE "price_cents" IS NULL OR "duration_minutes" IS NULL
    `);
    await queryRunner.query(`DROP INDEX "service_tenant_category_idx"`);
    await queryRunner.query(`
      ALTER TABLE "service"
        DROP CONSTRAINT "service_slot_has_duration",
        DROP CONSTRAINT "service_fixed_has_price",
        DROP CONSTRAINT "service_production_time_not_negative",
        DROP CONSTRAINT "service_pricing_type_valid",
        DROP CONSTRAINT "service_scheduling_mode_valid",
        DROP CONSTRAINT "service_category_fkey",
        ALTER COLUMN "duration_minutes" SET NOT NULL,
        ALTER COLUMN "price_cents" SET NOT NULL,
        DROP COLUMN "production_time_minutes",
        DROP COLUMN "pricing_type",
        DROP COLUMN "scheduling_mode",
        DROP COLUMN "category_id"
    `);
    await queryRunner.query(`DROP TABLE "service_category"`);
  }
}
