import { z } from 'zod';

export const SUPPORTED_LOCALES = ['pt-BR', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const booleanFromString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

/** `NAME=` in a `.env` file means "not set". */
const emptyAsUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

/**
 * Every environment variable the API reads. Parsed once at startup:
 * a missing or malformed value stops the application with a message that
 * names the variable (RNF04).
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_FORMAT: z.enum(['pretty', 'json']).default('pretty'),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  /** Origin of the web app: allowed by CORS and trusted for cross-origin writes. */
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  DEFAULT_LOCALE: z.enum(SUPPORTED_LOCALES).default('pt-BR'),

  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('agenddd-api'),
  JWT_AUDIENCE: z.string().min(1).default('agenddd'),
  ACCESS_TOKEN_TTL: z.string().min(2).default('15m'),
  REFRESH_TOKEN_TTL: z.string().min(2).default('30d'),
  /** Base-2 logarithm of the scrypt cost. 17 is the OWASP recommendation. */
  PASSWORD_SCRYPT_LOG_N: z.coerce.number().int().min(10).max(20).default(17),

  MAIL_TRANSPORT: z
    .enum(['log', 'file', 'smtp', 'resend', 'sendgrid'])
    .default('log'),
  MAIL_FROM: z.string().min(3).default('agenddd <no-reply@agenddd.local>'),
  MAIL_DIRECTORY: z.string().min(1).default('var/mail'),
  SMTP_URL: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  SENDGRID_API_KEY: z.string().optional(),

  /** Whether this instance sends queued notifications and schedules reminders. */
  NOTIFICATIONS_WORKER_ENABLED: booleanFromString.default(true),

  /**
   * Text generation. Without a key the AI features stay off and every
   * screen keeps its default behaviour. An empty value counts as unset.
   */
  GEMINI_API_KEY: emptyAsUndefined(z.string().min(1).optional()),
  GEMINI_MODEL: emptyAsUndefined(z.string().min(1).optional()),

  /**
   * Twilio Verify: sign-in by phone. All three or none; without them the
   * phone routes answer that the method is unavailable.
   */
  TWILIO_ACCOUNT_SID: emptyAsUndefined(z.string().min(1).optional()),
  TWILIO_AUTH_TOKEN: emptyAsUndefined(z.string().min(1).optional()),
  TWILIO_VERIFY_SERVICE_SID: emptyAsUndefined(z.string().min(1).optional()),

  /**
   * Proxies whose `X-Forwarded-For` is believed, as Express's `trust proxy`
   * (e.g. `loopback`, or an address range). Needed for rate limits per IP
   * when the API sits behind Nginx or is called by the web app's server.
   */
  /** `log` writes SMS to the log (development); `twilio` sends them. */
  SMS_TRANSPORT: z.enum(['log', 'twilio']).default('log'),
  /** Sender of the SMS: a Twilio phone number in E.164, or a Messaging Service SID (MG...). */
  TWILIO_SMS_FROM: emptyAsUndefined(z.string().min(1).optional()),

  TRUST_PROXY: emptyAsUndefined(z.string().min(1).optional()),

  SWAGGER_ENABLED: booleanFromString.default(true),
});

export type Env = z.infer<typeof envSchema>;

const REQUIRED_BY_TRANSPORT = {
  smtp: 'SMTP_URL',
  resend: 'RESEND_API_KEY',
  sendgrid: 'SENDGRID_API_KEY',
} as const;

/** `validate` function for `ConfigModule.forRoot()`. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  const transport = env.MAIL_TRANSPORT;
  if (
    transport === 'smtp' ||
    transport === 'resend' ||
    transport === 'sendgrid'
  ) {
    const required = REQUIRED_BY_TRANSPORT[transport];
    if (!env[required]) {
      throw new Error(
        `Invalid environment variables:\n  - ${required}: required when MAIL_TRANSPORT=${transport}`,
      );
    }
  }
  const twilio = [
    'TWILIO_ACCOUNT_SID',
    'TWILIO_AUTH_TOKEN',
    'TWILIO_VERIFY_SERVICE_SID',
  ] as const;
  const missing = twilio.filter((name) => !env[name]);
  if (missing.length > 0 && missing.length < twilio.length) {
    throw new Error(
      `Invalid environment variables:\n${missing
        .map(
          (name) =>
            `  - ${name}: required when the other TWILIO_ variables are set`,
        )
        .join('\n')}`,
    );
  }
  if (env.SMS_TRANSPORT === 'twilio') {
    const needed = [
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'TWILIO_SMS_FROM',
    ] as const;
    const absent = needed.filter((name) => !env[name]);
    if (absent.length > 0) {
      throw new Error(
        `Invalid environment variables:\n${absent
          .map((name) => `  - ${name}: required when SMS_TRANSPORT=twilio`)
          .join('\n')}`,
      );
    }
  }
  if (env.GEMINI_API_KEY && !env.GEMINI_MODEL) {
    throw new Error(
      'Invalid environment variables:\n  - GEMINI_MODEL: required when GEMINI_API_KEY is set',
    );
  }
  return env;
}
