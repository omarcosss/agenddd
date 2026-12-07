import type { MigrationInterface, QueryRunner } from 'typeorm';

export class QuoteImages1790000011000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking"
       ADD COLUMN "quote_images" bytea[] NOT NULL DEFAULT '{}'::bytea[],
       ADD CONSTRAINT "booking_quote_images_limit" CHECK (cardinality("quote_images") <= 3)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking" DROP CONSTRAINT "booking_quote_images_limit", DROP COLUMN "quote_images"`,
    );
  }
}
