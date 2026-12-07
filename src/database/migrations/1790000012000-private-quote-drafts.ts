import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PrivateQuoteDrafts1790000012000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking"
       ADD COLUMN "quote_draft" boolean NOT NULL DEFAULT false,
       ADD CONSTRAINT "booking_quote_draft_status"
       CHECK (NOT "quote_draft" OR "status" IN ('quote_requested', 'declined', 'cancelled'))`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM "booking" WHERE "quote_draft") THEN
          RAISE EXCEPTION 'Cannot roll back while private quote drafts exist';
        END IF;
      END $$;
    `);
    await queryRunner.query(
      `ALTER TABLE "booking" DROP CONSTRAINT "booking_quote_draft_status", DROP COLUMN "quote_draft"`,
    );
  }
}
