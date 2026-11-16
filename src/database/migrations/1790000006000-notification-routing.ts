import type { MigrationInterface, QueryRunner } from 'typeorm';

const KINDS_V1 = `('booking_confirmed', 'booking_rescheduled', 'booking_cancelled', 'booking_reminder')`;
const KINDS_V2 = `('booking_confirmed', 'booking_rescheduled', 'booking_cancelled', 'booking_reminder',
  'booking_quote_requested', 'booking_quote_sent', 'booking_quote_declined', 'booking_quote_expired')`;
const DEFAULT_REMINDER_MINUTES = 1440;

/**
 * Where notifications go (RF08, RF17, RF18). The establishment's notices go
 * to its destinations instead of to every owner and staff member; clients
 * are reached through the tenant's channel order; reminders follow rules of
 * the tenant instead of one setting for the whole application.
 *
 * To keep the existing tenants as they are, each gets one reminder rule
 * with the lead time used until now (`REMINDER_LEAD_MINUTES`, 1440 by
 * default, fitted to 60 to 10080) and an e-mail destination for each owner
 * and staff member who has an e-mail address.
 */
export class NotificationRouting1790000006000 implements MigrationInterface {
  name = 'NotificationRouting1790000006000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tenant"
        ADD COLUMN "client_channel_priority" text[] NOT NULL DEFAULT '{email,sms}',
        ADD CONSTRAINT "tenant_client_channel_priority_valid" CHECK (
          "client_channel_priority" <@ ARRAY['email', 'sms', 'whatsapp']::text[]
          AND cardinality("client_channel_priority") BETWEEN 1 AND 3
        )
    `);

    await queryRunner.query(`
      CREATE TABLE "notification_destination" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "channel" text NOT NULL,
        "address" text NOT NULL,
        "label" text,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "notification_destination_tenant_id_id_key" UNIQUE ("tenant_id", "id"),
        CONSTRAINT "notification_destination_address_key" UNIQUE ("tenant_id", "channel", "address"),
        CONSTRAINT "notification_destination_channel_valid" CHECK ("channel" IN ('email', 'sms', 'whatsapp')),
        CONSTRAINT "notification_destination_address_valid" CHECK (
          ("channel" = 'email' AND "address" ~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$'
            AND "address" = lower("address"))
          OR ("channel" IN ('sms', 'whatsapp') AND "address" ~ '^\\+[1-9][0-9]{7,14}$')
        ),
        CONSTRAINT "notification_destination_label_length" CHECK (char_length("label") <= 80)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "reminder_rule" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "offset_minutes" integer NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "reminder_rule_tenant_id_id_key" UNIQUE ("tenant_id", "id"),
        CONSTRAINT "reminder_rule_offset_key" UNIQUE ("tenant_id", "offset_minutes"),
        CONSTRAINT "reminder_rule_offset_range" CHECK ("offset_minutes" BETWEEN 60 AND 10080)
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "notification"
        ADD COLUMN "audience" text,
        ADD COLUMN "recipient_address" text,
        ADD COLUMN "reminder_rule_id" uuid,
        ALTER COLUMN "recipient_id" DROP NOT NULL
    `);
    await queryRunner.query(`
      UPDATE "notification" n
         SET "audience" = CASE WHEN n."recipient_id" = b."client_id" THEN 'client' ELSE 'establishment' END,
             "recipient_address" = u."email"
        FROM "booking" b, "user" u
       WHERE b."tenant_id" = n."tenant_id" AND b."id" = n."booking_id" AND u."id" = n."recipient_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "notification"
        ALTER COLUMN "audience" SET NOT NULL,
        DROP CONSTRAINT "notification_status_valid",
        DROP CONSTRAINT "notification_kind_valid",
        ADD CONSTRAINT "notification_status_valid"
          CHECK ("status" IN ('pending', 'sent', 'failed', 'skipped')),
        ADD CONSTRAINT "notification_kind_valid" CHECK ("kind" IN ${KINDS_V2}),
        ADD CONSTRAINT "notification_audience_valid" CHECK ("audience" IN ('client', 'establishment')),
        ADD CONSTRAINT "notification_channel_valid" CHECK ("channel" IN ('email', 'sms', 'whatsapp')),
        ADD CONSTRAINT "notification_recipient_present"
          CHECK ("recipient_id" IS NOT NULL OR "recipient_address" IS NOT NULL),
        ADD CONSTRAINT "notification_reminder_rule_fkey" FOREIGN KEY ("tenant_id", "reminder_rule_id")
          REFERENCES "reminder_rule" ("tenant_id", "id") ON DELETE SET NULL ("reminder_rule_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "notification_template"
        DROP CONSTRAINT "notification_template_kind_valid",
        ADD CONSTRAINT "notification_template_kind_valid" CHECK ("kind" IN ${KINDS_V2})
    `);

    await queryRunner.query(
      `INSERT INTO "reminder_rule" ("tenant_id", "offset_minutes") SELECT "id", $1 FROM "tenant"`,
      [currentReminderMinutes()],
    );
    await queryRunner.query(`
      INSERT INTO "notification_destination" ("tenant_id", "channel", "address", "label")
      SELECT m."tenant_id", 'email', u."email", NULLIF(left(u."name", 80), '')
        FROM "membership" m
        JOIN "user" u ON u."id" = m."user_id"
       WHERE m."role" IN ('owner', 'staff') AND u."email" IS NOT NULL
      ON CONFLICT DO NOTHING
    `);
  }

  /**
   * Notifications the old schema cannot describe (quote events, and those
   * sent to a destination rather than to a user) are deleted; skipped ones
   * become failed. Destinations and rules are dropped: the old code sends to
   * every owner and staff member, every `REMINDER_LEAD_MINUTES`.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "notification" WHERE "kind" NOT IN ${KINDS_V1} OR "recipient_id" IS NULL
    `);
    await queryRunner.query(`
      DELETE FROM "notification_template" WHERE "kind" NOT IN ${KINDS_V1}
    `);
    await queryRunner.query(`
      UPDATE "notification" SET "status" = 'failed', "last_error" = COALESCE("last_error", 'skipped')
       WHERE "status" = 'skipped'
    `);
    await queryRunner.query(`
      ALTER TABLE "notification_template"
        DROP CONSTRAINT "notification_template_kind_valid",
        ADD CONSTRAINT "notification_template_kind_valid" CHECK ("kind" IN ${KINDS_V1})
    `);
    await queryRunner.query(`
      ALTER TABLE "notification"
        DROP CONSTRAINT "notification_reminder_rule_fkey",
        DROP CONSTRAINT "notification_recipient_present",
        DROP CONSTRAINT "notification_channel_valid",
        DROP CONSTRAINT "notification_audience_valid",
        DROP CONSTRAINT "notification_kind_valid",
        DROP CONSTRAINT "notification_status_valid",
        ADD CONSTRAINT "notification_kind_valid" CHECK ("kind" IN ${KINDS_V1}),
        ADD CONSTRAINT "notification_status_valid" CHECK ("status" IN ('pending', 'sent', 'failed')),
        ALTER COLUMN "recipient_id" SET NOT NULL,
        DROP COLUMN "reminder_rule_id",
        DROP COLUMN "recipient_address",
        DROP COLUMN "audience"
    `);
    await queryRunner.query(`DROP TABLE "reminder_rule"`);
    await queryRunner.query(`DROP TABLE "notification_destination"`);
    await queryRunner.query(`
      ALTER TABLE "tenant"
        DROP CONSTRAINT "tenant_client_channel_priority_valid",
        DROP COLUMN "client_channel_priority"
    `);
  }
}

/** The lead time reminders used before rules existed, fitted to what a rule accepts. */
export function currentReminderMinutes(
  raw: string | undefined = process.env.REMINDER_LEAD_MINUTES,
): number {
  const minutes = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(minutes)
    ? Math.min(Math.max(minutes, 60), 10080)
    : DEFAULT_REMINDER_MINUTES;
}
