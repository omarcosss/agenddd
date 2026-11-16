import type { MigrationInterface, QueryRunner } from 'typeorm';

const STATUSES_V1 = `('confirmed', 'cancelled')`;
const STATUSES_V2 = `('quote_requested', 'quote_sent', 'confirmed', 'cancelled', 'declined', 'expired')`;

/**
 * Orders and quotes (RF06, RF19, RF20). A booking is either a slot of a
 * resource (`slot`, with an end) or an order for a date and pickup time
 * (`order`, no end, optional resource). Its price is copied from the
 * service when it is requested, or set by the quote, so the history does
 * not move when the service changes.
 *
 * `period` is generated only for bookings that have an end, and the
 * exclusion constraint now covers confirmed slots only: orders never
 * block one another. Existing bookings become `slot` with the price and
 * currency of their service.
 */
export class BookingModes1790000005000 implements MigrationInterface {
  name = 'BookingModes1790000005000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tenant"
        ADD COLUMN "order_daily_capacity" integer,
        ADD COLUMN "quote_validity_days" integer NOT NULL DEFAULT 7,
        ADD CONSTRAINT "tenant_order_daily_capacity_positive" CHECK ("order_daily_capacity" > 0),
        ADD CONSTRAINT "tenant_quote_validity_days_range" CHECK ("quote_validity_days" BETWEEN 1 AND 90)
    `);

    await queryRunner.query(`
      ALTER TABLE "booking"
        ADD COLUMN "mode" text NOT NULL DEFAULT 'slot',
        ADD COLUMN "price_cents" integer,
        ADD COLUMN "currency" char(3),
        ADD COLUMN "client_notes" text,
        ADD COLUMN "internal_notes" text,
        ADD COLUMN "quote_message" text,
        ADD COLUMN "quoted_at" timestamptz,
        ADD COLUMN "quote_expires_at" timestamptz
    `);
    await queryRunner.query(`
      UPDATE "booking" b
         SET "price_cents" = s."price_cents", "currency" = s."currency"
        FROM "service" s
       WHERE s."tenant_id" = b."tenant_id" AND s."id" = b."service_id"
    `);

    // `period` is a generated column: recreated with its new expression.
    await queryRunner.query(`
      ALTER TABLE "booking"
        DROP CONSTRAINT "booking_no_overlap",
        DROP CONSTRAINT "booking_status_valid",
        DROP CONSTRAINT "booking_period_valid",
        DROP COLUMN "period"
    `);
    await queryRunner.query(`
      ALTER TABLE "booking"
        ADD COLUMN "period" tstzrange GENERATED ALWAYS AS (
          CASE WHEN "ends_at" IS NOT NULL THEN tstzrange("starts_at", "ends_at", '[)') END
        ) STORED,
        ALTER COLUMN "resource_id" DROP NOT NULL,
        ALTER COLUMN "ends_at" DROP NOT NULL,
        ALTER COLUMN "currency" SET NOT NULL,
        ADD CONSTRAINT "booking_status_valid" CHECK ("status" IN ${STATUSES_V2}),
        ADD CONSTRAINT "booking_mode_valid" CHECK ("mode" IN ('slot', 'order')),
        ADD CONSTRAINT "booking_slot_shape" CHECK (
          "mode" <> 'slot'
          OR ("resource_id" IS NOT NULL AND "ends_at" IS NOT NULL AND "ends_at" > "starts_at")
        ),
        ADD CONSTRAINT "booking_order_shape" CHECK ("mode" <> 'order' OR "ends_at" IS NULL),
        ADD CONSTRAINT "booking_confirmed_has_price"
          CHECK ("status" <> 'confirmed' OR "price_cents" IS NOT NULL),
        ADD CONSTRAINT "booking_price_not_negative" CHECK ("price_cents" >= 0),
        ADD CONSTRAINT "booking_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
        ADD CONSTRAINT "booking_no_overlap"
          EXCLUDE USING gist ("resource_id" WITH =, "period" WITH &&)
          WHERE ("status" = 'confirmed' AND "mode" = 'slot')
    `);
    // `booking_tenant_starts_at_idx` (tenant_id, starts_at) already exists since the first migration.
    await queryRunner.query(`
      CREATE INDEX "booking_quote_expires_at_idx" ON "booking" ("quote_expires_at")
        WHERE "status" = 'quote_sent'
    `);
  }

  /**
   * The old schema has no orders and no quotes. Orders are deleted (with
   * their notifications); bookings still waiting on a quote, or whose quote
   * was declined or expired, become cancelled.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "booking" WHERE "mode" = 'order' OR "resource_id" IS NULL`,
    );
    await queryRunner.query(`
      UPDATE "booking"
         SET "status" = 'cancelled', "cancelled_at" = COALESCE("cancelled_at", now())
       WHERE "status" NOT IN ${STATUSES_V1}
    `);
    await queryRunner.query(`DROP INDEX "booking_quote_expires_at_idx"`);
    await queryRunner.query(`
      ALTER TABLE "booking"
        DROP CONSTRAINT "booking_no_overlap",
        DROP CONSTRAINT "booking_currency_format",
        DROP CONSTRAINT "booking_price_not_negative",
        DROP CONSTRAINT "booking_confirmed_has_price",
        DROP CONSTRAINT "booking_order_shape",
        DROP CONSTRAINT "booking_slot_shape",
        DROP CONSTRAINT "booking_mode_valid",
        DROP CONSTRAINT "booking_status_valid",
        DROP COLUMN "period",
        ALTER COLUMN "ends_at" SET NOT NULL,
        ALTER COLUMN "resource_id" SET NOT NULL,
        DROP COLUMN "quote_expires_at",
        DROP COLUMN "quoted_at",
        DROP COLUMN "quote_message",
        DROP COLUMN "internal_notes",
        DROP COLUMN "client_notes",
        DROP COLUMN "currency",
        DROP COLUMN "price_cents",
        DROP COLUMN "mode"
    `);
    await queryRunner.query(`
      ALTER TABLE "booking"
        ADD COLUMN "period" tstzrange GENERATED ALWAYS AS (tstzrange("starts_at", "ends_at", '[)')) STORED,
        ADD CONSTRAINT "booking_status_valid" CHECK ("status" IN ${STATUSES_V1}),
        ADD CONSTRAINT "booking_period_valid" CHECK ("starts_at" < "ends_at"),
        ADD CONSTRAINT "booking_no_overlap"
          EXCLUDE USING gist ("resource_id" WITH =, "period" WITH &&)
          WHERE ("status" = 'confirmed')
    `);
    await queryRunner.query(`
      ALTER TABLE "tenant"
        DROP CONSTRAINT "tenant_quote_validity_days_range",
        DROP CONSTRAINT "tenant_order_daily_capacity_positive",
        DROP COLUMN "quote_validity_days",
        DROP COLUMN "order_daily_capacity"
    `);
  }
}
