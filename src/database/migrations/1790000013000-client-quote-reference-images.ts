import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ClientQuoteReferenceImages1790000013000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking"
       ADD COLUMN "reference_images" bytea[] NOT NULL DEFAULT '{}'::bytea[],
       ADD CONSTRAINT "booking_reference_images_limit" CHECK (cardinality("reference_images") <= 3)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking" DROP CONSTRAINT "booking_reference_images_limit", DROP COLUMN "reference_images"`,
    );
  }
}
