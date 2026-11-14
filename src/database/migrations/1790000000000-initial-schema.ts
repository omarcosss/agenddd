import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 1 schema. Written by hand because the guarantees that matter most
 * are not expressible as entity decorators:
 *
 * - every business table carries `tenant_id`, and child rows reference their
 *   parents through composite foreign keys that include it, so a row can
 *   never point at another tenant's resource, service, member or booking;
 * - `booking.period` and `availability_exception.period` are `tstzrange`
 *   columns generated with `[)` bounds, so back-to-back bookings never collide;
 * - an exclusion constraint refuses two confirmed bookings of one resource
 *   whose periods overlap, whatever the application does.
 */
export class InitialSchema1790000000000 implements MigrationInterface {
  name = 'InitialSchema1790000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // `=` on uuid inside a GiST index, for the exclusion constraint.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);

    await queryRunner.query(`
      CREATE TABLE "tenant" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" text NOT NULL,
        "slug" text NOT NULL,
        "timezone" text NOT NULL,
        "currency" char(3) NOT NULL,
        "default_locale" text NOT NULL,
        "theme" jsonb NOT NULL DEFAULT '{}',
        "slot_interval_minutes" integer NOT NULL DEFAULT 30,
        "min_booking_notice_minutes" integer NOT NULL DEFAULT 60,
        "max_booking_advance_days" integer NOT NULL DEFAULT 90,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "tenant_slug_key" UNIQUE ("slug"),
        CONSTRAINT "tenant_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        CONSTRAINT "tenant_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "tenant_slot_interval_range" CHECK ("slot_interval_minutes" BETWEEN 5 AND 1440),
        CONSTRAINT "tenant_min_notice_range" CHECK ("min_booking_notice_minutes" >= 0),
        CONSTRAINT "tenant_max_advance_range" CHECK ("max_booking_advance_days" >= 1)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "user" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email" text NOT NULL,
        "password_hash" text NOT NULL,
        "name" text NOT NULL,
        "locale" text,
        "timezone" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "user_email_key" UNIQUE ("email"),
        CONSTRAINT "user_email_normalized" CHECK ("email" = lower("email"))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "membership" (
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "user_id" uuid NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
        "role" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("tenant_id", "user_id"),
        CONSTRAINT "membership_role_valid" CHECK ("role" IN ('owner', 'staff', 'client'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "membership_user_id_idx" ON "membership" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "resource" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "type" text NOT NULL,
        "name" text NOT NULL,
        "timezone" text,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "resource_tenant_id_id_key" UNIQUE ("tenant_id", "id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "service" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "duration_minutes" integer NOT NULL,
        "price_cents" integer NOT NULL,
        "currency" char(3) NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "service_tenant_id_id_key" UNIQUE ("tenant_id", "id"),
        CONSTRAINT "service_duration_positive" CHECK ("duration_minutes" BETWEEN 1 AND 1440),
        CONSTRAINT "service_price_not_negative" CHECK ("price_cents" >= 0),
        CONSTRAINT "service_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$')
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "resource_service" (
        "tenant_id" uuid NOT NULL,
        "resource_id" uuid NOT NULL,
        "service_id" uuid NOT NULL,
        PRIMARY KEY ("resource_id", "service_id"),
        CONSTRAINT "resource_service_resource_fkey" FOREIGN KEY ("tenant_id", "resource_id")
          REFERENCES "resource" ("tenant_id", "id") ON DELETE CASCADE,
        CONSTRAINT "resource_service_service_fkey" FOREIGN KEY ("tenant_id", "service_id")
          REFERENCES "service" ("tenant_id", "id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "resource_service_service_id_idx" ON "resource_service" ("service_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "working_hours" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "resource_id" uuid NOT NULL,
        "weekday" smallint NOT NULL,
        "start_minute" smallint NOT NULL,
        "end_minute" smallint NOT NULL,
        CONSTRAINT "working_hours_resource_fkey" FOREIGN KEY ("tenant_id", "resource_id")
          REFERENCES "resource" ("tenant_id", "id") ON DELETE CASCADE,
        CONSTRAINT "working_hours_weekday_range" CHECK ("weekday" BETWEEN 0 AND 6),
        CONSTRAINT "working_hours_minutes_range"
          CHECK ("start_minute" >= 0 AND "end_minute" <= 1440 AND "start_minute" < "end_minute")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "working_hours_resource_weekday_idx" ON "working_hours" ("resource_id", "weekday")`,
    );

