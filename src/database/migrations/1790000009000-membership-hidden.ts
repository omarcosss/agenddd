import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When a person took a business off their list. A client who leaves a
 * business they booked with keeps the membership their bookings point to,
 * hidden; booking there again brings it back.
 */
export class MembershipHidden1790000009000 implements MigrationInterface {
  name = 'MembershipHidden1790000009000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "membership" ADD COLUMN "hidden_at" timestamptz`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "membership" DROP COLUMN "hidden_at"`);
  }
}
