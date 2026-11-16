import {
  minutes,
  seconds,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import { normalizePhone } from './phone.js';

export const RESEND_COOLDOWN_SECONDS = 60;

interface ThrottledRequest {
  ip?: string;
  body?: { phone?: unknown };
}

const ipOf = (request: ThrottledRequest) => request.ip ?? 'unknown';

/** The number in the body, normalized so that every way of typing it shares one bucket. */
const phoneOf = (request: ThrottledRequest) => {
  const typed = request.body?.phone;
  return (
    (typeof typed === 'string' ? normalizePhone(typed) : null) ??
    `ip:${ipOf(request)}`
  );
};

/**
 * Limits of the phone routes (the only ones with `ThrottlerGuard`), each
 * counted per route. They are the first
 * line: Twilio Verify also stops at 5 sends and 5 checks per verification.
 * Kept in memory, per instance.
 */
export const phoneThrottlerOptions: ThrottlerModuleOptions = {
  throttlers: [
    {
      name: 'ip',
      ttl: minutes(10),
      limit: 10,
      getTracker: (request) => ipOf(request),
    },
    {
      name: 'phone',
      ttl: minutes(10),
      limit: 5,
      getTracker: (request) => phoneOf(request),
    },
    {
      // One SMS per number per minute: the resend cooldown.
      name: 'cooldown',
      ttl: seconds(RESEND_COOLDOWN_SECONDS),
      limit: 1,
      getTracker: (request) => phoneOf(request),
    },
  ],
};

/** Limits on the route that sends a code. */
export const SEND_LIMITS = {
  ip: { limit: 10, ttl: minutes(10) },
  phone: { limit: 3, ttl: minutes(10) },
  cooldown: { limit: 1, ttl: seconds(RESEND_COOLDOWN_SECONDS) },
};

/** Limits on the route that checks a code: 5 attempts per number every 10 minutes. */
export const CHECK_LIMITS = {
  ip: { limit: 20, ttl: minutes(10) },
  phone: { limit: 5, ttl: minutes(10) },
};
