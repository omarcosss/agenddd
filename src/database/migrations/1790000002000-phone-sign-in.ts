import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sign-in by phone. A user may now have a verified phone number, unique
 * across the application, and a date of birth; e-mail and password become
 * optional, for people who only ever sign in by phone. Existing users keep
 * their e-mail, password and sessions untouched, with no phone until they
 * verify one.
 */
export class PhoneSignIn1790000002000 implements MigrationInterface {
  name = 'PhoneSignIn1790000002000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
        ALTER COLUMN "email" DROP NOT NULL,
        ALTER COLUMN "password_hash" DROP NOT NULL,
        ALTER COLUMN "name" SET DEFAULT '',
        ADD COLUMN "phone" text,
        ADD COLUMN "phone_verified_at" timestamptz,
        ADD COLUMN "birth_date" date,
        ADD CONSTRAINT "user_phone_key" UNIQUE ("phone"),
        ADD CONSTRAINT "user_phone_e164" CHECK ("phone" ~ '^\\+[1-9][0-9]{7,14}$'),
        ADD CONSTRAINT "user_identifier_present"
          CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL)
    `);
  }

  /** Fails, on purpose, while accounts without an e-mail exist: they cannot go back. */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
        DROP CONSTRAINT "user_identifier_present",
        DROP CONSTRAINT "user_phone_e164",
        DROP CONSTRAINT "user_phone_key",
        DROP COLUMN "birth_date",
        DROP COLUMN "phone_verified_at",
        DROP COLUMN "phone",
        ALTER COLUMN "name" DROP DEFAULT,
        ALTER COLUMN "password_hash" SET NOT NULL,
        ALTER COLUMN "email" SET NOT NULL
    `);
  }
}
