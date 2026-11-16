'use server';

import { getLocale, getTranslations } from 'next-intl/server';
import { revalidatePath } from 'next/cache';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import {
  api,
  ApiError,
  type ExceptionType,
  type Role,
  type ServiceHintResponse,
  type TemplateKind,
} from '@/lib/api';
import {
  integer,
  messagingBody,
  optionalText,
  runAction,
  text,
  type FormState,
} from '@/lib/forms';
import { zonedDateTimeToIso } from '@/lib/time';

/** Every tenant page is rendered per request; this refreshes the one the form is on. */
const refresh = () => revalidatePath('/[locale]/t/[tenantSlug]', 'layout');

async function saved(): Promise<FormState> {
  refresh();
  const t = await getTranslations('common');
  return { status: 'success', message: t('saved') };
}

const checked = (formData: FormData, name: string) =>
  formData.get(name) === 'on';
const all = (formData: FormData, name: string) =>
  formData
    .getAll(name)
    .filter((value): value is string => typeof value === 'string');
const toCents = (value: string) =>
  Math.round(Number(value.replace(',', '.')) * 100);

// --- Settings and members ---------------------------------------------------

export async function updateTenantAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const locale = text(formData, 'defaultLocale');
    await api.tenants.update(slug, {
      name: text(formData, 'name'),
      timezone: text(formData, 'timezone'),
      currency: text(formData, 'currency').toUpperCase(),
      defaultLocale: routing.locales.find((candidate) => candidate === locale),
      slotIntervalMinutes: integer(formData, 'slotIntervalMinutes'),
      minBookingNoticeMinutes: integer(formData, 'minBookingNoticeMinutes'),
      maxBookingAdvanceDays: integer(formData, 'maxBookingAdvanceDays'),
      ...messagingBody(formData),
    });
    return saved();
  });
}

export async function addMemberAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.members.add(slug, {
      email: text(formData, 'email'),
      role: text(formData, 'role') as Role,
    });
    return saved();
  });
}

export async function removeMemberAction(
  slug: string,
  userId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.members.remove(slug, userId);
    return saved();
  });
}

// --- Message templates ------------------------------------------------------

export async function saveTemplateAction(
  slug: string,
  kind: TemplateKind,
  locale: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.templates.save(slug, kind, locale, {
      body: text(formData, 'body'),
    });
    return saved();
  });
}

export async function resetTemplateAction(
  slug: string,
  kind: TemplateKind,
  locale: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.templates.reset(slug, kind, locale);
    refresh();
    return { status: 'success' };
  });
}

export async function regenerateTemplatesAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.templates.regenerate(slug);
    return saved();
  });
}

// --- Resources and their agenda ---------------------------------------------

function resourceBody(formData: FormData) {
  return {
    name: text(formData, 'name'),
    type: text(formData, 'type'),
    timezone: optionalText(formData, 'timezone') ?? null,
  };
}

export async function createResourceAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const resource = await api.resources.create(slug, resourceBody(formData));
    redirect({
      href: `/t/${slug}/resources/${resource.id}`,
      locale: await getLocale(),
    });
  });
}

export async function updateResourceAction(
  slug: string,
  resourceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.resources.update(slug, resourceId, {
      ...resourceBody(formData),
      active: checked(formData, 'active'),
    });
    return saved();
  });
}

export async function deleteResourceAction(
  slug: string,
  resourceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.resources.remove(slug, resourceId);
    redirect({ href: `/t/${slug}/resources`, locale: await getLocale() });
  });
}

/** Field names of the working-hours form: `start-<weekday>-<period>` and `end-...`. */
export async function replaceWorkingHoursAction(
  slug: string,
  resourceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const windows = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
      [0, 1].flatMap((period) => {
        const start = text(formData, `start-${weekday}-${period}`);
        const end = text(formData, `end-${weekday}-${period}`);
        return start && end ? [{ weekday, start, end }] : [];
      }),
    );
    await api.agenda.replaceWorkingHours(slug, resourceId, { windows });
    return saved();
  });
}

