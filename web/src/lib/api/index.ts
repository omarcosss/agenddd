import 'server-only';
import { apiRequest } from './client';
import type * as Api from './types';

export { ApiError } from './client';
export type * from './types';

/** JSON bodies carry instants as ISO strings, where the API's parsed DTOs have `Date`s. */
type Json<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | undefined
      ? string | undefined
      : T[K];
};

const tenant = (slug: string) => `/tenants/${encodeURIComponent(slug)}`;
const publicTenant = (slug: string) =>
  `/public/tenants/${encodeURIComponent(slug)}`;

/** One typed function per API endpoint the web app uses. */
export const api = {
  auth: {
    signIn: (body: Api.SignInDto) =>
      apiRequest<Api.SessionResponse>('/auth/sign-in', {
        method: 'POST',
        body,
        authenticated: false,
      }),
    signUp: (body: Api.SignUpDto) =>
      apiRequest<Api.SessionResponse>('/auth/sign-up', {
        method: 'POST',
        body,
        authenticated: false,
      }),
    /** The number goes as typed; the API normalizes it to E.164. */
    phoneStart: (body: { phone: string }) =>
      apiRequest<Api.PhoneStartResponse>('/auth/phone/start', {
        method: 'POST',
        body,
        authenticated: false,
      }),
    phoneVerify: (body: { phone: string; code: string; locale?: string }) =>
      apiRequest<Api.SessionResponse>('/auth/phone/verify', {
        method: 'POST',
        body,
        authenticated: false,
      }),
    signOut: (body: Api.RefreshDto) =>
      apiRequest<void>('/auth/sign-out', {
        method: 'POST',
        body,
        authenticated: false,
      }),
  },
  me: {
    get: () => apiRequest<Api.MeResponse>('/me'),
    update: (body: Api.UpdateProfileDto) =>
      apiRequest<Api.UserResponse>('/me', { method: 'PATCH', body }),
    /** Moves the account to another e-mail, proved by the password. */
    changeEmail: (body: Api.ChangeEmailDto) =>
      apiRequest<Api.UserResponse>('/me/email', { method: 'PUT', body }),
    /** Adds a phone number to the signed-in account, in two steps. */
    phoneStart: (body: { phone: string }) =>
      apiRequest<Api.PhoneStartResponse>('/me/phone/start', {
        method: 'POST',
        body,
      }),
    phoneVerify: (body: { phone: string; code: string }) =>
      apiRequest<Api.UserResponse>('/me/phone/verify', {
        method: 'POST',
        body,
      }),
  },
  tenants: {
    create: (body: Api.CreateTenantDto) =>
      apiRequest<Api.TenantWithRoleResponse>('/tenants', {
        method: 'POST',
        body,
      }),
    get: (slug: string) => apiRequest<Api.TenantWithRoleResponse>(tenant(slug)),
    update: (slug: string, body: Api.UpdateTenantDto) =>
      apiRequest<Api.TenantWithRoleResponse>(tenant(slug), {
        method: 'PATCH',
        body,
      }),
    /** Deletes the tenant with everything in it. Owners only. */
    remove: (slug: string) =>
      apiRequest<void>(tenant(slug), { method: 'DELETE' }),
    /** Takes the tenant off the caller's list. */
    leave: (slug: string) =>
      apiRequest<void>(`${tenant(slug)}/membership`, { method: 'DELETE' }),
  },
  templates: {
    list: (slug: string) =>
      apiRequest<Api.NotificationTemplateResponse[]>(
        `${tenant(slug)}/notification-templates`,
      ),
    save: (
      slug: string,
      kind: Api.TemplateKind,
      locale: string,
      body: Api.SaveTemplateDto,
    ) =>
      apiRequest<Api.NotificationTemplateResponse[]>(
        `${tenant(slug)}/notification-templates/${kind}/${locale}`,
        { method: 'PUT', body },
      ),
    reset: (slug: string, kind: Api.TemplateKind, locale: string) =>
      apiRequest<void>(
        `${tenant(slug)}/notification-templates/${kind}/${locale}`,
        { method: 'DELETE' },
      ),
    regenerate: (slug: string) =>
      apiRequest<Api.NotificationTemplateResponse[]>(
        `${tenant(slug)}/notification-templates/regenerate`,
        { method: 'POST' },
      ),
  },
  dashboard: {
    /** `narrative: false` answers at once, with the figures alone. */
    summary: (
      slug: string,
      query: { date?: string; narrative?: boolean; week?: boolean },
    ) =>
      apiRequest<Api.DashboardSummaryResponse>(
        `${tenant(slug)}/dashboard/summary`,
        {
          query: {
            date: query.date,
            narrative: query.narrative === false ? 'false' : undefined,
            week: query.week ? 'true' : undefined,
          },
        },
      ),
  },
  clients: {
    create: (slug: string, body: Api.CreateClientDto) =>
      apiRequest<Api.MemberResponse>(`${tenant(slug)}/clients`, {
        method: 'POST',
        body,
      }),
  },
  members: {
    list: (slug: string) =>
      apiRequest<Api.MemberResponse[]>(`${tenant(slug)}/members`),
    add: (slug: string, body: Api.AddMemberDto) =>
      apiRequest<Api.MemberResponse>(`${tenant(slug)}/members`, {
        method: 'POST',
        body,
      }),
    remove: (slug: string, userId: string) =>
      apiRequest<void>(`${tenant(slug)}/members/${userId}`, {
        method: 'DELETE',
      }),
  },
  resources: {
    list: (slug: string) =>
      apiRequest<Api.ResourceResponse[]>(`${tenant(slug)}/resources`),
    get: (slug: string, id: string) =>
      apiRequest<Api.ResourceResponse>(`${tenant(slug)}/resources/${id}`),
    create: (slug: string, body: Api.CreateResourceDto) =>
      apiRequest<Api.ResourceResponse>(`${tenant(slug)}/resources`, {
        method: 'POST',
        body,
      }),
    update: (slug: string, id: string, body: Api.UpdateResourceDto) =>
      apiRequest<Api.ResourceResponse>(`${tenant(slug)}/resources/${id}`, {
        method: 'PATCH',
        body,
      }),
    remove: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/resources/${id}`, { method: 'DELETE' }),
  },
  agenda: {
    workingHours: (slug: string, resourceId: string) =>
      apiRequest<Api.WorkingWindowResponse[]>(
        `${tenant(slug)}/resources/${resourceId}/working-hours`,
      ),
    replaceWorkingHours: (
      slug: string,
      resourceId: string,
      body: Api.ReplaceWorkingHoursDto,
    ) =>
      apiRequest<Api.WorkingWindowResponse[]>(
        `${tenant(slug)}/resources/${resourceId}/working-hours`,
        { method: 'PUT', body },
      ),
    exceptions: (slug: string, resourceId: string) =>
      apiRequest<Api.ExceptionResponse[]>(
        `${tenant(slug)}/resources/${resourceId}/exceptions`,
      ),
    createException: (
      slug: string,
      resourceId: string,
      body: Json<Api.CreateExceptionDto>,
    ) =>
      apiRequest<Api.ExceptionResponse>(
        `${tenant(slug)}/resources/${resourceId}/exceptions`,
        {
          method: 'POST',
          body,
        },
      ),
    removeException: (slug: string, resourceId: string, id: string) =>
      apiRequest<void>(
        `${tenant(slug)}/resources/${resourceId}/exceptions/${id}`,
        {
          method: 'DELETE',
        },
      ),
  },
  businessHours: {
    get: (slug: string) =>
      apiRequest<Api.WorkingWindowResponse[]>(`${tenant(slug)}/business-hours`),
    replace: (slug: string, body: Api.ReplaceWorkingHoursDto) =>
      apiRequest<Api.WorkingWindowResponse[]>(
        `${tenant(slug)}/business-hours`,
        {
          method: 'PUT',
          body,
        },
      ),
    exceptions: (slug: string) =>
      apiRequest<Api.ExceptionResponse[]>(
        `${tenant(slug)}/business-hours/exceptions`,
      ),
    createException: (slug: string, body: Json<Api.CreateExceptionDto>) =>
      apiRequest<Api.ExceptionResponse>(
        `${tenant(slug)}/business-hours/exceptions`,
        { method: 'POST', body },
      ),
    removeException: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/business-hours/exceptions/${id}`, {
        method: 'DELETE',
      }),
  },
  categories: {
    list: (slug: string) =>
      apiRequest<Api.ServiceCategoryResponse[]>(
        `${tenant(slug)}/service-categories`,
      ),
    create: (slug: string, body: Api.CreateCategoryDto) =>
      apiRequest<Api.ServiceCategoryResponse>(
        `${tenant(slug)}/service-categories`,
        { method: 'POST', body },
      ),
    update: (slug: string, id: string, body: Partial<Api.CreateCategoryDto>) =>
      apiRequest<Api.ServiceCategoryResponse>(
        `${tenant(slug)}/service-categories/${id}`,
        { method: 'PATCH', body },
      ),
    reorder: (slug: string, ids: string[]) =>
      apiRequest<Api.ServiceCategoryResponse[]>(
        `${tenant(slug)}/service-categories/order`,
        { method: 'PUT', body: { ids } },
      ),
    remove: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/service-categories/${id}`, {
        method: 'DELETE',
      }),
  },
  notifications: {
    destinations: (slug: string) =>
      apiRequest<Api.DestinationResponse[]>(
        `${tenant(slug)}/notification-destinations`,
      ),
    createDestination: (
      slug: string,
      body: { channel: Api.ChannelName; address: string; label?: string },
    ) =>
      apiRequest<Api.DestinationResponse>(
        `${tenant(slug)}/notification-destinations`,
        { method: 'POST', body },
      ),
    updateDestination: (
      slug: string,
      id: string,
      body: { label?: string | null; active?: boolean },
    ) =>
      apiRequest<Api.DestinationResponse>(
        `${tenant(slug)}/notification-destinations/${id}`,
        { method: 'PATCH', body },
      ),
    removeDestination: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/notification-destinations/${id}`, {
        method: 'DELETE',
      }),
    rules: (slug: string) =>
      apiRequest<Api.ReminderRuleResponse[]>(`${tenant(slug)}/reminder-rules`),
    createRule: (slug: string, body: { offsetMinutes: number }) =>
      apiRequest<Api.ReminderRuleResponse>(`${tenant(slug)}/reminder-rules`, {
        method: 'POST',
        body,
      }),
    updateRule: (
      slug: string,
      id: string,
      body: { offsetMinutes?: number; active?: boolean },
    ) =>
      apiRequest<Api.ReminderRuleResponse>(
        `${tenant(slug)}/reminder-rules/${id}`,
        { method: 'PATCH', body },
      ),
    removeRule: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/reminder-rules/${id}`, {
        method: 'DELETE',
      }),
    settings: (slug: string) =>
      apiRequest<Api.NotificationSettingsResponse>(
        `${tenant(slug)}/notification-settings`,
      ),
    updateSettings: (slug: string, body: Api.NotificationSettingsResponse) =>
      apiRequest<Api.NotificationSettingsResponse>(
        `${tenant(slug)}/notification-settings`,
        { method: 'PUT', body },
      ),
  },
  services: {
    list: (slug: string) =>
      apiRequest<Api.ServiceResponse[]>(`${tenant(slug)}/services`),
    get: (slug: string, id: string) =>
      apiRequest<Api.ServiceResponse>(`${tenant(slug)}/services/${id}`),
    create: (slug: string, body: Api.CreateServiceDto) =>
      apiRequest<Api.ServiceResponse>(`${tenant(slug)}/services`, {
        method: 'POST',
        body,
      }),
    update: (slug: string, id: string, body: Api.UpdateServiceDto) =>
      apiRequest<Api.ServiceResponse>(`${tenant(slug)}/services/${id}`, {
        method: 'PATCH',
        body,
      }),
    remove: (slug: string, id: string) =>
      apiRequest<void>(`${tenant(slug)}/services/${id}`, { method: 'DELETE' }),
    /** `ServiceHintsDto` is the parsed shape; every field of the draft is optional on the wire. */
    hints: (slug: string, body: Partial<Api.ServiceHintsDto>) =>
      apiRequest<Api.ServiceHintsResponse>(`${tenant(slug)}/services/hints`, {
        method: 'POST',
        body,
      }),
  },
  availability: {
    query: (
      slug: string,
      query: {
        serviceId: string;
        resourceId?: string;
        date: string;
        days?: number;
      },
    ) =>
      apiRequest<Api.AvailabilityResponse>(`${tenant(slug)}/availability`, {
        query,
      }),
  },
  orderDates: (
    slug: string,
    query: { serviceId: string; from: string; to: string },
  ) =>
    apiRequest<Api.OrderDatesResponse>(`${tenant(slug)}/order-dates`, {
      query,
    }),
  /** The public booking page: no session needed, 404 when the page is off. */
  publicPage: {
    get: (slug: string) =>
      apiRequest<Api.PublicPageResponse>(publicTenant(slug), {
        authenticated: false,
      }),
    availability: (
      slug: string,
      query: { serviceId: string; date: string; days?: number },
    ) =>
      apiRequest<Api.AvailabilityResponse>(
        `${publicTenant(slug)}/availability`,
        {
          query,
          authenticated: false,
        },
      ),
    orderDates: (
      slug: string,
      query: { serviceId: string; from: string; to: string },
    ) =>
      apiRequest<Api.OrderDatesResponse>(`${publicTenant(slug)}/order-dates`, {
        query,
        authenticated: false,
      }),
  },
  bookings: {
    list: (
      slug: string,
      query: {
        from?: string;
        to?: string;
        status?: Api.BookingStatus;
        resourceId?: string;
        clientId?: string;
        order?: 'asc' | 'desc';
        q?: string;
      } = {},
    ) =>
      apiRequest<Api.BookingResponse[]>(`${tenant(slug)}/bookings`, { query }),
    get: (slug: string, id: string) =>
      apiRequest<Api.BookingResponse>(`${tenant(slug)}/bookings/${id}`),
    create: (
      slug: string,
      body: Json<Api.CreateBookingDto>,
      images: File[] = [],
    ) => {
      if (!images.length) {
        return apiRequest<Api.BookingResponse>(`${tenant(slug)}/bookings`, {
          method: 'POST',
          body,
        });
      }
      const form = new FormData();
      form.set('booking', JSON.stringify(body));
      for (const image of images) form.append('images', image);
      return apiRequest<Api.BookingResponse>(`${tenant(slug)}/bookings`, {
        method: 'POST',
        body: form,
      });
    },
    createQuoteDraft: (slug: string, body: Json<Api.CreateQuoteDraftDto>) =>
      apiRequest<Api.BookingResponse>(`${tenant(slug)}/bookings/quote-drafts`, {
        method: 'POST',
        body,
      }),
    reschedule: (
      slug: string,
      id: string,
      body: Json<Api.RescheduleBookingDto>,
    ) =>
      apiRequest<Api.BookingResponse>(
        `${tenant(slug)}/bookings/${id}/reschedule`,
        {
          method: 'POST',
          body,
        },
      ),
    cancel: (slug: string, id: string, body?: Api.CancelBookingDto) =>
      apiRequest<Api.BookingResponse>(`${tenant(slug)}/bookings/${id}/cancel`, {
        method: 'POST',
        body,
      }),
    sendQuote: (
      slug: string,
      id: string,
      body: Json<Api.SendQuoteDto>,
      images: File[],
    ) => {
      if (!images.length) {
        return apiRequest<Api.BookingResponse>(
          `${tenant(slug)}/bookings/${id}/quote`,
          { method: 'POST', body },
        );
      }
      const form = new FormData();
      form.set('quote', JSON.stringify(body));
      for (const image of images) form.append('images', image);
      return apiRequest<Api.BookingResponse>(
        `${tenant(slug)}/bookings/${id}/quote`,
        { method: 'POST', body: form },
      );
    },
    acceptQuote: (slug: string, id: string) =>
      apiRequest<Api.BookingResponse>(
        `${tenant(slug)}/bookings/${id}/quote/accept`,
        { method: 'POST' },
      ),
    declineQuote: (slug: string, id: string) =>
      apiRequest<Api.BookingResponse>(
        `${tenant(slug)}/bookings/${id}/quote/decline`,
        { method: 'POST' },
      ),
    declineRequest: (slug: string, id: string, body: Api.DeclineDto) =>
      apiRequest<Api.BookingResponse>(
        `${tenant(slug)}/bookings/${id}/decline`,
        { method: 'POST', body },
      ),
  },
};
