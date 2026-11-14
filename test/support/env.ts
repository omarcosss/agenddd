import { existsSync } from 'node:fs';

/**
 * Environment of the end-to-end tests. Values already in the environment
 * (CI) win; a local `.env` supplies the rest. The tests always run against
 * `TEST_DATABASE_URL`, never the development database.
 */
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

process.env.TEST_DATABASE_URL ??=
  'postgres://agenddd:agenddd@localhost:5432/agenddd_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-test';
process.env.MAIL_TRANSPORT = 'log';
// Nothing is sent in the background: tests dispatch explicitly.
process.env.NOTIFICATIONS_WORKER_ENABLED = 'false';
// Cheapest scrypt cost the hasher accepts, to keep sign-ups fast.
process.env.PASSWORD_SCRYPT_LOG_N = '10';
process.env.DEFAULT_LOCALE = 'pt-BR';
process.env.WEB_ORIGIN = 'http://localhost:3000';