    await queryRunner.query(`
      CREATE TABLE "availability_exception" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "resource_id" uuid NOT NULL,
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz NOT NULL,
        "period" tstzrange GENERATED ALWAYS AS (tstzrange("starts_at", "ends_at", '[)')) STORED,
        "type" text NOT NULL,
        "reason" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "availability_exception_resource_fkey" FOREIGN KEY ("tenant_id", "resource_id")
          REFERENCES "resource" ("tenant_id", "id") ON DELETE CASCADE,
        CONSTRAINT "availability_exception_type_valid" CHECK ("type" IN ('block', 'extra')),
        CONSTRAINT "availability_exception_period_valid" CHECK ("starts_at" < "ends_at")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "availability_exception_resource_period_idx"
        ON "availability_exception" USING gist ("resource_id", "period")
    `);

    await queryRunner.query(`
      CREATE TABLE "booking" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "resource_id" uuid NOT NULL,
        "service_id" uuid NOT NULL,
        "client_id" uuid NOT NULL,
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz NOT NULL,
        "period" tstzrange GENERATED ALWAYS AS (tstzrange("starts_at", "ends_at", '[)')) STORED,
        "status" text NOT NULL DEFAULT 'confirmed',
        "cancelled_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "booking_tenant_id_id_key" UNIQUE ("tenant_id", "id"),
        CONSTRAINT "booking_resource_fkey" FOREIGN KEY ("tenant_id", "resource_id")
          REFERENCES "resource" ("tenant_id", "id") ON DELETE RESTRICT,
        CONSTRAINT "booking_service_fkey" FOREIGN KEY ("tenant_id", "service_id")
          REFERENCES "service" ("tenant_id", "id") ON DELETE RESTRICT,
        CONSTRAINT "booking_client_fkey" FOREIGN KEY ("tenant_id", "client_id")
          REFERENCES "membership" ("tenant_id", "user_id") ON DELETE RESTRICT,
        CONSTRAINT "booking_status_valid" CHECK ("status" IN ('confirmed', 'cancelled')),
        CONSTRAINT "booking_period_valid" CHECK ("starts_at" < "ends_at"),
        CONSTRAINT "booking_no_overlap"
          EXCLUDE USING gist ("resource_id" WITH =, "period" WITH &&)
          WHERE ("status" = 'confirmed')
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "booking_tenant_starts_at_idx" ON "booking" ("tenant_id", "starts_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "booking_tenant_client_starts_at_idx" ON "booking" ("tenant_id", "client_id", "starts_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "notification" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "booking_id" uuid NOT NULL,
        "recipient_id" uuid NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
        "channel" text NOT NULL,
        "kind" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "attempts" integer NOT NULL DEFAULT 0,
        "sent_at" timestamptz,
        "last_error" text,
        "next_attempt_at" timestamptz NOT NULL DEFAULT now(),
        "dedupe_key" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "notification_booking_fkey" FOREIGN KEY ("tenant_id", "booking_id")
          REFERENCES "booking" ("tenant_id", "id") ON DELETE CASCADE,
        CONSTRAINT "notification_dedupe_key_key" UNIQUE ("dedupe_key"),
        CONSTRAINT "notification_status_valid" CHECK ("status" IN ('pending', 'sent', 'failed')),
        CONSTRAINT "notification_kind_valid" CHECK ("kind" IN
          ('booking_confirmed', 'booking_rescheduled', 'booking_cancelled', 'booking_reminder'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "notification_pending_idx" ON "notification" ("next_attempt_at")
        WHERE "status" = 'pending'
    `);
    await queryRunner.query(
      `CREATE INDEX "notification_booking_id_idx" ON "notification" ("booking_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "refresh_token" (
        "id" text PRIMARY KEY,
        "family_id" text NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "family_expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "revoked" boolean NOT NULL DEFAULT false,
        "claims" jsonb
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "refresh_token_family_id_idx" ON "refresh_token" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "refresh_token_user_id_idx" ON "refresh_token" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "refresh_token_family_expires_at_idx" ON "refresh_token" ("family_expires_at")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'refresh_token',
      'notification',
      'booking',
      'availability_exception',
      'working_hours',
      'resource_service',
      'service',
      'resource',
      'membership',
      'user',
      'tenant',
    ]) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }
  }
}
