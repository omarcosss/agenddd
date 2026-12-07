'use server';

import { getLocale, getTranslations } from 'next-intl/server';
import { revalidatePath } from 'next/cache';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import {
  api,
  ApiError,
  type ExceptionType,
  type MemberResponse,
  type Role,
  type ServiceHintResponse,
  type TemplateKind,
} from '@/lib/api';
import {
  integer,
  messagingBody,
  optionalText,
  runAction,
  submitted,
  text,
  type FormState,
} from '@/lib/forms';
import {
  fromGroups,
  groupProblem,
  PERIODS_PER_DAY,
  type Group,
} from '@/lib/schedule/week';
import { zonedDateTimeToIso } from '@/lib/time';
import type { ChannelName, PricingType, SchedulingMode } from '@/lib/api/types';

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
/** A number field that may be left empty. */
const optionalInteger = (formData: FormData, name: string) => {
  const value = text(formData, name);
  return value === '' ? null : Number.parseInt(value, 10);
};

/** Field names of the weekly hours forms: `start-<weekday>-<period>` and `end-...`. */
function periodsFrom(formData: FormData) {
  return [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
    Array.from({ length: PERIODS_PER_DAY }, (_, period) => ({
      weekday,
      period,
      start: text(formData, `start-${weekday}-${period}`),
      end: text(formData, `end-${weekday}-${period}`),
    })),
  );
}

/** The periods filled in; one left entirely empty is not saved. */
function windowsFrom(formData: FormData) {
  return periodsFrom(formData)
    .filter(({ start, end }) => start && end)
    .map(({ weekday, start, end }) => ({ weekday, start, end }));
}

/** The groups of the simple view, as it submits them. */
function groupsFrom(formData: FormData): Group[] {
  return JSON.parse(text(formData, 'groups')) as Group[];
}

/** The windows to save, from whichever view of the weekly hours was sent. */
function weeklyWindowsFrom(formData: FormData) {
  if (text(formData, 'hoursMode') !== 'simple') {
    return windowsFrom(formData);
  }
  return fromGroups(
    groupsFrom(formData).filter(({ days }) => days.length > 0),
  ).flatMap((periods, weekday) =>
    periods
      .filter(({ start, end }) => start && end)
      .map(({ start, end }) => ({ weekday, start, end })),
  );
}

/** The first thing wrong with the weekly hours; `null` when there is none. */
async function hoursProblem(formData: FormData): Promise<FormState | null> {
  if (text(formData, 'hoursMode') !== 'simple') {
    return incompleteHours(formData);
  }
  const t = await getTranslations('schedule');
  for (const [index, group] of groupsFrom(formData).entries()) {
    const problem = groupProblem(group);
    if (problem) {
      return {
        status: 'error',
        message: t(`problems.${problem}`, { number: index + 1 }),
      };
    }
  }
  return null;
}

/**
 * The error for a period with only a start or only an end, which would
 * otherwise be dropped without a word; `null` when there is none.
 */
async function incompleteHours(formData: FormData): Promise<FormState | null> {
  const half = periodsFrom(formData).find(
    ({ start, end }) => Boolean(start) !== Boolean(end),
  );
  if (!half) {
    return null;
  }
  const t = await getTranslations('schedule');
  const tWeekdays = await getTranslations('weekdays');
  const { weekday, period, start } = half;
  const missing = `${start ? 'end' : 'start'}-${weekday}-${period}`;
  return {
    status: 'error',
    // The day is named here because its section may be closed.
    message: t('incompletePeriod', {
      day: tWeekdays(`${weekday}` as '0'),
      number: period + 1,
    }),
    fieldErrors: { [missing]: t('missingTime') },
    ...submitted(formData),
  };
}

/** The exception fields, typed as wall-clock time in `timeZone`. */
function exceptionBody(formData: FormData, timeZone: string) {
  return {
    type: text(formData, 'type') as ExceptionType,
    startsAt: zonedDateTimeToIso(text(formData, 'startsAt'), timeZone),
    endsAt: zonedDateTimeToIso(text(formData, 'endsAt'), timeZone),
    reason: optionalText(formData, 'reason'),
  };
}