export async function createExceptionAction(
  slug: string,
  resourceId: string,
  timeZone: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.agenda.createException(slug, resourceId, {
      type: text(formData, 'type') as ExceptionType,
      // Typed as wall-clock time of the resource; the API stores instants.
      startsAt: zonedDateTimeToIso(text(formData, 'startsAt'), timeZone),
      endsAt: zonedDateTimeToIso(text(formData, 'endsAt'), timeZone),
      reason: optionalText(formData, 'reason'),
    });
    refresh();
    return { status: 'success' };
  });
}

export async function removeExceptionAction(
  slug: string,
  resourceId: string,
  exceptionId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.agenda.removeException(slug, resourceId, exceptionId);
    refresh();
    return { status: 'success' };
  });
}

// --- Services ---------------------------------------------------------------

function serviceBody(formData: FormData) {
  return {
    name: text(formData, 'name'),
    durationMinutes: integer(formData, 'durationMinutes'),
    priceCents: toCents(text(formData, 'price')),
    resourceIds: all(formData, 'resourceIds'),
  };
}

/**
 * Hints about the service being typed. Called from the browser as fields
 * lose focus; any failure means "no hints", never an error on the form.
 */
export async function serviceHintsAction(
  slug: string,
  draft: {
    serviceId?: string;
    name: string;
    durationMinutes: string;
    price: string;
    resourceIds: string[];
  },
): Promise<ServiceHintResponse[]> {
  const duration = Number.parseInt(draft.durationMinutes, 10);
  const price = draft.price === '' ? Number.NaN : toCents(draft.price);
  try {
    const { hints } = await api.services.hints(slug, {
      serviceId: draft.serviceId,
      name: draft.name.trim() || undefined,
      durationMinutes:
        Number.isInteger(duration) && duration >= 0 ? duration : undefined,
      priceCents: Number.isInteger(price) && price >= 0 ? price : undefined,
      resourceIds: draft.resourceIds,
    });
    return hints;
  } catch (error) {
    if (error instanceof ApiError) {
      return [];
    }
    throw error;
  }
}

export async function createServiceAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.services.create(slug, serviceBody(formData));
    refresh();
    return { status: 'success' };
  });
}

export async function updateServiceAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.services.update(slug, serviceId, {
      ...serviceBody(formData),
      active: checked(formData, 'active'),
    });
    return saved();
  });
}

export async function deleteServiceAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.services.remove(slug, serviceId);
    redirect({ href: `/t/${slug}/services`, locale: await getLocale() });
  });
}

// --- Bookings ---------------------------------------------------------------

/** The slot radio buttons carry `<resourceId>|<startsAt>`. */
async function chosenSlot(formData: FormData) {
  const [resourceId, startsAt] = text(formData, 'slot').split('|');
  if (!resourceId || !startsAt) {
    const t = await getTranslations('bookings');
    return {
      error: { status: 'error', message: t('chooseSlot') } satisfies FormState,
    };
  }
  return { resourceId, startsAt };
}

export async function createBookingAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const slot = await chosenSlot(formData);
    if ('error' in slot) {
      return slot.error;
    }
    const booking = await api.bookings.create(slug, { serviceId, ...slot });
    redirect({
      href: `/t/${slug}/bookings/${booking.id}`,
      locale: await getLocale(),
    });
  });
}

export async function rescheduleBookingAction(
  slug: string,
  bookingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const slot = await chosenSlot(formData);
    if ('error' in slot) {
      return slot.error;
    }
    await api.bookings.reschedule(slug, bookingId, slot);
    redirect({
      href: `/t/${slug}/bookings/${bookingId}`,
      locale: await getLocale(),
    });
  });
}

export async function cancelBookingAction(
  slug: string,
  bookingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.bookings.cancel(slug, bookingId);
    refresh();
    return { status: 'success' };
  });
}
