/**
 * The API's contract, imported as types straight from its source: request
 * bodies are inferred from the Zod schemas that validate them, so the web
 * app and the API cannot drift apart without a type error.
 */
export type { ErrorResponse } from '@api/common/errors/error-response.js';
export type {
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
  CreateServiceDto,
  ServiceResponse,
  UpdateServiceDto,
} from '@api/modules/services/services.schemas.js';
export type {
  CreateExceptionDto,
  ExceptionResponse,
  ExceptionType,
  ReplaceWorkingHoursDto,
  WorkingWindowResponse,
} from '@api/modules/agenda/agenda.schemas.js';
export type {
  AvailabilityResponse,
  ResourceAvailabilityResponse,
  SlotResponse,
} from '@api/modules/availability/availability.schemas.js';
export type {
  BookingResponse,
  BookingStatus,
  CreateBookingDto,
  RescheduleBookingDto,
} from '@api/modules/bookings/bookings.schemas.js';