/** Form fields whose name differs from the API's. */
const FIELD_OF: Record<string, string> = {
  priceCents: 'price',
  productionTimeMinutes: 'productionTime',
  offsetMinutes: 'hours',
};

/** Puts the API's field errors on the fields the form actually has. */
function onFormFields(state: FormState): FormState {
  if (!state.fieldErrors) {
    return state;
  }
  return {
    ...state,
    fieldErrors: Object.fromEntries(
      Object.entries(state.fieldErrors).map(([name, message]) => [
        FIELD_OF[name] ?? name,
        message,
      ]),
    ),
  };
}

// --- Settings and members ---------------------------------------------------

/** Each group of the business's settings saves on its own: the API takes partial updates. */
export async function updateTenantBasicsAction(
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
    });
    return saved();
  });
}

export async function updateTenantRulesAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.tenants.update(slug, {
      slotIntervalMinutes: integer(formData, 'slotIntervalMinutes'),
      minBookingNoticeMinutes: integer(formData, 'minBookingNoticeMinutes'),
      maxBookingAdvanceDays: integer(formData, 'maxBookingAdvanceDays'),
    });
    return saved();
  });
}

export async function updateTenantOrdersAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.tenants.update(slug, {
      orderDailyCapacity: optionalInteger(formData, 'orderDailyCapacity'),
      quoteValidityDays: integer(formData, 'quoteValidityDays'),
    });
    return saved();
  });
}

export async function updateTenantMessagingAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.tenants.update(slug, messagingBody(formData));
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
      usesBusinessHours: text(formData, 'hours') === 'business',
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

/** Replaces the resource's own weekly hours. */
export async function replaceWorkingHoursAction(
  slug: string,
  resourceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const problem = await hoursProblem(formData);
  if (problem) {
    return problem;
  }
  return runAction(formData, async () => {
    await api.agenda.replaceWorkingHours(slug, resourceId, {
      windows: weeklyWindowsFrom(formData),
    });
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
    // Typed as wall-clock time of the resource; the API stores instants.
    await api.agenda.createException(
      slug,
      resourceId,
      exceptionBody(formData, timeZone),
    );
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

/**
 * The service form sends every field; only those that fit the chosen mode
 * and price type reach the API: a slot has a duration, an order a
 * production time (typed in hours or days), a fixed price a price, and a
 * quote at most a reference price.
 */
function serviceBody(formData: FormData) {
  const schedulingMode: SchedulingMode =
    text(formData, 'schedulingMode') === 'order' ? 'order' : 'slot';
  const pricingType: PricingType =
    text(formData, 'pricingType') === 'quote' ? 'quote' : 'fixed';
  const price = text(formData, 'price');
  const production = Number(text(formData, 'productionTime').replace(',', '.'));
  const productionUnit =
    text(formData, 'productionUnit') === 'days' ? 1440 : 60;
  return {
    name: text(formData, 'name'),
    schedulingMode,
    pricingType,
    categoryId: optionalText(formData, 'categoryId') ?? null,
    // Blank is no price, never zero; the API asks for one when it is required.
    priceCents: price === '' ? null : toCents(price),
    durationMinutes:
      schedulingMode === 'slot' ? integer(formData, 'durationMinutes') : null,
    productionTimeMinutes:
      schedulingMode === 'order' && Number.isFinite(production)
        ? Math.round(production * productionUnit)
        : 0,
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
    schedulingMode: string;
    pricingType: string;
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
      schedulingMode: draft.schedulingMode === 'order' ? 'order' : 'slot',
      pricingType: draft.pricingType === 'quote' ? 'quote' : 'fixed',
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
  const result = await runAction(formData, async () => {
    await api.services.create(slug, serviceBody(formData));
    refresh();
    return { status: 'success' };
  });
  return onFormFields(result);
}

export async function updateServiceAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(formData, async () => {
    await api.services.update(slug, serviceId, {
      ...serviceBody(formData),
      active: checked(formData, 'active'),
    });
    return saved();
  });
  return onFormFields(result);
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

/**
 * The slot radio buttons carry `<resourceId>|<startsAt>`; an order's pickup
 * times carry `|<startsAt>`, with no resource.
 */
async function chosenSlot(formData: FormData) {
  const [resourceId, startsAt] = text(formData, 'slot').split('|');
  if (!startsAt) {
    const t = await getTranslations('bookings');
    return {
      error: { status: 'error', message: t('chooseSlot') } satisfies FormState,
    };
  }
  return { resourceId: resourceId || undefined, startsAt };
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
    const booking = await api.bookings.create(slug, {
      serviceId,
      ...slot,
      clientNotes: optionalText(formData, 'clientNotes'),
      // Staff may book for a member; the API ignores it for everyone else.
      clientId: optionalText(formData, 'clientId'),
    });
    redirect({
      href: `/t/${slug}/bookings/${booking.id}`,
      locale: await getLocale(),
    });
  });
}

export async function createQuoteDraftAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const slot = await chosenSlot(formData);
    if ('error' in slot) return slot.error;
    const clientId = text(formData, 'clientId');
    if (!clientId) {
      const t = await getTranslations('quotes');
      return {
        status: 'error',
        message: t('draftClientRequired'),
        ...submitted(formData),
      };
    }
    const price = optionalText(formData, 'price');
    const booking = await api.bookings.createQuoteDraft(slug, {
      serviceId,
      ...slot,
      clientId,
      priceCents: price === undefined ? undefined : toCents(price),
      internalNotes: optionalText(formData, 'internalNotes'),
    });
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
    await api.bookings.cancel(slug, bookingId, {
      reason: optionalText(formData, 'reason'),
    });
    refresh();
    return { status: 'success' };
  });
}

