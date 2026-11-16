import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Messages in the voice of each business: the tone the owner picks, an
 * optional description of the business, the switch that turns custom
 * messages on, and the templates themselves. Existing tenants get the
 * `neutro` tone and keep the system's default messages.
 */
export class ToneOfVoiceAndTemplates1790000001000 implements MigrationInterface {
  name = 'ToneOfVoiceAndTemplates1790000001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tenant"
        ADD COLUMN "tone_of_voice" text NOT NULL DEFAULT 'neutro',
        ADD COLUMN "business_description" text,
        ADD COLUMN "custom_messages_enabled" boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT "tenant_tone_of_voice_valid" CHECK ("tone_of_voice" IN
          ('formal', 'neutro', 'descontraido_direto', 'descontraido_acolhedor')),
        ADD CONSTRAINT "tenant_business_description_length"
          CHECK (char_length("business_description") <= 300)
    `);

    await queryRunner.query(`
      CREATE TABLE "notification_template" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL REFERENCES "tenant" ("id") ON DELETE CASCADE,
        "kind" text NOT NULL,
        "locale" text NOT NULL,
        "body" text NOT NULL,
        "source" text NOT NULL,
        "generated_at" timestamptz,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "notification_template_tenant_kind_locale_key" UNIQUE ("tenant_id", "kind", "locale"),
        CONSTRAINT "notification_template_kind_valid" CHECK ("kind" IN
          ('booking_confirmed', 'booking_rescheduled', 'booking_cancelled', 'booking_reminder')),
        CONSTRAINT "notification_template_source_valid" CHECK ("source" IN ('ai', 'manual')),
        CONSTRAINT "notification_template_body_length" CHECK (char_length("body") BETWEEN 1 AND 600)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notification_template"`);
    await queryRunner.query(`
      ALTER TABLE "tenant"
        DROP CONSTRAINT "tenant_business_description_length",
        DROP CONSTRAINT "tenant_tone_of_voice_valid",
        DROP COLUMN "custom_messages_enabled",
        DROP COLUMN "business_description",
        DROP COLUMN "tone_of_voice"
    `);
  }
}
