import { DataSource, type DataSourceOptions } from 'typeorm';
import {
  AvailabilityException,
  WorkingHours,
} from '../modules/agenda/agenda.entities.js';
import { RefreshToken } from '../modules/auth/refresh-token.entity.js';
import { Booking } from '../modules/bookings/booking.entity.js';
import { NotificationDestination } from '../modules/notifications/notification-destination.entity.js';
import { ReminderRule } from '../modules/notifications/reminder-rule.entity.js';
import { ServiceCategory } from '../modules/services/service-category.entity.js';
import { NotificationTemplate } from '../modules/messaging/notification-template.entity.js';
import { Notification } from '../modules/notifications/notification.entity.js';
import { Resource } from '../modules/resources/resource.entity.js';
import {
  ResourceService,
  Service,
} from '../modules/services/service.entity.js';
import { Membership } from '../modules/tenants/membership.entity.js';
import { Tenant } from '../modules/tenants/tenant.entity.js';
import { User } from '../modules/users/user.entity.js';
import { InitialSchema1790000000000 } from './migrations/1790000000000-initial-schema.js';
import { BusinessHours1790000003000 } from './migrations/1790000003000-business-hours.js';
import { ServiceCatalog1790000004000 } from './migrations/1790000004000-service-catalog.js';
import { BookingModes1790000005000 } from './migrations/1790000005000-booking-modes.js';
import { BookingScheduledAt1790000007000 } from './migrations/1790000007000-booking-scheduled-at.js';
import { PublicPage1790000008000 } from './migrations/1790000008000-public-page.js';
import { MembershipHidden1790000009000 } from './migrations/1790000009000-membership-hidden.js';
import { BookingCancellationDetails1790000010000 } from './migrations/1790000010000-booking-cancellation-details.js';
import { PrivateQuoteDrafts1790000012000 } from './migrations/1790000012000-private-quote-drafts.js';
import { ClientQuoteReferenceImages1790000013000 } from './migrations/1790000013000-client-quote-reference-images.js';
import { QuoteImages1790000011000 } from './migrations/1790000011000-quote-images.js';
import { NotificationRouting1790000006000 } from './migrations/1790000006000-notification-routing.js';
import { PhoneSignIn1790000002000 } from './migrations/1790000002000-phone-sign-in.js';
import { ToneOfVoiceAndTemplates1790000001000 } from './migrations/1790000001000-tone-of-voice-and-templates.js';

export const entities = [
  Tenant,
  User,
  Membership,
  Resource,
  Service,
  ResourceService,
  WorkingHours,
  AvailabilityException,
  Booking,
  Notification,
  NotificationTemplate,
  NotificationDestination,
  ReminderRule,
  ServiceCategory,
  RefreshToken,
];

export const migrations = [
  InitialSchema1790000000000,
  ToneOfVoiceAndTemplates1790000001000,
  PhoneSignIn1790000002000,
  BusinessHours1790000003000,
  ServiceCatalog1790000004000,
  BookingModes1790000005000,
  NotificationRouting1790000006000,
  BookingScheduledAt1790000007000,
  PublicPage1790000008000,
  MembershipHidden1790000009000,
  BookingCancellationDetails1790000010000,
  QuoteImages1790000011000,
  PrivateQuoteDrafts1790000012000,
  ClientQuoteReferenceImages1790000013000,
];

/**
 * What the application's `TypeOrmModule` and the TypeORM CLI share.
 * `synchronize` is never on: the schema only changes through migrations.
 */
export function dataSourceOptions(url: string | undefined): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities,
    migrations,
    synchronize: false,
  };
}

// The TypeORM CLI's data source (`pnpm db:migrate`, `pnpm db:migration:*`).
export default new DataSource(dataSourceOptions(process.env.DATABASE_URL));