// --- Quotes -------------------------------------------------------------------

/** Staff: the price, message, validity and, optionally, a new time of a quote. */
export async function sendQuoteAction(
  slug: string,
  bookingId: string,
  timeZone: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(formData, async () => {
    const startsAt = text(formData, 'startsAt');
    const validity = optionalInteger(formData, 'validityDays');
    const images = formData
      .getAll('images')
      .filter((item): item is File => item instanceof File && item.size > 0);
    await api.bookings.sendQuote(
      slug,
      bookingId,
      {
        priceCents: toCents(text(formData, 'price')),
        message: optionalText(formData, 'message'),
        startsAt: startsAt ? zonedDateTimeToIso(startsAt, timeZone) : undefined,
        validityDays: validity ?? undefined,
        replaceImages: checked(formData, 'replaceImages'),
      },
      images,
    );
    return saved();
  });
  return onFormFields(result);
}

export async function acceptQuoteAction(
  slug: string,
  bookingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.bookings.acceptQuote(slug, bookingId);
    return saved();
  });
}

export async function declineQuoteAction(
  slug: string,
  bookingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.bookings.declineQuote(slug, bookingId);
    return saved();
  });
}

/** Staff: turn down a request for a quote. */
export async function declineRequestAction(
  slug: string,
  bookingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.bookings.declineRequest(slug, bookingId, {
      message: optionalText(formData, 'message'),
    });
    return saved();
  });
}

// --- Establishment hours ------------------------------------------------------

export async function replaceBusinessHoursAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const problem = await hoursProblem(formData);
  if (problem) {
    return problem;
  }
  return runAction(formData, async () => {
    await api.businessHours.replace(slug, {
      windows: weeklyWindowsFrom(formData),
    });
    return saved();
  });
}

export async function createBusinessExceptionAction(
  slug: string,
  timeZone: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.businessHours.createException(
      slug,
      exceptionBody(formData, timeZone),
    );
    refresh();
    return { status: 'success' };
  });
}

export async function removeBusinessExceptionAction(
  slug: string,
  exceptionId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.businessHours.removeException(slug, exceptionId);
    refresh();
    return { status: 'success' };
  });
}

// --- Categories -----------------------------------------------------------------

