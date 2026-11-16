import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When a booking's current time became firm: when it was confirmed, moved,
 * or its quote accepted. A reminder whose moment had already passed by
 * then is not sent late (RF17). Existing bookings take their creation time.
 */
export class BookingScheduledAt1790000007000 implements MigrationInterface {
  name = 'BookingScheduledAt1790000007000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "booking" ADD COLUMN "scheduled_at" timestamptz`,
    );
    await queryRunner.query(
      `UPDATE "booking" SET "scheduled_at" = "created_at"`,
    );
    await queryRunner.query(`
      ALTER TABLE "booking"
        ALTER COLUMN "scheduled_at" SET NOT NULL,
        ALTER COLUMN "scheduled_at" SET DEFAULT now()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "booking" DROP COLUMN "scheduled_at"`);
  }
}
