import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Whether the tenant has a public booking page. Every tenant, existing or
 * new, starts with one; a business that only manages its agenda internally
 * turns it off.
 */
export class PublicPage1790000008000 implements MigrationInterface {
  name = 'PublicPage1790000008000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tenant" ADD COLUMN "public_page_enabled" boolean NOT NULL DEFAULT true`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tenant" DROP COLUMN "public_page_enabled"`,
    );
  }
}