export async function createCategoryAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.categories.create(slug, { name: text(formData, 'name') });
    refresh();
    return { status: 'success' };
  });
}

export async function updateCategoryAction(
  slug: string,
  categoryId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.categories.update(slug, categoryId, {
      name: text(formData, 'name'),
      active: checked(formData, 'active'),
    });
    return saved();
  });
}

/** Moves one category up or down: the whole order is sent, as the API expects. */
export async function moveCategoryAction(
  slug: string,
  order: string[],
  index: number,
  offset: -1 | 1,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const target = index + offset;
    const ids = [...order];
    if (target >= 0 && target < ids.length) {
      [ids[index], ids[target]] = [ids[target]!, ids[index]!];
      await api.categories.reorder(slug, ids);
    }
    refresh();
    return { status: 'success' };
  });
}

export async function removeCategoryAction(
  slug: string,
  categoryId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.categories.remove(slug, categoryId);
    refresh();
    return { status: 'success' };
  });
}

// --- Notifications ----------------------------------------------------------------

export async function createDestinationAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const channel = text(formData, 'channel');
    await api.notifications.createDestination(slug, {
      channel: channel === 'sms' || channel === 'whatsapp' ? channel : 'email',
      address: text(formData, 'address'),
      label: optionalText(formData, 'label'),
    });
    refresh();
    return { status: 'success' };
  });
}

export async function setDestinationActiveAction(
  slug: string,
  destinationId: string,
  active: boolean,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.notifications.updateDestination(slug, destinationId, { active });
    refresh();
    return { status: 'success' };
  });
}

export async function removeDestinationAction(
  slug: string,
  destinationId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.notifications.removeDestination(slug, destinationId);
    refresh();
    return { status: 'success' };
  });
}

/** The order of channels for clients: `channel-0`, `channel-1`... left empty are skipped. */
export async function updateChannelOrderAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const channels = [0, 1, 2]
      .map((position) => text(formData, `channel-${position}`))
      .filter(
        (channel): channel is ChannelName =>
          channel === 'email' || channel === 'sms' || channel === 'whatsapp',
      );
    await api.notifications.updateSettings(slug, {
      clientChannelPriority: channels,
    });
    return saved();
  });
}

/** Reminders are typed in hours before the booking; the API counts minutes. */
export async function createReminderAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(formData, async () => {
    const hours = Number(text(formData, 'hours').replace(',', '.'));
    await api.notifications.createRule(slug, {
      offsetMinutes: Math.round(hours * 60),
    });
    refresh();
    return { status: 'success' };
  });
  return onFormFields(result);
}

export async function setReminderActiveAction(
  slug: string,
  ruleId: string,
  active: boolean,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.notifications.updateRule(slug, ruleId, { active });
    refresh();
    return { status: 'success' };
  });
}

export async function removeReminderAction(
  slug: string,
  ruleId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.notifications.removeRule(slug, ruleId);
    refresh();
    return { status: 'success' };
  });
}

// --- Public page ------------------------------------------------------------

/** Turns the tenant's public booking page on or off. */
export async function setPublicPageAction(
  slug: string,
  enabled: boolean,
): Promise<FormState> {
  try {
    await api.tenants.update(slug, { publicPageEnabled: enabled });
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }
  return saved();
}

// --- Customers ----------------------------------------------------------------

export type CreateClientResult =
  | { status: 'success'; client: MemberResponse }
  | {
      status: 'error';
      message?: string;
      fieldErrors: Record<string, string>;
    };

/** Registers a customer from inside the booking form, without leaving it. */
export async function createClientAction(
  slug: string,
  input: { name: string; phone: string },
): Promise<CreateClientResult> {
  try {
    const client = await api.clients.create(slug, input);
    return { status: 'success', client };
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    const fieldErrors = Object.fromEntries(
      error.fieldErrors.map(({ path, message }) => [path, message]),
    );
    return {
      status: 'error',
      // Said once: on the field when there is one.
      message: error.fieldErrors.length > 0 ? undefined : error.message,
      fieldErrors,
    };
  }
}
