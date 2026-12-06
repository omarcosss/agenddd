import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Leave historical cancellations intact. The actor is a snapshot so it
 * survives membership changes and account merges.
 */
export class BookingCancellationDetails1790000010000 implements MigrationInterface {
  name = 'BookingCancellationDetails1790000010000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "booking"
        ADD COLUMN "cancelled_by_id" uuid,
        ADD COLUMN "cancelled_by_name" text,
        ADD COLUMN "cancellation_reason" text
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "booking"
        DROP COLUMN "cancelled_by_id",
        DROP COLUMN "cancelled_by_name",
        DROP COLUMN "cancellation_reason"
    `);
  }
}
