import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Default opening hours of the establishment (RF16). `working_hours` and
 * `availability_exception` rows with no `resource_id` belong to the
 * establishment; a resource either inherits them (`uses_business_hours`)
 * or keeps hours of its own, which replace them.
 *
 * Resources that already have hours keep them, so nothing changes for the
 * existing tenants. Rows without a resource still carry `tenant_id`, now
 * checked by a plain foreign key: the composite one does not apply to them.
 */
export class BusinessHours1790000003000 implements MigrationInterface {
  name = 'BusinessHours1790000003000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "resource"
        ADD COLUMN "uses_business_hours" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      UPDATE "resource" r SET "uses_business_hours" = false
       WHERE EXISTS (SELECT 1 FROM "working_hours" w
                      WHERE w."tenant_id" = r."tenant_id" AND w."resource_id" = r."id")
    `);

    for (const table of ['working_hours', 'availability_exception']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          ALTER COLUMN "resource_id" DROP NOT NULL,
          ADD CONSTRAINT "${table}_tenant_fkey" FOREIGN KEY ("tenant_id")
            REFERENCES "tenant" ("id") ON DELETE CASCADE
      `);
    }
    await queryRunner.query(`
      CREATE INDEX "working_hours_business_weekday_idx"
        ON "working_hours" ("tenant_id", "weekday") WHERE "resource_id" IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "availability_exception_business_period_idx"
        ON "availability_exception" USING gist ("tenant_id", "period")
        WHERE "resource_id" IS NULL
    `);
  }

  /**
   * Gives each resource what it was getting from the establishment before
   * dropping the establishment's rows: its hours, for resources that
   * inherited them, and its exceptions, blocks for every resource and extra
   * hours for the inheriting ones. The minutes stay as written, in the
   * resource's zone when it has its own.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "working_hours" ("tenant_id", "resource_id", "weekday", "start_minute", "end_minute")
      SELECT r."tenant_id", r."id", w."weekday", w."start_minute", w."end_minute"
        FROM "resource" r
        JOIN "working_hours" w ON w."tenant_id" = r."tenant_id" AND w."resource_id" IS NULL
       WHERE r."uses_business_hours"
    `);
    await queryRunner.query(`
      INSERT INTO "availability_exception" ("tenant_id", "resource_id", "starts_at", "ends_at", "type", "reason", "created_at")
      SELECT r."tenant_id", r."id", e."starts_at", e."ends_at", e."type", e."reason", e."created_at"
        FROM "resource" r
        JOIN "availability_exception" e ON e."tenant_id" = r."tenant_id" AND e."resource_id" IS NULL
       WHERE e."type" = 'block' OR r."uses_business_hours"
    `);
    await queryRunner.query(
      `DROP INDEX "availability_exception_business_period_idx"`,
    );
    await queryRunner.query(`DROP INDEX "working_hours_business_weekday_idx"`);
    for (const table of ['working_hours', 'availability_exception']) {
      await queryRunner.query(
        `DELETE FROM "${table}" WHERE "resource_id" IS NULL`,
      );
      await queryRunner.query(`
        ALTER TABLE "${table}"
          DROP CONSTRAINT "${table}_tenant_fkey",
          ALTER COLUMN "resource_id" SET NOT NULL
      `);
    }
    await queryRunner.query(
      `ALTER TABLE "resource" DROP COLUMN "uses_business_hours"`,
    );
  }
}
