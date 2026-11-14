import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { instantSchema } from '../../common/validation/schemas.js';

export const EXCEPTION_TYPES = ['block', 'extra'] as const;
export type ExceptionType = (typeof EXCEPTION_TYPES)[number];

/** Wall-clock time, `HH:mm`. `24:00` is midnight at the end of the day. */
const timeSchema = z.string().regex(/^(?:([01]\d|2[0-3]):[0-5]\d|24:00)$/);

export const timeToMinutes = (time: string): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const minutesToTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const workingWindowSchema = z
  .object({
    /** 0 (Sunday) to 6 (Saturday). */
    weekday: z.number().int().min(0).max(6),
    start: timeSchema,
    end: timeSchema,
  })
  .refine((window) => timeToMinutes(window.start) < timeToMinutes(window.end), {
    path: ['end'],
    message: i18nIssueMessage('validation.timeRange'),
  });

/** The whole weekly schedule of a resource: a PUT replaces it. */
export const replaceWorkingHoursSchema = z.object({
  windows: z.array(workingWindowSchema).max(70),
});
export type ReplaceWorkingHoursDto = z.infer<typeof replaceWorkingHoursSchema>;

export interface WorkingWindowResponse {
  weekday: number;
  /** Local time of the resource, `HH:mm`. */
  start: string;
  end: string;
}

export const createExceptionSchema = z
  .object({
    startsAt: instantSchema,
    endsAt: instantSchema,
    type: z.enum(EXCEPTION_TYPES),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((exception) => exception.startsAt < exception.endsAt, {
    path: ['endsAt'],
    message: i18nIssueMessage('validation.timeRange'),
  });
export type CreateExceptionDto = z.infer<typeof createExceptionSchema>;

export interface ExceptionResponse {
  id: string;
  /** ISO 8601, UTC. */
  startsAt: string;
  endsAt: string;
  type: ExceptionType;
  reason: string | null;
}
