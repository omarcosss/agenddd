/**
 * The API's contract, imported as types straight from its source: request
 * bodies are inferred from the Zod schemas that validate them, so the web
 * app and the API cannot drift apart without a type error.
 */
export type { ErrorResponse } from '@api/common/errors/error-response.js';
export type {
  ChangeEmailDto,
  PhoneStartResponse,
  RefreshDto,
  SessionResponse,
  SignInDto,
  SignUpDto,
  TokensResponse,
} from '@api/modules/auth/auth.schemas.js';
export type {
  MembershipSummary,
  MeResponse,
  UpdateProfileDto,
  UserResponse,
} from '@api/modules/users/users.schemas.js';
export type {
  AddMemberDto,
  CreateClientDto,
  CreateTenantDto,
  MemberResponse,
  Role,
  TenantResponse,
  TenantWithRoleResponse,
  UpdateTenantDto,
} from '@api/modules/tenants/tenants.schemas.js';
export type {
  CreateResourceDto,
  ResourceResponse,
  UpdateResourceDto,
} from '@api/modules/resources/resources.schemas.js';
export type {
  CreateCategoryDto,
  CreateServiceDto,
  ServiceCategoryResponse,
  ServiceHintResponse,
  ServiceHintsDto,
  ServiceHintsResponse,
  ServiceResponse,
  UpdateServiceDto,
} from '@api/modules/services/services.schemas.js';
export type { ToneOfVoice } from '@api/modules/messaging/tone.js';
export type {
  NotificationTemplateResponse,
  SaveTemplateDto,
  TemplateKind,
} from '@api/modules/messaging/notification-templates.schemas.js';
export type {
  DashboardStats,
  DashboardSummaryResponse,
  ResourceDayResponse,
} from '@api/modules/dashboard/dashboard.schemas.js';
export type {
  CreateExceptionDto,
  ExceptionResponse,
  ExceptionType,
  ReplaceWorkingHoursDto,
  WorkingWindowResponse,
} from '@api/modules/agenda/agenda.schemas.js';
export type {
  AvailabilityResponse,
  OrderDateResponse,
  OrderDatesResponse,
  ResourceAvailabilityResponse,
  SlotResponse,
} from '@api/modules/availability/availability.schemas.js';
export type {
  PricingType,
  SchedulingMode,
} from '@api/modules/services/service-modes.js';
export type {
  ChannelName,
  CreateDestinationDto,
  DestinationResponse,
  NotificationSettingsResponse,
  ReminderRuleResponse,
} from '@api/modules/notifications/notification-settings.schemas.js';
export type {
  BookingResponse,
  BookingStatus,
  CancelBookingDto,
  CreateBookingDto,
  CreateQuoteDraftDto,
  DeclineDto,
  QuoteResponse,
  RescheduleBookingDto,
  SendQuoteDto,
} from '@api/modules/bookings/bookings.schemas.js';
export type {
  PublicPageResponse,
  PublicTenantResponse,
} from '@api/modules/public-page/public-page.schemas.js';
